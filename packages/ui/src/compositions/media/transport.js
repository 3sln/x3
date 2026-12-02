// The Transport contract, and an adapter that makes any <audio>/<video> element one.
//
//   transport.state() -> {playing, position, duration, rate, title?, chapters?, chapter?, buffering?, sleep?}
//   transport.play() / pause() / seek(seconds) / setRate(rate)        required
//   transport.skipBy(delta), next(), prev(), setSleep(value)          optional
//   transport.addEventListener('change', fn)                          required (an EventTarget)
//
// `play` and `pause` are explicit and idempotent: nothing in this package ever calls a toggle,
// so a lock-screen "pause" can never start playback. A transport is "loaded" while it has a
// title or a known duration; commands are unavailable until then.

/** True once there is something to control. */
export const loaded = s => !!s.title || s.duration > 0;

/**
 * Wrap a media element. `{title}` is a function returning the title (default: the element's
 * `title` attribute, so an untitled element is "nothing playing"). Chapters, next/prev and sleep are the app's to add: `Object.assign(fromMediaElement(el), {next, prev})`. Returns the transport;
 * `transport.dispose()` removes the element listeners.
 */
export function fromMediaElement(el, {title = () => el.title} = {}) {
  const t = new EventTarget();
  const emit = () => t.dispatchEvent(new Event('change'));
  const names = ['play', 'pause', 'playing', 'waiting', 'ended', 'seeked', 'ratechange', 'durationchange', 'loadedmetadata', 'emptied', 'timeupdate'];
  for (const n of names) el.addEventListener(n, emit);
  const num = n => n || 0;  // NaN before metadata
  return Object.assign(t, {
    state() {
      const position = num(el.currentTime);
      return {
        playing: !el.paused && !el.ended, position, duration: num(el.duration), rate: el.playbackRate,
        title: title(),
      };
    },
    play: () => el.play().catch(() => {}), // autoplay refusals are expected
    pause: () => el.pause(),
    seek: s => { el.currentTime = Math.max(0, Math.min(num(el.duration) || s, s)); },
    setRate: r => { el.playbackRate = r; },
    dispose() { for (const n of names) el.removeEventListener(n, emit); },
  });
}
