// One device of the group as this one sees it: the messages to and from it, in order, each once, over whichever connection is open.
// A connection may go and another come: what had not arrived is sent again. Knows nothing of rooms or of the other devices.
const CHUNK = 16384, TEXT = 65536;

/**
 * `hooks`: `control(m)` (a message that is not the peer's own), `opened(fresh)` (it said hello; `fresh`: it remembers nothing of before),
 * `lost()` (the connection went), `moved({sent, received})`, `receive(meta, bytes)`, `hello()` (what to say first), `fail(error)`.
 */
export function peer({id, leads, run, maxBytes, stall, grace, config}, hooks) {
  let pc = null, channel = null, heard = false, theirs = null, incoming = null, stalled = 0, waiting = 0, renewing = false;
  let sent = 0, taken = 0;
  const queue = [];
  const say = m => { if (channel?.readyState === 'open') channel.send(JSON.stringify(m)); };
  const watch = () => { clearTimeout(stalled); if (heard && (incoming || queue.length)) stalled = setTimeout(lost, stall); };
  const progress = () => {
    watch();
    const q = queue[0];
    hooks.moved?.({sent: q && {meta: q.meta, done: q.done, size: q.bytes.length}, received: incoming ? {meta: incoming.meta, done: incoming.done, size: incoming.size} : undefined});
  };
  function drop() {
    clearTimeout(stalled); clearTimeout(waiting);
    const old = pc;
    pc = channel = incoming = null;
    heard = renewing = false;
    return old;
  }
  function lost() { if (!pc) return; drop().close(); hooks.lost(); }

  async function pump() {
    const q = queue[0], c = channel;
    if (!q || !heard || q.on === c) return;
    q.on = c; q.done = 0;
    try {
      c.bufferedAmountLowThreshold = 65536;
      say({t: 'start', n: q.n, meta: q.meta, size: q.bytes.length});
      progress();
      while (q.done < q.bytes.length) {
        if (c.bufferedAmount > 262144) await new Promise(r => { c.onbufferedamountlow = r; });
        if (c !== channel || queue[0] !== q) return;
        c.send(q.bytes.slice(q.done, q.done + CHUNK));
        q.done = Math.min(q.done + CHUNK, q.bytes.length);
        progress();
      }
      say({t: 'end', n: q.n});
    } catch { if (c === channel) lost(); }
  }
  const bad = () => { throw Error('protocol'); };
  function hear(data) {
    if (typeof data !== 'string') {
      if (!incoming || (incoming.done += data.byteLength) > incoming.size) bad();
      incoming.chunks.push(data);
      return progress();
    }
    if (data.length > TEXT) bad();
    const m = JSON.parse(data);
    if (m.t === 'hello') {
      if (heard || m.v !== 1) throw Error(heard ? 'protocol' : 'version');
      const fresh = theirs !== m.run, again = theirs !== null && fresh;
      heard = true;
      hooks.control(m);
      if (!heard) return; // sent away
      if (fresh) { // its app started anew: the count starts again, and what was meant for the one before has no use
        theirs = m.run; taken = 0;
        if (again) { sent = 0; for (const q of queue.splice(0)) q.reject(Error('restarted')); }
      }
      hooks.opened(fresh);
      return void pump();
    }
    if (!heard) bad();
    if (m.t === 'start') {
      if (incoming || !Number.isSafeInteger(m.size) || m.size < 0 || m.size > maxBytes) bad();
      incoming = {n: m.n, meta: m.meta, size: m.size, chunks: [], done: 0};
      progress();
    } else if (m.t === 'end') {
      const {n, meta, size, chunks, done} = incoming ?? {};
      if (n !== m.n || done !== size) bad();
      incoming = null;
      watch();
      let dealt = handled;
      if (n > taken) { // else one that was sent again because the word of its arrival got lost
        if (n !== taken + 1) bad();
        taken = n;
        const bytes = new Uint8Array(size);
        let at = 0;
        for (const part of chunks) { bytes.set(new Uint8Array(part), at); at += part.byteLength; }
        dealt = handled = hooks.receive(meta, bytes);
      }
      const of = theirs;
      dealt.then(() => { if (of === theirs) say({t: 'ok', n}); }, hooks.fail);
    } else if (m.t === 'ok') {
      if (queue[0]?.n !== m.n) return;
      queue.shift().resolve();
      progress();
      pump();
    } else if (m.t === 'renew') { if (leads) renew(); }
    else if (m.t === 'sdp') describe(m);
    else if (m.t === 'ice') pc.addIceCandidate(m.candidate).catch(() => {});
    else hooks.control(m);
  }
  let handled = Promise.resolve();

  // Looks for a better path while the present one still works. One side makes every offer, so that two cannot cross.
  async function renew() {
    if (!pc) return;
    if (!leads) return say({t: 'renew'});
    if (renewing) return;
    renewing = true;
    const mine = pc;
    try {
      await servers(mine);
      await mine.setLocalDescription(await mine.createOffer({iceRestart: true}));
      if (mine === pc) say({t: 'sdp', type: 'offer', sdp: mine.localDescription.sdp});
    } catch { renewing = false; } // if it matters the connection drops, and they meet again
  }
  const servers = async on => { try { on.setConfiguration({...on.getConfiguration(), iceServers: (await config()).iceServers ?? []}); } catch { /* the ones it has */ } };
  async function describe({type, sdp}) {
    const mine = pc;
    try {
      if (type === 'offer') await servers(mine);
      await mine.setRemoteDescription({type, sdp});
      if (type === 'answer') { renewing = false; return; }
      await mine.setLocalDescription();
      if (mine === pc) say({t: 'sdp', type: 'answer', sdp: mine.localDescription.sdp});
    } catch { renewing = false; }
  }
  return {
    id, say, renew,
    get open() { return !!channel; },
    /** Take over an open connection, in place of the one before. */
    adopt(connection, c) {
      const old = drop();
      pc = connection; channel = c;
      old?.close();
      c.onmessage = ({data}) => { if (c === channel) try { hear(data); } catch (e) { hooks.fail(e); } };
      c.onclose = c.onerror = () => { if (c === channel) lost(); };
      connection.onconnectionstatechange = () => {
        if (connection !== pc) return;
        clearTimeout(waiting);
        if (connection.connectionState === 'failed') lost();
        else if (connection.connectionState === 'disconnected') waiting = setTimeout(lost, grace); // often mends itself within moments
      };
      connection.onicecandidate = ({candidate}) => { if (candidate && connection === pc) say({t: 'ice', candidate}); };
      say({t: 'hello', v: 1, run, ...hooks.hello()});
    },
    send(meta, bytes = new Uint8Array()) {
      if (bytes.length > maxBytes) return Promise.reject(Error('size'));
      return new Promise((resolve, reject) => { queue.push({n: ++sent, meta, bytes, done: 0, resolve, reject}); pump(); });
    },
    /** Give up what waits to be sent, and close, after `linger` ms for the last words. */
    end(reason, linger = 0) {
      const old = drop();
      if (linger) setTimeout(() => old?.close(), linger); else old?.close();
      for (const q of queue.splice(0)) q.reject(Error(reason));
    },
  };
}
