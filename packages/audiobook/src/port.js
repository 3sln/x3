// The media port: what the player needs from an <audio> (or <video>) element, and nothing else, so the engine runs
// against a fake in tests and against any element in a page. audioPort(el) adapts a real one; it touches only `el`
// and URL.createObjectURL (a Blob plays from an object URL, revoked when the next source loads).
//
//   load(src, at)      src: a URL or a Blob; start `at` seconds in
//   play() -> Promise  pause()
//   time (get/set) · duration · paused · rate (set: survives the next load) · volume (set)
//   on({event: fn}) -> off       timeupdate durationchange play pause ended error waiting playing
//   dispose()
const EVENTS = ['timeupdate', 'durationchange', 'loadedmetadata', 'play', 'pause', 'ended', 'error', 'waiting', 'playing'];

export function audioPort(el) {
  let url = null;
  const drop = () => { if (url) { URL.revokeObjectURL(url); url = null; } };
  return {
    el,
    load(src, at = 0) {
      drop();
      if (typeof src !== 'string') src = url = URL.createObjectURL(src);
      const rate = el.playbackRate;
      el.src = src;
      el.defaultPlaybackRate = el.playbackRate = rate; // a load resets the rate to the default one
      // the start position before metadata is the "default playback start position"; set it again once it is known
      el.currentTime = at;
      if (at) el.addEventListener('loadedmetadata', () => { if (Math.abs(el.currentTime - at) > 0.25) el.currentTime = at; }, {once: true});
    },
    play: () => el.play(),
    pause: () => el.pause(),
    get time() { return el.currentTime || 0; },
    set time(t) { el.currentTime = t; },
    get duration() { return Number.isFinite(el.duration) ? el.duration : 0; },
    get paused() { return el.paused; },
    get rate() { return el.playbackRate; },
    set rate(r) { el.defaultPlaybackRate = el.playbackRate = r; },
    set volume(v) { el.volume = v; },
    get error() { return el.error; },
    on(handlers) {
      const pairs = Object.entries(handlers).filter(([n]) => EVENTS.includes(n));
      for (const [n, f] of pairs) el.addEventListener(n, f);
      return () => { for (const [n, f] of pairs) el.removeEventListener(n, f); };
    },
    dispose() { el.pause(); el.removeAttribute('src'); el.load?.(); drop(); },
  };
}
