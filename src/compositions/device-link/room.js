// @3sln/x3/device-link/room: what the server does so that devices can meet, DOM-free and with nothing of any platform in it. A room
// is named by the digest of a secret that the server never sees. It says who is there and passes their descriptions on, each to the
// one it is for. It keeps nothing but its open sockets. The contract is in deck/device-link.md.

/** Most devices in a room, how long one may wait there (ms), what one may send, and the longest message (characters). */
export const LIMITS = Object.freeze({size: 8, waiting: 600000, messages: 400, length: 16000});

const ID = /^[a-f0-9]{32}$/, N = /^[a-f0-9]{16}$/, MAC = /^[a-f0-9]{64}$/;
/** Whether `s` names a room (64 hex digits) or a device (32). */
export const isRoom = s => MAC.test(s ?? '');
export const isDevice = s => ID.test(s ?? '');

/** The four fields that are passed on from `data`, a device's message, or null when it is not one of the contract's. */
export function parse(data, length = LIMITS.length) {
  if (typeof data !== 'string' || data.length > length) return null;
  let m;
  try { m = JSON.parse(data); } catch { return null; }
  const {t, to, n, sdp, mac} = m ?? {};
  if (!['want', 'offer', 'answer'].includes(t) || !isDevice(to) || !N.test(n) || !MAC.test(mac) || typeof sdp !== 'string') return null;
  return (t === 'want' ? sdp === '' : sdp.startsWith('v=0')) ? {t, to, n, sdp, mac} : null;
}

/**
 * The room over `peers()`, the records of its open sockets: `{me, since, sent, send(text), close(), note(values)}`, where `me` is the
 * device's id, `since` when it came (ms), `sent` how many messages it sent, and `note` keeps values with the socket.
 */
export function room(peers, limits = {}) {
  const {size, waiting, messages, length} = {...LIMITS, ...limits};
  return {
    /**
     * Device `me` wants in. `accept()` opens its socket and returns its record. False when the room is full. One that is there already
     * by that id gives its place up: its socket may be dead without knowing.
     */
    enter(me, accept) {
      const all = peers(), others = all.filter(p => p.me !== me);
      if (!isDevice(me) || others.length >= size) return false;
      for (const p of all) if (p.me === me) p.close();
      const peer = accept();
      for (const p of others) {
        p.send(JSON.stringify({t: 'meet', id: me}));
        peer.send(JSON.stringify({t: 'meet', id: p.me}));
      }
      return true;
    },
    /** `peer` said `data`: it goes to the one it is for, if that is still here. Anything not in the contract closes the sender's socket. */
    message(peer, data) {
      const m = parse(data, length), sent = (peer.sent ?? 0) + 1;
      if (!m || m.to === peer.me || sent > messages) return peer.close();
      peer.note({sent});
      const {to, ...rest} = m;
      peers().find(p => p.me === to)?.send(JSON.stringify({...rest, from: peer.me}));
    },
    /** Close the sockets that waited long enough at `now`. Returns when to look again, or null when nobody is left. */
    expire(now = Date.now()) {
      let next = null;
      for (const p of peers()) {
        const end = p.since + waiting;
        if (end <= now) p.close(); else next = Math.min(next ?? Infinity, end);
      }
      return next;
    },
  };
}
