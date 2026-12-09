// The built-in local store: one localStorage key per preference, `<prefix><id>` holding JSON. DOM-free (the storage
// and the event target are passed in), so it runs under Node.
//
// Store contract (any app store fits): {cell(id) -> Cell, set(id, value) -> void | Promise}. `undefined` means
// "nothing stored" (set(id, undefined) removes it). A store cell without a value yet (hasValue() false) is still
// loading; one that throws failed to load. Changes from elsewhere (another tab, device or app) just fire the cell.

/**
 * A store over `storage` (a Web Storage), dirtied by its own writes and by `storage` events on `events`
 * (the window) for its keys. `prefix` is the key prefix, e.g. `x3ui:v1:app:<app>:preferences:`.
 */
export function localStore({storage, events = null, prefix = ''} = {}) {
  const cells = new Map(); // id -> {fns: Set, raw, v}
  let listening = 0;
  const notify = id => { for (const fn of [...cells.get(id)?.fns ?? []]) { try { fn(); } catch (e) { console.error(e); } } };
  const onStorage = e => {
    if (e.storageArea && storage && e.storageArea !== storage) return;
    if (e.key == null) { for (const id of cells.keys()) notify(id); return; }
    if (e.key.startsWith(prefix)) notify(e.key.slice(prefix.length));
  };
  const listen = d => {
    listening += d;
    if (d > 0 && listening === 1) events?.addEventListener('storage', onStorage);
    if (d < 0 && listening === 0) events?.removeEventListener('storage', onStorage);
  };
  const slot = id => cells.get(id) ?? cells.set(id, {fns: new Set(), raw: null, v: undefined}).get(id);

  return {
    cell(id) {
      const s = slot(id);
      return s.cell ??= {
        onDirty(fn) {
          if (!s.fns.has(fn)) { s.fns.add(fn); listen(1); }
          let on = true;
          return () => { if (on && s.fns.delete(fn)) listen(-1); on = false; };
        },
        // the parsed value is kept per stored text, so an object value is the same object until it changes
        getValue() {
          let raw = null;
          try { raw = storage?.getItem(prefix + id) ?? null; } catch { /* blocked: nothing stored */ }
          if (raw !== s.raw) {
            s.raw = raw;
            try { s.v = raw == null ? undefined : JSON.parse(raw); } catch { s.v = undefined; }
          }
          return s.v;
        },
        hasValue: () => true,
      };
    },
    /** Store `value` (undefined removes it). Throws what the storage throws (quota, blocked). */
    set(id, value) {
      if (value === undefined) storage?.removeItem(prefix + id);
      else storage?.setItem(prefix + id, JSON.stringify(value));
      notify(id);
    },
  };
}

/**
 * A store in memory: values last as long as the store (a page session, say). Same contract as `localStore`;
 * `{where}` is passed through as the store's `where` (what the preferences screen says about where values live).
 */
export function memoryStore({where} = {}) {
  const vals = new Map(), fns = new Map();
  const notify = id => { for (const fn of [...fns.get(id) ?? []]) { try { fn(); } catch (e) { console.error(e); } } };
  const cells = new Map();
  return {
    ...(where !== undefined && {where}),
    cell: id => cells.get(id) ?? cells.set(id, {
      onDirty(fn) { const s = fns.get(id) ?? fns.set(id, new Set()).get(id); s.add(fn); return () => s.delete(fn); },
      getValue: () => vals.get(id),
      hasValue: () => true,
    }).get(id),
    set(id, value) { if (value === undefined) vals.delete(id); else vals.set(id, value); notify(id); },
  };
}
