// A device's side of the room (room.js): it keeps a socket there while it is `wanted`, says who else is there, and checks and signs
// what they tell each other. The secret signs, so the server cannot pose as a device, change a message or send it to another.
const utf8 = s => new TextEncoder().encode(s);
export const hex = bytes => Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('');
export const random = bytes => hex(crypto.getRandomValues(new Uint8Array(bytes)));
/** A new secret: 24 random bytes as 48 hex digits. */
export const newSecret = () => random(24);
export const isSecret = s => typeof s === 'string' && /^[a-f0-9]{48}$/.test(s);

/**
 * `{want(on), send(t, to, n, sdp), wake(), here, close()}`. `enter(room, me)` gives the socket's URL, or a WebSocket, or a promise of one. `met(id)`: a
 * device is there. `heard(t, from, n, sdp)`: a genuine message. `entered()` and `failed()`: the first try to get in did, or did not.
 */
export function lobby({secret, me, enter, met, heard, entered, failed}) {
  let ws = null, wanted = false, over = false, timer = 0, pause = 1000, tried = false, opening = false, names = null, key = null, last = Promise.resolve();
  const here = new Set();
  const made = Promise.all([
    crypto.subtle.digest('SHA-256', utf8(secret)),
    crypto.subtle.importKey('raw', utf8(secret), {name: 'HMAC', hash: 'SHA-256'}, false, ['sign']),
  ]).then(([room, k]) => { names = hex(room); key = k; });
  const sign = async (...parts) => hex(await crypto.subtle.sign('HMAC', key, utf8(JSON.stringify(parts))));
  const inOrder = fn => { last = last.then(() => over || fn()).catch(() => {}); }; // signing takes a moment, and must not reorder them

  async function open() {
    await made;
    if (ws || opening || !wanted || over) return;
    let s;
    opening = true;
    try { const u = await enter(names, me); if (ws || !wanted || over) return; s = typeof u === 'string' || u instanceof URL ? new WebSocket(u) : u; } catch { return again(); } finally { opening = false; }
    ws = s;
    s.onopen = () => { tried = true; pause = 1000; entered?.(); entered = null; };
    s.onmessage = ({data}) => {
      let m;
      try { m = JSON.parse(data); } catch { return; }
      if (s !== ws) return;
      if (m.t === 'meet') { here.add(m.id); inOrder(() => ws === s && met(m.id)); return; }
      inOrder(async () => { if (m.from !== me && await sign(m.t, m.from, me, m.n, m.sdp) === m.mac && ws === s) { here.add(m.from); heard(m.t, m.from, m.n, m.sdp); } });
    };
    s.onclose = s.onerror = () => { if (s !== ws) return; ws = null; here.clear(); again(); };
  }
  function again() {
    if (!tried) { tried = true; failed?.(); }
    if (!wanted || over) return;
    // spread out, so that a server that is down is not rushed when it returns
    clearTimeout(timer);
    timer = setTimeout(open, pause * (0.5 + Math.random()));
    pause = Math.min(pause * 2, 30000);
  }
  function drop() { clearTimeout(timer); const s = ws; ws = null; here.clear(); s?.close(); }
  return {
    here,
    /** Be in the room, or not. */
    want(on) { if (on === wanted || over) return; wanted = on; if (on) { pause = 1000; open(); } else drop(); },
    send: (t, to, n, sdp = '') => inOrder(async () => { const mac = await sign(t, me, to, n, sdp); if (ws?.readyState === 1) ws.send(JSON.stringify({t, to, n, sdp, mac})); }),
    /** The network or the person came back: do not sit out a pause. */
    wake() { if (wanted && !ws && !over) { clearTimeout(timer); pause = 1000; open(); } },
    close() { over = true; wanted = false; drop(); },
  };
}
