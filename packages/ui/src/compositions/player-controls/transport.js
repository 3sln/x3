// The Transport contract, and an adapter that makes any <audio>/<video> element one.
//
//   transport.playing, position, duration, rate, title       cells (required)
//   transport.sleep                                         a cell (optional, with setSleep)
//   transport.play() / pause() / seek(seconds) / setRate(rate)        required
//   transport.skipBy(delta), next(), prev(), setSleep(value)          optional
//
// A cell is {onDirty(fn) -> unsubscribe, getValue(), hasValue?()} (dodo's cell/derive, ngin…).
// `play` and `pause` are explicit and idempotent: nothing in this package ever calls a toggle,
// so a lock-screen "pause" can never start playback. A transport is "loaded" while it has a
// title or a known duration; the controls are disabled until then.
import {cell, constant, isCell, ready} from '../../internal/cells.js';

export const FIELDS = ['playing', 'position', 'duration', 'rate', 'title', 'sleep'];
/** The default playback rates (the speed radios and `player.rate`). */
export const RATES = [0.8, 1, 1.25, 1.5, 2];

/** A plain snapshot of a transport's cells: {playing, position, …}. A cell without a value (or failing) reads as undefined. */
export function snapshot(tr) {
  const s = {};
  for (const k of FIELDS) { const c = tr[k]; try { s[k] = isCell(c) && ready(c) ? c.getValue() : undefined; } catch { /* reads as unknown */ } }
  return s;
}

/** True once there is something to control. */
export const loaded = s => !!s.title || s.duration > 0;

/**
 * Wrap a media element. `{title}` is a cell or a string (default: the element's `title`
 * attribute, re-read on media events, so an untitled element is "nothing playing"). Chapters,
 * next/prev and sleep are the app's to add: `Object.assign(fromMediaElement(el), {next, prev})`.
 * Returns the transport; `transport.dispose()` removes the element listeners.
 */
export function fromMediaElement(el, {title} = {}) {
  const num = n => n || 0;  // NaN before metadata
  const c = {playing: cell(false), position: cell(0), duration: cell(0), rate: cell(1)};
  const own = title === undefined ? cell(el.title) : null;
  const read = () => {
    c.playing.setValue(!el.paused && !el.ended);
    c.position.setValue(num(el.currentTime));
    c.duration.setValue(num(el.duration));
    c.rate.setValue(el.playbackRate);
    own?.setValue(el.title);
  };
  const names = ['play', 'pause', 'playing', 'waiting', 'ended', 'seeked', 'ratechange', 'durationchange', 'loadedmetadata', 'emptied', 'timeupdate'];
  for (const n of names) el.addEventListener(n, read);
  read();
  return {
    ...c, title: own ?? (isCell(title) ? title : constant(title)),
    play: () => el.play().catch(() => {}), // autoplay refusals are expected
    pause: () => el.pause(),
    seek: s => { el.currentTime = Math.max(0, Math.min(num(el.duration) || s, s)); read(); },
    setRate: r => { el.playbackRate = r; },
    dispose() { for (const n of names) el.removeEventListener(n, read); },
  };
}
