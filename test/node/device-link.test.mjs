// The server's room and the driver's small parts, DOM-free.
import test from 'node:test';
import assert from 'node:assert/strict';
import {room, parse, isRoom, isDevice} from '../../src/compositions/device-link/room.js';
import {joinLink, readJoin, newSecret, isSecret} from '../../src/compositions/device-link/index.js';

const id = c => c.repeat(32), mac = 'f'.repeat(64), n = '0'.repeat(16);
function hall(limits) {
  const list = [];
  const r = room(() => [...list], limits);
  const enter = (me, since = 0) => {
    const got = [], p = {me, since, got, sent: 0, send: t => got.push(JSON.parse(t)), close() { p.closed = true; const i = list.indexOf(p); if (i >= 0) list.splice(i, 1); }, note: v => Object.assign(p, v)};
    return r.enter(me, () => { list.push(p); return p; }) ? p : null;
  };
  return {r, enter, list};
}
const say = (to, t = 'offer', sdp = 'v=0\r\n') => JSON.stringify({t, to, n, sdp, mac, extra: 'x'});

test('each who comes hears of the others, and they of it', () => {
  const {enter} = hall();
  const [a, b, c] = ['a', 'b', 'c'].map(x => enter(id(x)));
  assert.deepEqual(a.got, [{t: 'meet', id: id('b')}, {t: 'meet', id: id('c')}]);
  assert.deepEqual(b.got, [{t: 'meet', id: id('a')}, {t: 'meet', id: id('c')}]);
  assert.deepEqual(c.got, [{t: 'meet', id: id('a')}, {t: 'meet', id: id('b')}]);
});
test('a message goes to the one it is for alone, with the sender\'s true id and nothing extra', () => {
  const {r, enter} = hall(), [a, b, c] = ['a', 'b', 'c'].map(x => enter(id(x)));
  for (const p of [a, b, c]) p.got.length = 0;
  r.message(a, say(id('b')));
  assert.deepEqual([a.got, b.got, c.got], [[], [{t: 'offer', n, sdp: 'v=0\r\n', mac, from: id('a')}], []]);
  r.message(a, say(id('d')));
  assert.equal(a.closed, undefined, 'one that has just gone is no fault');
});
test('what is not in the contract closes the sender only', () => {
  for (const bad of ['', 'x', '{}', 'null', say('zz'), say(id('b'), 'hello'), say(id('b'), 'offer', 'x'), say(id('b'), 'want', 'v=0'), say(id('a')), say(id('b'), 'offer', 'v=0' + 'x'.repeat(16000)), 7]) {
    const {r, enter} = hall(), [a, b] = ['a', 'b'].map(x => enter(id(x)));
    b.got.length = 0;
    r.message(a, bad);
    assert.deepEqual([a.closed, b.closed, b.got], [true, undefined, []], String(bad).slice(0, 60));
  }
  assert.equal(parse(say(id('b'), 'want', '')).t, 'want');
});
test('a full room, a device that comes back, one that talks too much, and the time', () => {
  const {r, enter, list} = hall({size: 2, messages: 3, waiting: 100}), a = enter(id('a'), 0), b = enter(id('b'), 50);
  assert.equal(enter(id('c')), null);
  assert.equal(enter('nonsense'), null);
  const again = enter(id('a'), 60);
  assert.deepEqual([a.closed, !!again, list.length], [true, true, 2]);
  for (let i = 0; i < 4; i++) r.message(b, say(id('a')));
  assert.equal(b.closed, true);
  assert.equal(r.expire(100), 160);
  assert.equal(r.expire(160), null);
  assert.equal(list.length, 0);
  assert.deepEqual([isRoom(mac), isRoom('a'), isDevice(id('a')), isDevice(undefined)], [true, false, true, false]);
});
test('a code is a link with the secret after the #, or the bare secret', () => {
  const s = newSecret(), link = joinLink(s, {at: 'https://app.example/x?y=1#old', note: 'Home & more'});
  assert.equal(isSecret(s), true);
  assert.equal(new URL(link).pathname + new URL(link).search, '/x?y=1');
  assert.deepEqual(readJoin(link), {secret: s, note: 'Home & more'});
  assert.deepEqual(readJoin(` ${s.toUpperCase()} `), {secret: s, note: ''});
  for (const x of ['', null, 'hello', s.slice(1), `https://app.example/#join=${s.slice(2)}`]) assert.equal(readJoin(x), null);
});
