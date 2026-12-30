// @3sln/x3/device-link: real connections between groups in one page, introduced by the real room over a stand-in for its socket.
import {expect} from 'chai';
import {deviceGroup} from '../../src/compositions/device-link/index.js';
import {room} from '../../src/compositions/device-link/room.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 8000) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(15); return !!fn(); };
const text = b => new TextDecoder().decode(b), bytes = s => new TextEncoder().encode(s);
const made = [];
afterEach(() => { for (const g of made.splice(0)) g.close(); });

/** The server: its rooms, and a socket for each device in one. `spy(message)` may change what is passed on, or drop it (null). */
function server() {
  const rooms = new Map(), s = {down: false, log: [], spy: m => m, entries: 0, open: () => [...rooms.values()].reduce((n, r) => n + r.list.length, 0), rooms};
  s.enter = (name, me) => {
    s.entries++;
    const ws = {readyState: 0};
    const list = (rooms.get(name) ?? rooms.set(name, {list: []}).get(name)).list, r = room(() => [...list]);
    let p = null;
    const shut = () => { if (ws.readyState === 3) return; ws.readyState = 3; const i = list.indexOf(p); if (i >= 0) list.splice(i, 1); setTimeout(() => ws.onclose?.()); };
    ws.close = shut;
    ws.send = d => { const m = JSON.parse(d); s.log.push(m); if (s.apart?.includes(m.to) && s.apart.includes(me)) return; setTimeout(() => p && list.includes(p) && r.message(p, d)); };
    setTimeout(() => {
      if (ws.readyState) return;
      if (s.down || !r.enter(me, () => {
        p = {me, since: Date.now(), sent: 0, close: shut, note: v => Object.assign(p, v), send: d => { const m = s.spy(JSON.parse(d)); if (m) setTimeout(() => ws.onmessage?.({data: JSON.stringify(m)})); }};
        ws.readyState = 1;
        setTimeout(() => ws.onopen?.());
        list.push(p);
        return p;
      })) shut();
    });
    return ws;
  };
  return s;
}
function device(sv, name, options = {}) {
  const got = [], met = [];
  const g = deviceGroup({signaling: sv.enter, info: {name}, receive: async (from, meta, b) => { got.push([from, meta, text(b)]); }, connected: (id, {fresh}) => met.push([id, fresh]), grace: 1000, ...options});
  made.push(g);
  return Object.assign(g, {got, met, name, up: () => g.members.getValue().filter(m => m.state === 'connected').length});
}
async function bring(host, guest) {
  const i = host.invite();
  await i.ready;
  const joined = guest.join(i.secret), who = await i.guest;
  who.admit();
  expect(await joined).to.equal(host.me);
  return who;
}
async function trio(options) {
  const sv = server(), [a, b, c] = ['Laptop', 'Phone', 'Tablet'].map(n => device(sv, n, options));
  await bring(a, b);
  await bring(b, c); // by the one that came second: any of them can
  expect(await until(() => [a, b, c].every(g => g.up() === 2)), 'each to each').to.equal(true);
  return {sv, a, b, c};
}

describe('device link', () => {
  it('two devices: nothing goes before the first agrees; then messages both ways, large ones too, and nothing stays at the server', async () => {
    const sv = server(), a = device(sv, 'Laptop'), b = device(sv, 'Phone'), i = a.invite();
    await i.ready;
    const joined = b.join(i.secret), who = await i.guest;
    expect(who.info).to.deep.equal({name: 'Phone'});
    await sleep(50);
    expect([a.members.getValue().length, b.members.getValue().length]).to.deep.equal([0, 0]);
    who.admit();
    await joined;
    expect(b.members.getValue()).to.deep.equal([{id: a.me, info: {name: 'Laptop'}, state: 'connected'}]);
    const big = 'x'.repeat(300000);
    await Promise.all([a.send(b.me, {k: 1}, bytes('one')), a.send(b.me, {k: 2}, bytes(big)), a.send(b.me, {k: 3}), b.send(a.me, {k: 4}, bytes('back'))]);
    expect(b.got.map(([f, m, t]) => [f === a.me, m.k, t.length])).to.deep.equal([[true, 1, 3], [true, 2, 300000], [true, 3, 0]]);
    expect(a.got).to.deep.equal([[b.me, {k: 4}, 'back']]);
    expect(sv.open()).to.equal(0);
    expect(sv.log.some(m => m.t === 'offer' && m.mac.length === 64)).to.equal(true);
  });

  it('three devices, the third brought in by the second: each is linked to each, and one sends to both', async function () {
    this.timeout(30000);
    const {sv, a, b, c} = await trio();
    expect(a.members.getValue().map(m => m.info.name).sort()).to.deep.equal(['Phone', 'Tablet']);
    await Promise.all(a.members.getValue().map(m => a.send(m.id, 'hi', bytes('all'))));
    expect([b.got.length, c.got.length]).to.deep.equal([1, 1]);
    await c.send(a.me, 'direct');
    expect(a.got).to.deep.equal([[c.me, 'direct', '']]);
    expect(await until(() => sv.open() === 0), 'nobody waits at the server').to.equal(true);
  });

  it('two that cannot reach each other: the group goes on through the one that reaches both', async function () {
    this.timeout(15000);
    const sv = server(), [a, b, c] = ['A', 'B', 'C'].map(n => device(sv, n, {wait: 2500}));
    await bring(b, a);
    sv.apart = [a.me, c.me];
    await bring(b, c);
    expect(await until(() => a.members.getValue().some(m => m.state === 'lost') && c.members.getValue().some(m => m.state === 'lost'), 6000)).to.equal(true);
    expect([a.up(), b.up(), c.up()]).to.deep.equal([1, 2, 1]);
    await a.send(b.me, 'to pass on');
    await b.send(c.me, b.got[0][1]);
    expect(c.got[0][1]).to.equal('to pass on');
    sv.apart = null; // a path opens, and one of them is looked at again
    a.wake();
    expect(await until(() => a.up() === 2 && c.up() === 2)).to.equal(true);
  });

  it('one that drops comes back by itself, and gets what was sent meanwhile, once and in order', async function () {
    this.timeout(30000);
    const real = RTCPeerConnection, all = [];
    window.RTCPeerConnection = class extends real { constructor(...x) { super(...x); all.push(this); } };
    try {
      const {sv, a, b, c} = await trio();
      sv.down = true;
      for (const pc of all) pc.close(); // every connection at once
      expect(await until(() => [a, b, c].every(g => g.up() === 0))).to.equal(true);
      const sends = [1, 2, 3].map(k => a.send(c.me, k));
      await sleep(100);
      sv.down = false;
      for (const g of [a, b, c]) g.wake();
      expect(await until(() => [a, b, c].every(g => g.up() === 2), 15000)).to.equal(true);
      await Promise.all(sends);
      expect(c.got.map(x => x[1])).to.deep.equal([1, 2, 3]);
      expect(a.met.every(([, fresh], i) => fresh === (i < 2)), 'they remember each other').to.equal(true);
    } finally { window.RTCPeerConnection = real; }
  });

  it('a reload with `saved`: the same device in the same group, new to what was sent before', async function () {
    this.timeout(30000);
    const {sv, a, b, c} = await trio(), saved = JSON.parse(JSON.stringify(b.saved));
    b.close();
    expect(await b.closed).to.equal('closed');
    expect(await until(() => a.up() === 1 && c.up() === 1)).to.equal(true);
    const b2 = device(sv, 'Phone', {saved});
    expect(b2.me).to.equal(b.me);
    expect(await until(() => [a, b2, c].every(g => g.up() === 2), 15000)).to.equal(true);
    expect(a.met.at(-1)).to.deep.equal([b.me, true]);
    await a.send(b2.me, 'again');
    expect(b2.got).to.deep.equal([[a.me, 'again', '']]);
  });

  it('leaving is told to all, once and for good; the last one is alone', async function () {
    this.timeout(30000);
    const {a, b, c} = await trio();
    c.leave();
    expect(await c.closed).to.equal('left');
    expect(await until(() => a.members.getValue().length === 1 && b.members.getValue().length === 1)).to.equal(true);
    let why;
    a.send(c.me, 'x').catch(e => { why = e.message; });
    await until(() => why);
    expect(why).to.equal('left');
    b.leave();
    expect(await a.closed).to.equal('alone');
  });

  it('a code works for one device; refusing, a wrong code, a server that is down and nobody there each say so', async function () {
    this.timeout(20000);
    const sv = server(), a = device(sv, 'A'), b = device(sv, 'B', {wait: 1500}), c = device(sv, 'C', {wait: 1500});
    const why = p => p.then(() => 'in', e => e.message);
    const i = a.invite();
    await i.ready;
    const first = why(b.join(i.secret)), who = await i.guest, second = why(c.join(i.secret));
    who.refuse();
    expect(await first).to.equal('refused');
    expect(await second).to.equal('unreachable');
    expect(await why(b.join('nope'))).to.equal('secret');
    sv.down = true;
    expect(await why(b.join(i.secret))).to.equal('server');
    sv.down = false;
    const j = a.invite();
    j.cancel();
    expect(await why(j.guest)).to.equal('cancelled');
    const w = await bring(a, b);
    expect(w.info.name).to.equal('B');
    expect(await why(b.join(i.secret)), 'in a group already').to.equal('busy');
  });

  it('a server that changes a message, or passes it on as another\'s, gets nowhere', async function () {
    this.timeout(15000);
    const sv = server(), a = device(sv, 'A'), b = device(sv, 'B', {wait: 1200}), i = a.invite();
    await i.ready;
    sv.spy = m => (m.sdp ? {...m, sdp: m.sdp.replace(/fingerprint:sha-256 ../, 'fingerprint:sha-256 00')} : m);
    expect(await b.join(i.secret).then(() => 'in', e => e.message)).to.equal('unreachable');
    i.cancel();
  });

  it('a device that never comes back is lost after `patience`; patience 0 ends at once', async function () {
    this.timeout(15000);
    const sv = server(), a = device(sv, 'A'), b = device(sv, 'B');
    await bring(a, b);
    a.patience = 0;
    b.close();
    expect(await a.closed).to.equal('lost');
  });

  it('what the app cannot take puts that device aside, with the error', async function () {
    this.timeout(30000);
    const {a, b, c} = await trio(), bad = device(server(), 'x');
    bad.close();
    expect(a.up()).to.equal(2);
    const sv = server(), d = device(sv, 'D', {receive: async () => { throw Error('not ours'); }}), e = device(sv, 'E');
    await bring(d, e);
    e.send(d.me, 'x');
    expect((await d.closed).message).to.equal('not ours');
    await b.send(c.me, 'the others are untouched');
  });

  it('`signaling` takes an address, and `rtc` a function asked for each connection (STUN, TURN)', async () => {
    const real = [window.WebSocket, window.RTCPeerConnection], urls = [], sets = [], sv = server();
    window.WebSocket = class { constructor(u) { urls.push(String(u)); const [, room, me] = /\/([^/]+)\?.*me=(\w+)/.exec(u); return sv.enter(room, me); } };
    window.RTCPeerConnection = class extends real[1] { constructor(c) { sets.push(c); super(c); } };
    try {
      let asked = 0;
      const rtc = async () => ({iceServers: [{urls: 'turn:turn.example:3478', username: `u${++asked}`, credential: 'p'}]});
      const a = device(sv, 'A', {signaling: 'https://meet.example/signal?app=tally', rtc}), b = device(sv, 'B', {signaling: '/signal', rtc: {iceServers: []}});
      await bring(a, b);
      expect(urls.find(u => u.startsWith('wss://meet.example/signal/'))).to.match(/^wss:\/\/meet\.example\/signal\/[a-f0-9]{64}\?app=tally&me=[a-f0-9]{32}$/);
      expect(urls.some(u => u.startsWith(`ws://${location.host}/signal/`))).to.equal(true);
      expect(sets.some(c => c.iceServers[0]?.username === 'u1')).to.equal(true);
    } finally { [window.WebSocket, window.RTCPeerConnection] = real; }
  });
});
