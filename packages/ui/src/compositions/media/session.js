// mediaSession(ui, transport, options) -> dispose
//
// The page has ONE OS media session (lock screen, headset buttons, notification), so it has one
// owner: starting a session disposes the previous one. The handlers call the transport directly
// and explicitly: `pause` never toggles, so a Bluetooth "pause" while paused cannot start
// playback. It also reports metadata, playback state and position state (re-sent only when the
// position jumps or the rate/duration/state changes, not on every tick), and disposing clears
// every handler and the state.
//
// Options:
//   policy    'skip' (default) | 'chapter'. What previous/next track do: skip back/forward by the
//             in-app amounts (Android shows only four actions, and a book is one "track"), or
//             move between chapters (needs transport.next/prev).
//   skip      [10, 30]
//   metadata  snapshot => MediaMetadataInit  (default: {title}); the snapshot is the transport's cells read now
//   mediaSession  override navigator.mediaSession (tests, other windows)
import {loaded, snapshot, FIELDS} from './transport.js';

const owners = new Map(); // MediaSession -> dispose of its current owner

export function mediaSession(ui, tr, {policy = 'skip', skip = [10, 30], metadata = s => ({title: s.title ?? ''}), mediaSession: ms = ui.win.navigator?.mediaSession} = {}) {
  if (!ms) return () => {};
  owners.get(ms)?.();
  const st = () => snapshot(tr);
  const by = d => (tr.skipBy ? tr.skipBy(d) : tr.seek(Math.max(0, st().position + d)));
  const pause = () => { if (st().playing) tr.pause(); };
  const chapters = policy === 'chapter';
  const handlers = {
    play: () => { if (!st().playing) tr.play(); },
    pause, stop: pause,
    seekbackward: d => by(-(d?.seekOffset ?? skip[0])),
    seekforward: d => by(d?.seekOffset ?? skip[1]),
    seekto: d => tr.seek(d.seekTime),
    previoustrack: chapters ? (tr.prev ? () => tr.prev() : null) : () => by(-skip[0]),
    nexttrack: chapters ? (tr.next ? () => tr.next() : null) : () => by(skip[1]),
  };
  const set = (a, f) => { try { ms.setActionHandler(a, f); } catch { /* action unsupported here */ } };
  for (const [a, f] of Object.entries(handlers)) if (f) set(a, f);

  let meta = '', pos = null;
  const sync = () => {
    const s = st(), on = loaded(s), now = performance.now();
    try { ms.playbackState = !on ? 'none' : s.playing ? 'playing' : 'paused'; } catch { /* readonly engines */ }
    const m = on ? metadata(s) : null, key = JSON.stringify(m);
    if (key !== meta) { meta = key; try { ms.metadata = m && ui.win.MediaMetadata ? new ui.win.MediaMetadata(m) : null; } catch { /* bad artwork */ } }
    if (!(s.duration > 0) || !ms.setPositionState) return;
    const rate = s.rate || 1;
    const drift = pos ? Math.abs(s.position - (pos.position + (pos.playing ? ((now - pos.at) / 1000) * pos.rate : 0))) : Infinity;
    if (drift < 1 && pos.playing === s.playing && pos.rate === rate && pos.duration === s.duration) return;
    pos = {position: s.position, playing: s.playing, rate, duration: s.duration, at: now};
    try { ms.setPositionState({duration: s.duration, position: Math.min(s.position, s.duration), playbackRate: rate}); } catch { /* out of range */ }
  };
  // the transport's cells; sync is cheap and only re-sends what moved
  const offs = FIELDS.map(k => tr[k]?.onDirty(sync));
  sync();
  const dispose = () => {
    if (owners.get(ms) !== dispose) return;
    owners.delete(ms);
    offs.forEach(o => o?.());
    for (const a of Object.keys(handlers)) set(a, null);
    try { ms.metadata = null; ms.playbackState = 'none'; ms.setPositionState?.(); } catch { /* ignore */ }
  };
  owners.set(ms, dispose);
  return dispose;
}
