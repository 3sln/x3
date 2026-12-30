// @3sln/x3/device-link: a few devices of one person, or of people who trust each other, linked directly. Each has a connection to
// each other; a server only introduces them. `deviceGroup(options)` is this device's place in the group: `invite()` shows a secret
// for one more device, `join(secret)` answers one, `send(to, meta, bytes)` arrives once and in order. What is sent, and how it is
// merged, is the app's. The contract, down to the messages, is in deck/device-link.md; the server's side is ./room.js.
import {cell} from '../../internal/cells.js';
import {lobby, newSecret, isSecret, random} from './lobby.js';
import {peer} from './peer.js';

export {newSecret, isSecret};

/** The link that a code holds: `at` (the app's address) with the secret after its `#`, which reaches no server or log. */
export function joinLink(secret, {at = location.href, note = ''} = {}) {
  const u = new URL(at);
  u.hash = `join=${secret}${note && `.${encodeURIComponent(note)}`}`;
  return u.href;
}
/** What someone scanned, opened or typed, a link or the bare secret: `{secret, note}`, or null. */
export function readJoin(text) {
  const m = /(?:^|#join=)([a-f0-9]{48})(?:\.([^\s&]*))?$/i.exec(String(text ?? '').trim());
  if (!m) return null;
  try { return {secret: m[1].toLowerCase(), note: decodeURIComponent(m[2] ?? '')}; } catch { return null; }
}

const GATHER = 3000, TRY = 20000, TRIES = 4, INFO = 1000;

/** The description of `pc` with its addresses in it: after 3 s with those found so far (where STUN is blocked, the local ones). */
async function described(pc, desc) {
  await pc.setLocalDescription(desc);
  if (pc.iceGatheringState !== 'complete') await new Promise(done => {
    const t = setTimeout(done, GATHER);
    pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); done(); } });
  });
  return pc.localDescription.sdp;
}

/**
 * This device in a group: `{me, members, saved, patience, closed, invite(), join(), send(), wake(), leave(), close()}`. Options:
 * - `signaling`: the server that introduces devices: its address (`<address>/<room>?me=<id>` is opened), or `(room, me)` => a URL or an open(ing)
 *   WebSocket, or a promise of one, such as one with a token in it.
 * - `rtc`: the `RTCConfiguration` of each connection, with the STUN and TURN servers in its `iceServers`, or a function (it may be async) that
 *   gives one. The function is asked for each new connection and each new path, for TURN passwords that run out.
 * - `receive(from, meta, bytes)`: a message; it counts as delivered once this resolves. One at a time, from whichever device.
 * - `connected(id, {fresh})`: a device can be reached. `fresh`: it knows nothing of what was sent before, so tell it everything.
 * - `moved(id, {sent, received})`: each `{meta, done, size}` or undefined, for a progress bar.
 * - `info`: what others see of this device, such as `{name}`; `maxBytes` for one message (default 32 MiB); `size` (8).
 * - `wait` (60 s): for a device that never connected; `patience` (10 min): for one to come back. After that it is `lost`. 0: at once.
 * - `stall` (2 min): without a byte moving; `saved`: what `saved` gave earlier, to be the same device in the same group again.
 */
export function deviceGroup({
  signaling, rtc = {}, receive, connected, moved, info = {}, maxBytes = 2 ** 25, size = 8,
  wait = 60000, patience = 600000, stall = 120000, grace = 5000, saved = null,
}) {
  const enter = typeof signaling === 'function' ? signaling : (room, id) => {
    const u = new URL(signaling, globalThis.location?.href);
    u.protocol = u.protocol.replace('http', 'ws');
    u.pathname = `${u.pathname.replace(/\/$/, '')}/${room}`;
    u.searchParams.set('me', id);
    return u;
  };
  const config = async () => (typeof rtc === 'function' ? rtc() : rtc);
  const me = saved?.me ?? random(16), run = random(8);
  let secret = saved?.secret ?? newSecret(), over = false, door = null, handling = Promise.resolve(), inviting = null, joining = null;
  const others = new Map(); // id -> {id, info, state, link, tries, timer, met, member}
  const left = new Set(saved?.left ?? []);
  const members = cell([]), closed = Promise.withResolvers();
  const live = () => [...others.values()].filter(o => o.member);
  const publish = () => members.setValue(live().map(({id, info, state, error}) => ({id, info, state, ...(error && {error})})));
  const roster = () => ({members: [[me, info], ...live().map(o => [o.id, o.info])], left: [...left]});
  const tell = (m, but) => { for (const o of live()) if (o !== but) o.link.say(m); };

  function add(id, about, member) {
    let o = others.get(id);
    if (!o) {
      o = {id, info: {}, state: 'connecting', member: false, met: false, tries: 0, timer: 0, error: null, from: null};
      o.link = peer({id, leads: me < id, run, maxBytes, stall, grace, config}, {
        control: m => control(o, m),
        opened: fresh => opened(o, fresh),
        lost: () => away(o),
        moved: p => moved?.(id, p),
        // one at a time over all the devices, so that two merges never cross
        receive: (meta, bytes) => (handling = handling.catch(() => {}).then(() => (over || !o.member ? undefined : receive?.(id, meta, bytes)))),
        fail: e => fail(o, e),
        hello: () => (o.member ? roster() : {info, host: !!inviting}),
      });
      others.set(id, o);
    }
    if (about) o.info = about;
    if (member && !o.member) { o.member = true; if (o.state !== 'connected') expect(o); }
    return o;
  }
  /** Wait for a device: `wait` for one never seen, `patience` for one that was here. */
  function expect(o) {
    clearTimeout(o.timer);
    const ms = o.met ? patience : wait;
    if (Number.isFinite(ms)) o.timer = setTimeout(() => { o.state = 'lost'; o.link.end('lost'); settle(); }, ms);
  }
  function away(o) {
    attempts.get(o.id)?.stop();
    if (!o.member) { others.delete(o.id); o.gone?.(); return; }
    if (over || o.state === 'failed') return;
    o.state = 'reconnecting'; o.tries = 0;
    expect(o);
    settle();
  }
  function forget(o, reason) { clearTimeout(o.timer); attempts.get(o.id)?.stop(); others.delete(o.id); o.link.end(reason); }
  /** It broke the contract, or the app could not take what it sent: it is left alone from now on. */
  function fail(o, error) {
    if (over) return;
    if (!o.member) { forget(o, 'failed'); o.gone?.(error); return; }
    o.error = error;
    o.state = 'failed';
    clearTimeout(o.timer);
    o.link.end('failed');
    settle();
  }
  function opened(o, fresh) {
    if (!o.member) return;
    clearTimeout(o.timer);
    o.state = 'connected'; o.met = true; o.tries = 0; o.error = null;
    publish(); settle();
    connected?.(o.id, {fresh});
  }

  const about = v => { if (!v || typeof v !== 'object' || JSON.stringify(v).length > INFO) throw Error('protocol'); return v; };
  /** What another knows of who is in the group, and who left. */
  function learn(m, o) {
    if (!Array.isArray(m.members) || !Array.isArray(m.left)) throw Error('protocol');
    let news = false;
    for (const id of m.left) if (/^[a-f0-9]{32}$/.test(id) && !left.has(id)) { left.add(id); news = true; const x = others.get(id); if (x && x !== o) forget(x, 'left'); }
    for (const [id, i] of m.members) {
      if (id === me || left.has(id) || !/^[a-f0-9]{32}$/.test(id) || (!others.get(id)?.member && live().length + 1 >= size)) continue;
      news ||= !others.get(id)?.member;
      add(id, about(i), true);
    }
    if (news) tell({t: 'members', ...roster()}, o);
    settle();
  }
  function control(o, m) {
    if (m.t === 'bye') {
      if (!o.member) { forget(o, 'left'); o.gone?.(Error('refused')); return; }
      left.add(o.id);
      forget(o, 'left');
      tell({t: 'members', ...roster()});
      settle();
    } else if (m.t === 'look' && o.member) { // someone looks for one that it lost: me, or one that I can tell
      if (m.id === me) revive(others.get(m.from));
      else if (m.from === o.id) others.get(m.id)?.link.say(m);
    } else if (m.t === 'hello' && !o.member) {
      if (m.members) return void (left.has(o.id) ? forget(o, 'left') : (add(o.id, null, true), learn(m, o))); // it has the group's secret
      o.info = about(m.info);
      o.asked?.(!!m.host);
    } else if (m.t === 'hello') { if (m.members) learn(m, o); }
    else if (m.t === 'members' && o.member) learn(m, o);
    else if (m.t === 'welcome' && o.welcome && isSecret(m.secret)) o.welcome(m);
    else throw Error('protocol');
  }

  /** What follows from who is here: be in the room while someone is missing, and end once nobody is left. */
  function settle() {
    if (over) return;
    publish();
    const all = live(), some = s => all.some(o => o.state === s);
    if (all.length && all.every(o => /lost|failed/.test(o.state))) return end(all.find(o => o.error)?.error ?? 'lost');
    if (!all.length && left.size && !joining && !inviting) return end('alone');
    const need = some('connecting') || some('reconnecting');
    if (need && !door) door = meeting(secret, o => o.member && /connecting/.test(o.state));
    door?.want(need);
  }

  /* ---- meeting in a room ---- */
  const attempts = new Map(); // id -> {n, stop()}
  /** Be in the room of `key`, and connect to whoever `lacking(other)` says. The lower id makes the offers, so that two never cross. */
  function meeting(key, lacking, {stranger = () => null, entered, failed} = {}) {
    const known = id => others.get(id) ?? stranger(id);
    const attempt = async (id, n) => {
      attempts.get(id)?.stop();
      const a = {n, pc: null, stop() { clearTimeout(t); if (attempts.get(id) === a) attempts.delete(id); if (!a.open) a.pc?.close(); }};
      const t = setTimeout(() => { a.stop(); retry(id); }, TRY);
      attempts.set(id, a);
      const set = await config().catch(() => ({})); // no word from the TURN server's keeper: the local network may still do
      if (attempts.get(id) !== a) return null;
      const pc = a.pc = new RTCPeerConnection(set), channel = pc.createDataChannel('link', {negotiated: true, id: 0});
      channel.binaryType = 'arraybuffer';
      channel.onopen = () => {
        if (attempts.get(id) !== a) return;
        a.open = true;
        a.stop();
        const o = known(id);
        if (o && !over) o.link.adopt(pc, channel); else pc.close();
      };
      return a;
    };
    // no path between the two, or a message got lost: a few times, then not before one of them comes again
    const retry = id => { const o = others.get(id); if (o && lacking(o) && L.here.has(id) && ++o.tries < TRIES) start(id); };
    async function start(id) {
      if (me > id) return L.send('want', id, random(8));
      const a = await attempt(id, random(8));
      if (!a) return;
      try { const sdp = await described(a.pc, await a.pc.createOffer()); if (attempts.get(id) === a) L.send('offer', id, a.n, sdp); } catch { a.stop(); }
    }
    const L = lobby({
      secret: key, me, enter, entered, failed,
      met: id => { const o = known(id); if (o && lacking(o)) { o.tries = 0; start(id); } },
      async heard(t, id, n, sdp) {
        if (left.has(id)) return;
        // it has the secret, so it belongs here. One that asks may have lost a connection that looks sound from here
        if (!known(id)) add(id, null, true);
        if (t === 'want') { if (me < id && !attempts.has(id)) start(id); return; }
        if (t === 'offer') {
          if (me < id) return;
          const a = await attempt(id, n);
          if (!a) return;
          try {
            await a.pc.setRemoteDescription({type: 'offer', sdp});
            const back = await described(a.pc, await a.pc.createAnswer());
            if (attempts.get(id) === a) L.send('answer', id, n, back);
          } catch { a.stop(); }
        } else { const a = attempts.get(id); if (a?.n === n) a.pc.setRemoteDescription({type: 'answer', sdp}).catch(a.stop); }
      },
    });
    return L;
  }

  /* ---- bringing a device in ---- */
  /** In the room of a code: each other there is a stranger until it said who it is. `asked(o, host)` then decides. */
  function pairing(key, signal, ms, asked) {
    const entered = Promise.withResolvers(), done = Promise.withResolvers();
    entered.promise.catch(() => {}); done.promise.catch(() => {});
    const stop = e => { clearTimeout(t); signal?.removeEventListener('abort', abort); L.close(); entered.reject(e); done.reject(e); };
    const abort = () => stop(signal.reason ?? Error('aborted'));
    const t = setTimeout(() => stop(Error('unreachable')), ms);
    const L = meeting(key, o => !o.link.open, {
      stranger: id => { if (left.has(id)) return null; const o = add(id); o.asked = host => asked(o, host, done, stop); return o; },
      entered: () => entered.resolve(), failed: () => stop(Error('server')),
    });
    if (signal?.aborted) abort(); else { signal?.addEventListener('abort', abort, {once: true}); L.want(true); }
    return {entered: entered.promise, done: done.promise, stop, leave() { clearTimeout(t); signal?.removeEventListener('abort', abort); L.close(); }};
  }
  const dismiss = o => { o.gone = null; o.link.say({t: 'bye'}); clearTimeout(o.timer); others.delete(o.id); o.link.end('refused', 1000); };

  /**
   * A code for one more device: `{secret, ready, guest, cancel()}`. Show the secret once `ready` resolves (this device is in the room). `guest`
   * resolves with who came, `{id, info, admit(), refuse()}`: nothing is sent to it before `admit()`. The code is of no use after that.
   * Rejects with `server`, `unreachable` (nobody came within `wait`, 5 min), `full`, `lost` (it went again) or the signal's reason.
   */
  function invite({signal, wait: ms = 300000} = {}) {
    const key = newSecret(), no = e => { const p = Promise.reject(e); p.catch(() => {}); return {secret: key, ready: p, guest: p, cancel() {}}; };
    if (over || inviting || joining) return no(Error(over ? 'closed' : 'busy'));
    if (live().length + 1 >= size) return no(Error('full'));
    const p = inviting = pairing(key, signal, ms, (o, host, done) => {
      if (host) return dismiss(o);
      p.leave(); // the first to come; whoever else saw the code finds nobody
      for (const x of [...others.values()]) if (!x.member && x !== o) dismiss(x);
      const answer = Promise.withResolvers();
      answer.promise.catch(() => {});
      o.gone = e => { inviting = null; answer.reject(e ?? Error('lost')); settle(); };
      const once = fn => () => { if (inviting !== p || others.get(o.id) !== o) return; inviting = null; o.gone = null; signal?.removeEventListener('abort', refuse); fn(); };
      const refuse = once(() => { dismiss(o); settle(); });
      signal?.addEventListener('abort', refuse, {once: true});
      done.resolve({id: o.id, info: o.info, lost: answer.promise, refuse, admit: once(() => {
        o.link.say({t: 'welcome', secret, ...roster()});
        add(o.id, null, true);
        tell({t: 'members', ...roster()}, o);
        opened(o, true);
      })});
    });
    p.done.catch(() => { if (inviting === p) { inviting = null; for (const x of [...others.values()]) if (!x.member) forget(x, 'closed'); settle(); } });
    return {secret: key, ready: p.entered, guest: p.done, cancel: () => p.stop(Error('cancelled'))};
  }

  /**
   * Answer another device's code. Resolves once that device let this one in. Rejects with `secret` (malformed), `server` (never got into the room),
   * `unreachable` (nobody there, or no path), `refused`, `lost`, `busy` (this device is in a group with others: leave that first) or the
   * signal's reason.
   */
  function join(key, {signal} = {}) {
    if (!isSecret(key)) return Promise.reject(Error('secret'));
    if (over || inviting || joining || live().length) return Promise.reject(Error(over ? 'closed' : 'busy'));
    const p = joining = pairing(key, signal, wait, (o, host, done, stop) => {
      if (!host) return dismiss(o); // another that saw the code
      p.leave();
      const refuse = () => { dismiss(o); done.reject(signal.reason); };
      o.gone = e => done.reject(e ?? Error('lost'));
      signal?.addEventListener('abort', refuse, {once: true});
      o.welcome = m => {
        o.welcome = o.gone = null;
        signal?.removeEventListener('abort', refuse);
        joining = null;
        door?.close(); door = null;
        secret = m.secret;
        add(o.id, null, true);
        done.resolve(o.id);
        opened(o, true);
        learn(m, o);
      };
    });
    return p.done.finally(() => { if (joining === p) joining = null; });
  }

  /* ---- the whole ---- */
  /** Look for a device again that was given up. */
  function revive(o) { if (o?.state !== 'lost') return false; o.state = 'reconnecting'; o.tries = 0; expect(o); settle(); return true; }
  function wake() {
    if (over || globalThis.document?.hidden) return;
    for (const o of others.values()) {
      o.tries = 0;
      o.link.renew();
      if (revive(o)) tell({t: 'look', id: o.id, from: me}); // it may have given up too: whoever has both can say so
    }
    door?.wake();
  }
  const ears = [[globalThis.window, 'online'], [globalThis.navigator?.connection, 'change'], [globalThis.document, 'visibilitychange']];
  for (const [t, type] of ears) t?.addEventListener?.(type, wake);
  function end(reason, bye) {
    if (over) return;
    over = true;
    for (const [t, type] of ears) t?.removeEventListener?.(type, wake);
    inviting?.stop(Error('closed')); joining?.stop(Error('closed'));
    door?.close();
    for (const a of [...attempts.values()]) a.stop();
    for (const o of others.values()) { clearTimeout(o.timer); if (bye) o.link.say({t: 'bye'}); o.link.end('closed', bye ? 1000 : 0); }
    closed.resolve(reason);
  }
  for (const [id, i] of saved?.members ?? []) add(id, i, true);
  settle();
  return {
    /** This device's id. */
    me,
    /** A cell of the other devices: `{id, info, state}`, `state` one of 'connecting', 'connected', 'reconnecting', 'lost', 'failed' (with `error`). */
    members,
    /** What to keep to be this device in this group again after a reload. It holds the secret: whoever has it is in the group. */
    get saved() { return {me, secret, members: live().map(o => [o.id, o.info]), left: [...left]}; },
    /** How long to wait for a device that dropped, in ms. */
    get patience() { return patience; },
    set patience(ms) { patience = ms; for (const o of live()) if (o.state === 'reconnecting') expect(o); },
    /** Resolves when it is over: 'closed' or 'left' (here), 'alone' (the others left), 'lost' (none came back), or an Error. */
    closed: closed.promise,
    invite, join, wake,
    /** Send to one device. Resolves once its `receive` did. Waits while that device is away; rejects with `lost`, `left`, `restarted`, `size`, `closed`. */
    send(to, meta, bytes) {
      const o = others.get(to);
      if (over || !o?.member || /lost|failed/.test(o.state)) return Promise.reject(Error(over ? 'closed' : o ? o.state : 'left'));
      const p = o.link.send(meta, bytes);
      p.catch(() => {});
      return p;
    },
    /** Leave the group for good: the others stop waiting for this device. */
    leave: () => end('left', true),
    /** Close here only, as closing the app does: with `saved` it can come back. */
    close: () => end('closed'),
  };
}
