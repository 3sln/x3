// Test doubles: a media port, timers with a clock you move, Cache Storage in memory, and a fetch over a table.

/** A media port that records loads and lets a test fire the element's events. */
export function fakeMedia() {
  const handlers = {};
  const m = {
    loads: [], plays: 0, time: 0, duration: 0, paused: true, rate: 1, volume: 1, error: null,
    refuse: null, // set to an Error to make play() reject with it
    load(src, at = 0) { m.loads.push({src, at}); m.src = src; m.time = at; m.paused = true; m.duration = 0; },
    play() {
      m.plays++;
      if (m.refuse) return Promise.reject(m.refuse);
      if (m.paused) { m.paused = false; m.emit('play'); m.emit('playing'); }
      return Promise.resolve();
    },
    pause() { if (!m.paused) { m.paused = true; m.emit('pause'); } },
    on(h) { Object.assign(handlers, h); return () => { for (const k of Object.keys(h)) delete handlers[k]; }; },
    emit(name) { handlers[name]?.(); },
    /** Play on to `t` seconds into the loaded file (one timeupdate). */
    to(t) { m.time = t; m.emit('timeupdate'); },
    /** The loaded file ends. */
    end() { m.time = m.duration; m.paused = true; m.emit('pause'); m.emit('ended'); },
  };
  return m;
}

/** setTimeout/setInterval over a clock the test moves with `advance(ms)`. */
export function fakeTimers(start = 1_000_000) {
  let now = start, id = 0;
  const due = new Map(); // id -> {at, fn, every}
  const t = {
    clock: () => now,
    setTimeout: (fn, ms = 0) => (due.set(++id, {at: now + ms, fn}), id),
    clearTimeout: i => void due.delete(i),
    setInterval: (fn, ms) => (due.set(++id, {at: now + ms, fn, every: ms}), id),
    clearInterval: i => void due.delete(i),
    pending: () => due.size,
    async advance(ms) {
      const end = now + ms;
      for (;;) {
        await flush();
        const [i, next] = [...due].sort((a, b) => a[1].at - b[1].at)[0] ?? [];
        if (!next || next.at > end) break;
        now = next.at;
        if (next.every) next.at += next.every; else due.delete(i);
        next.fn();
      }
      now = end;
      await flush();
    },
  };
  return t;
}

/** Let pending promise callbacks run. */
export const flush = async (n = 20) => { for (let i = 0; i < n; i++) await new Promise(r => setImmediate(r)); };

/** CacheStorage in memory: Responses are read to bytes on put, like a real cache. */
export function fakeCaches() {
  const stores = new Map();
  const open = async name => {
    if (!stores.has(name)) {
      const m = new Map();
      stores.set(name, {
        m,
        async put(key, res) { const bytes = new Uint8Array(await res.arrayBuffer()); m.set(String(key), {bytes, headers: new Headers(res.headers)}); },
        async match(key) { const e = m.get(String(key)); return e ? new Response(e.bytes.slice(), {headers: e.headers}) : undefined; },
        async delete(key) { return m.delete(String(key)); },
      });
    }
    return stores.get(name);
  };
  return {open, stores};
}

/** fetch over `table` (url -> bytes | status number | function(init) -> Response); records calls. */
export function fakeFetch(table) {
  const calls = [];
  const f = async (url, init = {}) => {
    calls.push({url, init});
    const v = table[url];
    if (typeof v === 'function') return v(init);
    if (typeof v === 'number') return new Response('no', {status: v});
    if (v == null) throw new TypeError('network error');
    return new Response(v, {headers: {'content-type': 'audio/mpeg', 'content-length': String(v.byteLength)}});
  };
  f.calls = calls;
  return f;
}

export const bytes = (n, fill = 1) => new Uint8Array(n).fill(fill);
