// createPlayer(options): the engine that drives one media element through a book. It is a lifetime, not a call:
// `timeupdate`, `ended` and `error` arrive long after whatever started playback has returned.
//
// The player is a transport (the contract x3's player controls speak): cells for playing, position, duration, rate,
// title and sleep, in book time, and the verbs play, pause, seek, setRate, skipBy, next, prev, setSleep.
//
// What it does that a bare <audio> does not, each learnt on phones in pockets:
//   - Fetch the next file ahead. Five minutes before a file ends (at most half of it) the next one is resolved and,
//     when it is small enough, read into a Blob: with the screen off the radio dozes, and a fetch started at the
//     boundary can stall without failing, so the book goes quiet with nothing on screen.
//   - Nothing waits at a file boundary. `ended` loads and plays the next file in the same task: a hidden page's timers
//     run once a second, then once a minute, and Android takes the audio focus back during the wait.
//   - Recover instead of failing. A cell handoff, an evicted buffer and a dead range request all raise the same
//     `error`; the player retries where it was (backing off), asking `onRecover` for fresh URLs first. Only when that
//     runs out is it an error, and `retry()` tries again. A refused autoplay (iOS after a resume) is `blocked`: it
//     needs a tap, not a retry.
//   - Only the newest load counts. Loads await storage; a ticket makes a stale one drop its result.
//   - Progress is a pointer written at most every 10 s while playing and at once on pause, at the end and on flush().
import {cell} from './cell.js';
import {timeline} from './timeline.js';

const PRIME_AHEAD = 300; // seconds before a file's end
const PRIME_MAX_BYTES = 64 * 1024 * 1024; // above this the next file streams from its URL instead
const SAVE_EVERY = 10_000;
const BACKOFF = [400, 1200, 3000];
const FADE = 10_000; // the sleep timer fades out over its last ten seconds: stopping dead wakes people up
const PREV_RESTARTS = 3; // seconds into a chapter after which "previous" means its start
export const FINISHED_AT = 0.995;

/** An error the player reports: {code: 'no-source' | 'network' | 'media', message}. */
const failure = (code, cause) => Object.assign(new Error(cause?.message || code), {code, cause});

/**
 * @param {object} o
 * @param {object} o.media                  a media port (audioPort(el), or a fake)
 * @param {(index, book) => Promise<Blob|string|null>} [o.resolve]   a local copy of a file (it wins over the network)
 * @param {(book) => Promise<object|void>} [o.onRecover]  before a retry: return the book with fresh URLs, or update it in place
 * @param {(pointer) => void} [o.onProgress]   {id, position, progress, finished, at}
 * @param {(book) => void} [o.onEnded]
 * @param {typeof fetch} [o.fetch]          for fetching ahead (default: the global fetch, if any)
 * @param {object} [o.timers]               {setTimeout, clearTimeout, setInterval, clearInterval} (default: global)
 * @param {() => number} [o.clock]          ms (default Date.now)
 */
export function createPlayer({media, resolve, onRecover, onProgress, onEnded, fetch = globalThis.fetch?.bind(globalThis), timers = globalThis, clock = Date.now} = {}) {
  const c = {
    playing: cell(false), position: cell(0), duration: cell(0), rate: cell(1), title: cell(''), sleep: cell('off'), sleepLeft: cell(null),
    chapter: cell(null), chapters: cell([]), status: cell('idle'), error: cell(null), buffering: cell(false),
  };
  let tl = null, book = null, file = -1, seq = 0, primed = null, priming = false, recovering = false, lastSave = 0, sleepTimer = null, endsAt = 0;

  const wait = ms => new Promise(r => timers.setTimeout(r, ms));
  const here = () => (file < 0 ? 0 : media.time);
  const bookTime = () => (tl && file >= 0 ? tl.at(file, here()) : c.position.getValue());

  const commit = (f, time) => {
    const ch = tl.chapterAt(f, time), was = c.chapter.getValue();
    c.position.setValue(tl.at(f, time));
    if (was?.index !== ch?.index) {
      c.chapter.setValue(tl.describe(ch));
      // the sleep timer's "end of chapter": the chapter that was playing has ended
      if (was && c.sleep.getValue() === 'chapter' && c.playing.getValue() && ch && ch.index === was.index + 1) { media.pause(); setSleep('off'); }
    }
  };
  const remeasure = () => {
    c.duration.setValue(tl.duration());
    c.chapters.setValue(tl.chapters.map(tl.describe));
    c.chapter.setValue(tl.describe(tl.chapters[c.chapter.getValue()?.index ?? 0]));
  };

  const pointer = () => {
    const position = bookTime(), d = tl.duration(), progress = d ? Math.min(1, position / d) : 0;
    return {id: book.id, position, progress, finished: progress >= FINISHED_AT, at: clock()};
  };
  const save = (force, p) => {
    const now = clock();
    if (!book || (!force && now - lastSave < SAVE_EVERY)) return;
    lastSave = now;
    try { onProgress?.(p ?? pointer()); } catch (e) { console.error(e); }
  };

  const fail = err => { c.playing.setValue(false); c.buffering.setValue(false); c.error.setValue(err); c.status.setValue('error'); };

  // A file's bytes: what was fetched ahead, else a local copy, else its URL.
  const source = async f => {
    if (primed?.file === f) { const p = primed; primed = null; return p.blob ?? p.url; }
    const local = resolve ? await Promise.resolve(resolve(f, book)).catch(() => null) : null;
    if (local) return local;
    if (tl.files[f].url) return tl.files[f].url;
    throw failure('no-source');
  };

  // Load file `f` at `time` and, if asked, play. The ticket decides whether this load is still wanted.
  const open = async (f, time, play, mine = ++seq) => {
    c.buffering.setValue(true);
    let src;
    try { src = await source(f); } catch (e) { if (mine === seq) fail(e.code ? e : failure('no-source', e)); return; }
    if (mine !== seq) return;
    file = f;
    media.load(src, time);
    commit(f, time);
    c.status.setValue('ready');
    c.error.setValue(null);
    if (play) await start(mine);
    else c.buffering.setValue(false);
  };
  const start = async mine => {
    try { await media.play(); } catch (err) { await refused(err, mine); }
  };
  const refused = async (err, mine) => {
    if (mine !== seq || err?.name === 'AbortError') return; // a play() cut short by the next load is not a failure
    if (err?.name === 'NotAllowedError') { c.playing.setValue(false); c.buffering.setValue(false); c.status.setValue('blocked'); return; }
    if (!(await recover(mine)) && mine === seq) fail(failure('media', err));
  };

  // Retry where we were while the connection comes back. False once we give up.
  const recover = async mine => {
    recovering = true;
    try { return await retrying(mine); } finally { recovering = false; }
  };
  const retrying = async mine => {
    const f = file, time = here();
    for (const ms of BACKOFF) {
      await wait(ms);
      if (mine !== seq) return true; // the listener did something since: theirs wins
      if (onRecover) {
        const fresh = await Promise.resolve(onRecover(book)).catch(() => null);
        if (fresh?.files) fresh.files.forEach((x, i) => { if (book.files[i] && x?.url) book.files[i].url = x.url; });
      }
      if (mine !== seq) return true;
      try {
        primed = null;
        const src = await source(f);
        if (mine !== seq) return true;
        media.load(src, time);
        await media.play();
        return true;
      } catch (err) {
        if (err?.name === 'NotAllowedError') { c.status.setValue('blocked'); c.playing.setValue(false); return true; }
      }
    }
    return false;
  };

  // Have the next file in hand before the boundary. Best effort throughout: the URL is always a safe fallback.
  const prime = async () => {
    const next = file + 1;
    if (priming || next >= tl.files.length || primed?.file === next) return;
    priming = true;
    try {
      const f = tl.files[next];
      const local = resolve ? await Promise.resolve(resolve(next, book)).catch(() => null) : null;
      if (local && typeof local !== 'string') { primed = {file: next, blob: local}; return; }
      const url = local || f.url;
      if (!url) return;
      primed = {file: next, url};
      if (!fetch || (f.size || 0) > PRIME_MAX_BYTES) return;
      const res = await fetch(url, {credentials: 'same-origin'}).catch(() => null);
      if (!res?.ok || Number(res.headers.get('content-length')) > PRIME_MAX_BYTES) return;
      const blob = await res.blob().catch(() => null);
      // adopt it only if this is still where we are heading (a skip moves `primed` on)
      if (blob && blob.size <= PRIME_MAX_BYTES && primed?.file === next) primed = {file: next, blob};
    } finally {
      priming = false;
    }
  };

  const off = media.on({
    timeupdate() {
      if (!tl || file < 0) return;
      const t = media.time, len = tl.files[file].duration || media.duration;
      commit(file, t);
      save(false);
      if (len && len - t <= Math.min(PRIME_AHEAD, len / 2)) prime();
    },
    durationchange() {
      // the element is the only one that knows an un-measured file's length; write it back
      if (!tl || file < 0 || !(media.duration > 0) || tl.files[file].duration) return;
      tl.files[file].duration = media.duration;
      remeasure();
    },
    play() { c.playing.setValue(true); c.status.setValue('ready'); },
    playing() { c.buffering.setValue(false); },
    waiting() { c.buffering.setValue(true); },
    pause() { c.playing.setValue(false); save(true); },
    ended() {
      if (!tl || file < 0) return;
      const next = file + 1;
      if (next >= tl.files.length) {
        c.playing.setValue(false);
        c.position.setValue(tl.duration());
        save(true, {...pointer(), position: tl.duration(), progress: 1, finished: true});
        try { onEnded?.(book); } catch (e) { console.error(e); }
        return;
      }
      // end of chapter: the next file waits, loaded, for a tap
      const stop = c.sleep.getValue() === 'chapter';
      if (stop) setSleep('off');
      const p = primed?.file === next ? primed : null, mine = ++seq;
      // in hand (or no local copy to ask for): load and play in this same task
      if (p || !resolve) {
        primed = null;
        const src = p?.blob ?? p?.url ?? tl.files[next].url;
        if (src) {
          file = next;
          media.load(src, 0);
          commit(next, 0);
          if (!stop) start(mine);
          return;
        }
      }
      open(next, 0, !stop, mine);
    },
    error() {
      // during a recovery its own reloads fail into its loop, not into a new one
      if (!tl || file < 0 || recovering || c.status.getValue() === 'error') return;
      const mine = ++seq, was = c.playing.getValue();
      recover(mine).then(ok => {
        if (!ok && mine === seq) fail(failure('network', media.error));
        else if (ok && !was) media.pause();
      });
    },
  });

  // Book seconds; a seek inside the loaded file is a seek, across files a load that keeps the playing state.
  const seek = t => {
    if (!tl) return;
    const to = tl.locate(t), play = c.playing.getValue();
    if (to.file === file && c.status.getValue() === 'ready') { seq++; media.time = to.time; commit(file, to.time); save(false); return; }
    primed = primed?.file === to.file ? primed : null;
    return open(to.file, to.time, play);
  };

  function setSleep(v) {
    timers.clearInterval(sleepTimer);
    sleepTimer = null;
    media.volume = 1;
    const m = Number(v);
    if (v === 'chapter') { c.sleep.setValue('chapter'); c.sleepLeft.setValue(null); return; }
    if (!(m > 0)) { c.sleep.setValue('off'); c.sleepLeft.setValue(null); return; }
    endsAt = clock() + m * 60_000;
    c.sleep.setValue(String(m));
    c.sleepLeft.setValue(m * 60);
    sleepTimer = timers.setInterval(() => {
      const left = endsAt - clock();
      if (left > 0 && left < FADE) media.volume = Math.max(0.05, left / FADE);
      if (left <= 0) { media.pause(); setSleep('off'); return; }
      c.sleepLeft.setValue(Math.ceil(left / 1000));
    }, 1000);
  }

  const toChapter = i => { const ch = tl?.chapters[i]; if (ch) return seek(tl.at(ch.file, ch.start)); };

  return {
    ...c,
    /** Load `b` and park (or play) at `position` book seconds. Settles once the first file is loaded. */
    async load(b, {position = 0, autoplay = false} = {}) {
      if (book) { save(true); media.pause(); }
      book = b;
      tl = timeline(b);
      file = -1;
      primed = null;
      lastSave = clock();
      c.title.setValue(b.title ?? '');
      c.chapter.setValue(null);
      c.status.setValue('loading');
      c.error.setValue(null);
      remeasure();
      const to = tl.locate(position);
      c.position.setValue(tl.at(to.file, to.time));
      await open(to.file, to.time, autoplay);
    },
    get book() { return book; },
    play() {
      if (!tl) return;
      const s = c.status.getValue();
      if (s === 'error' || file < 0) { const to = tl.locate(c.position.getValue()); return open(to.file, to.time, true); }
      return start(seq);
    },
    pause: () => media.pause(),
    seek,
    skipBy: d => seek(Math.max(0, Math.min(bookTime() + d, c.duration.getValue() || Infinity))),
    setRate(r) { media.rate = r; c.rate.setValue(r); },
    /** Play from the start of chapter `i` (keeps the playing state). */
    toChapter,
    next() { const i = c.chapter.getValue()?.index; if (i != null) return toChapter(i + 1); },
    prev() {
      const ch = c.chapter.getValue();
      if (!ch) return;
      return bookTime() - ch.at > PREV_RESTARTS || ch.index === 0 ? seek(ch.at) : toChapter(ch.index - 1);
    },
    setSleep,
    /** After an error: load where it stopped and play. */
    retry() { const to = tl && tl.locate(c.position.getValue()); if (to) return open(to.file, to.time, true); },
    /** Write the progress pointer now (pagehide, closing the player). */
    flush: () => save(true),
    dispose() { seq++; setSleep('off'); off(); media.pause(); },
  };
}
