// The sources API of the quick pick (and of palette and search, which build on it). DOM-free.
//
//   source = {
//     id, label,                      // label: string | (tr) => string (translated by the shell)
//     order?, limit?,                 // section order (higher first), rows shown before "Show N more"
//     minQuery?: 0, debounce?: 0,     // skip below this many characters; wait before running
//     timeout?: 8000, slowAfter?: 1500,
//     run(text, {signal}) -> rows | Promise<rows> | AsyncIterable<rows | part>,
//   }
//   part = {rows?, replace?, note?, final?}   (a streaming source yields these)
//   row  = {id, title, subtitle?, icon?, chips?, kbd?, value?, state?: 'on'|'off', disabled?, why?,
//           matches?: [[from, to]], section?: {id, label, order?, limit?}}
//
// The contract: every source that runs ends in exactly ONE final, and it is one of
//   rows                                   (possibly none: "No results")
//   {error: 'unavailable', detail}         (run threw or rejected, or the stream broke)
//   {error: 'timeout'}                     (nothing final after `timeout` ms)
// and after `slowAfter` ms with no final it reports {slow: true} once ("still searching…").
// Aborting the signal stops everything and reports nothing more.

/** Case- and accent-insensitive form for matching. */
export const fold = s => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

const toPart = p => (Array.isArray(p) ? {rows: p} : p ?? {});

/**
 * Run `sources` for `text`. `onSection(source, part)` gets `{rows?, replace?, note?}` while a source
 * streams, `{slow: true}` once, and exactly one `{final: true, ...}`. Resolves when every source has
 * finished, so a caller knows when nothing more will arrive.
 */
export function runSources(sources, text, {signal, onSection} = {}) {
  const jobs = [];
  for (const s of sources) {
    if (text.length < (s.minQuery ?? 0)) continue;
    jobs.push(new Promise(resolve => {
      const ac = new AbortController();
      const timers = [];
      let done = false;
      const stop = () => { timers.forEach(clearTimeout); ac.abort(); resolve(); };
      const emit = part => { if (!done && !signal?.aborted) { if (part.final) done = true; onSection(s, part); } };
      const finish = part => { if (done) return; emit({...part, final: true}); stop(); };
      const fail = err => { if (!ac.signal.aborted) finish({rows: [], error: 'unavailable', detail: String(err?.message ?? err)}); };
      signal?.addEventListener('abort', stop, {once: true});
      if (signal?.aborted) return stop();
      timers.push(
        setTimeout(() => emit({slow: true}), s.slowAfter ?? 1500),
        setTimeout(() => finish({rows: [], error: 'timeout'}), s.timeout ?? 8000),
      );
      const start = () => {
        try {
          const out = s.run(text, {signal: ac.signal});
          if (out?.[Symbol.asyncIterator]) {
            (async () => {
              for await (const p of out) {
                if (done) break;
                const part = toPart(p);
                if (part.final) return finish(part);
                emit(part);
              }
              finish({});
            })().catch(fail);
          } else if (typeof out?.then === 'function') out.then(rows => finish(toPart(rows)), fail);
          else finish(toPart(out)); // synchronous: painted in the same turn
        } catch (err) { fail(err); }
      };
      if (s.debounce) timers.push(setTimeout(start, s.debounce)); else start();
    }));
  }
  return Promise.all(jobs).then(() => {});
}
