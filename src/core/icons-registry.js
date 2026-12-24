// Icon sets, overrides, resolution and loading (D014, D038). DOM-free: the element and the
// per-document service live in icons.js, and @3sln/x3/ssr reuses this module on a server.
//
// A set = metrics + a manifest (semantic key -> lazy shard) + a vendor catalogue (pins). Registering
// a set stores manifests only; a shard loads when a key first resolves to it, once per module copy.
// Resolution of a semantic key: define() override -> each set in the chain, in order -> Lucide (always
// last) -> unknown. A set that HAS the key but has not loaded wins over a later ready set, so the
// icon stays pending rather than flashing a fallback.
import lucide from '../icons/lucide/core.js';

export const DEFAULT_SET = 'lucide';
/** The shared layer vocabulary every set maps into; unannotated parts paint as base. */
export const LAYERS = ['base', 'accent', 'solid'];
export const DEFAULT_METRICS = Object.freeze({viewBox: '0 0 24 24', paint: 'stroke', strokeScale: 1, scale: 1, shift: 0, layers: LAYERS});
/** The distinct "missing" glyph: a dashed box with a slash. */
export const MISSING = Object.freeze({nodes: [['rect', {x: '4', y: '4', width: '16', height: '16', rx: '3', 'stroke-dasharray': '3 2.5'}], ['path', {d: 'M8.5 15.5l7-7'}]]});

const PIN = /^([\w-]+):(.+)$/;
const SETS = new Map();
const SEEDS = new Map(); // set name -> {glyphs, pins} a server sent (ssr.iconData): applied to the set, now or when it registers
const OVERRIDES = new Map();
const listeners = new Set();
const warned = new Set();

/** console.warn once per key. */
export function warnOnce(key, message) {
  if (warned.has(key)) return;
  warned.add(key);
  console.warn(message);
}
/** Subscribe to registry changes ({set?, key?}); returns the disposer. */
export const onChange = fn => { listeners.add(fn); return () => listeners.delete(fn); };
const emit = detail => { for (const fn of [...listeners]) fn(detail); };

/** Normalise a glyph: {nodes, layers?}, a nodes array, raw markup, or a bare path `d`. */
export function glyphOf(v) {
  v = v?.default ?? v; // a dynamic import() namespace is accepted as is
  if (!v) return null;
  if (v.nodes) return v;
  if (Array.isArray(v)) return {nodes: v};
  if (typeof v === 'string') return v.trim().startsWith('<') ? {nodes: v} : {nodes: [['path', {d: v}]]};
  return null;
}
const unwrap = data => data?.default ?? data;

/**
 * registerSet(name, {metrics, glyphs, shards, catalogue, catalogueDir, ...}). Replaces a set of the same name.
 *   glyphs:    always-present semantic glyphs
 *   shards:    {id: {keys, load, file?}}: the semantic index; load() resolves to {key: glyph} (or a module of it)
 *   catalogue: the vendor index for pins `<set>:<name>`: {name: load} or a function returning (a promise of) that map
 */
export function registerSet(name, def = {}) {
  const set = {
    name, metrics: {...DEFAULT_METRICS, ...def.metrics}, manifest: {}, shards: {}, glyphs: {},
    cat: {index: null, loadIndex: null, indexStatus: 'idle', indexPromise: null, mods: new Map(), glyphs: {}},
    file: def, // hints for modulepreload: catalogueFile, catalogueDir
  };
  if (typeof def.catalogue === 'function') set.cat.loadIndex = def.catalogue;
  else if (def.catalogue) { set.cat.index = def.catalogue; set.cat.indexStatus = 'loaded'; }
  for (const [k, v] of Object.entries(def.glyphs ?? {})) set.glyphs[k] = glyphOf(v);
  for (const [id, sh] of Object.entries(def.shards ?? {})) addShard(set, id, sh);
  SETS.set(name, set);
  plant(set);
  emit({set: name});
  return set;
}

function addShard(set, id, {keys, names, load, file}) {
  const list = [...(keys ?? names ?? [])];
  set.shards[id] = {keys: list, load, file, status: 'idle', promise: null};
  for (const k of list) if (!(k in set.glyphs)) set.manifest[k] = id;
}

function plant(set) {
  const s = SEEDS.get(set.name);
  if (!s) return;
  for (const [k, g] of Object.entries(s.glyphs ?? {})) set.glyphs[k] ??= glyphOf(g);
  for (const [k, g] of Object.entries(s.pins ?? {})) set.cat.glyphs[k] ??= glyphOf(g);
}

/**
 * Glyphs a server already loaded, `{[set]: {glyphs: {key: glyph}, pins: {name: glyph}}}` (what `ssr.iconData` writes):
 * those keys resolve at once, with no shard load.
 */
export function seed(data) {
  for (const [name, s] of Object.entries(data ?? {})) {
    const had = SEEDS.get(name) ?? {};
    SEEDS.set(name, {glyphs: {...had.glyphs, ...s.glyphs}, pins: {...had.pins, ...s.pins}});
    if (SETS.has(name)) plant(SETS.get(name));
  }
  emit({});
}

/** Replace a set's pin catalogue with a lazy index (`load` resolves to {name: load}); glyphs already loaded stay. */
export function setCatalogue(name, load) {
  const set = SETS.get(name);
  if (!set) throw new Error(`no icon set "${name}"`);
  Object.assign(set.cat, {index: null, loadIndex: load, indexStatus: 'idle', indexPromise: null});
  emit({set: name});
}

/** Add a shard to a set (icon packs, tests). */
export function registerShard(id, def, setName = DEFAULT_SET) {
  const set = SETS.get(setName);
  if (!set) throw new Error(`no icon set "${setName}"`);
  addShard(set, id, def);
  emit({set: setName});
}

/** Register a glyph above every set. `def` is nodes, markup, a path `d` or {nodes, layers}. */
export function define(name, def, layers, metrics) {
  const glyph = glyphOf(def);
  if (!glyph) throw new Error(`icons.define("${name}"): expected nodes, markup or a path`);
  OVERRIDES.set(name, {glyph: layers ? {...glyph, layers} : glyph, metrics: {...DEFAULT_METRICS, ...metrics}});
  emit({key: name});
}

export const getSet = name => SETS.get(name);
export const setNames = () => [...SETS.keys()];
export const overrideKeys = () => [...OVERRIDES.keys()];
export const getOverride = key => OVERRIDES.get(key);

/** "a, 'b'" -> ['a', 'b', 'lucide'] (the default set is always last). */
export function chainOf(value) {
  const names = (Array.isArray(value) ? value : String(value ?? '').split(','))
    .map(x => String(x).trim().replace(/^['"]|['"]$/g, '')).filter(Boolean);
  return [...new Set([...names.filter(n => n !== DEFAULT_SET), DEFAULT_SET])];
}

/** One load per shard (and per catalogue module), shared by every document; failures reset for a retry. */
export function loadShard(set, id) {
  const sh = set.shards[id];
  if (!sh) return Promise.reject(new Error(`no shard "${id}" in icon set "${set.name}"`));
  if (sh.status === 'loaded' || sh.status === 'loading') return sh.promise;
  sh.status = 'loading';
  sh.promise = Promise.resolve().then(sh.load).then(data => {
    for (const [k, v] of Object.entries(unwrap(data))) if (!(k in set.glyphs)) set.glyphs[k] = glyphOf(v);
    sh.status = 'loaded';
  }, err => { sh.status = 'error'; sh.promise = null; throw err; });
  return sh.promise;
}

function loadIndex(set) {
  const c = set.cat;
  if (c.index) return Promise.resolve();
  if (c.indexStatus === 'loading') return c.indexPromise;
  if (!c.loadIndex) return Promise.reject(new Error(`icon set "${set.name}" has no catalogue`));
  c.indexStatus = 'loading';
  c.indexPromise = Promise.resolve().then(c.loadIndex).then(m => { c.index = unwrap(m); c.indexStatus = 'loaded'; },
    err => { c.indexStatus = 'error'; c.indexPromise = null; throw err; });
  return c.indexPromise;
}

/** Load one vendor glyph for a pin (index first, then its own module). Rejects with reason 'unknown' if absent. */
export function loadPin(set, vendor) {
  const c = set.cat;
  return loadIndex(set).then(() => {
    const load = c.index[vendor];
    if (!load) { const e = new Error(`no icon "${vendor}" in set "${set.name}"`); e.reason = 'unknown'; throw e; }
    let m = c.mods.get(vendor);
    if (m?.promise && m.status !== 'error') return m.promise;
    m = {status: 'loading', promise: null};
    c.mods.set(vendor, m);
    m.promise = Promise.resolve().then(load).then(g => { c.glyphs[vendor] = glyphOf(g); m.status = 'loaded'; },
      err => { m.status = 'error'; m.promise = null; throw err; });
    return m.promise;
  });
}

/**
 * Resolve a key through a chain (names). Synchronous.
 * -> {kind: 'ready', glyph, metrics, set} | {kind: 'pending' | 'error', set, id, run, metrics}
 *  | {kind: 'unknown', reason, pinned?}. `dev` warns once about a name in the chain that is not a registered set.
 * Pins `<set>:<vendor-name>` read one set's catalogue only: they bypass the chain, overrides and theming.
 */
export function resolve(key, chain = [DEFAULT_SET], dev = false) {
  const pin = PIN.exec(key || '');
  if (pin) {
    const set = SETS.get(pin[1]), vendor = pin[2];
    if (!set) return {kind: 'unknown', reason: 'unknown-set', pinned: true};
    const c = set.cat;
    if (vendor in c.glyphs) return {kind: 'ready', set, glyph: c.glyphs[vendor], metrics: set.metrics, pinned: true};
    const id = `${set.name}:${vendor}`, run = () => loadPin(set, vendor);
    if (!c.index) return c.loadIndex ? {kind: c.indexStatus === 'error' ? 'error' : 'pending', set, id, run, metrics: set.metrics, pinned: true}
      : {kind: 'unknown', reason: 'unknown', pinned: true};
    if (!(vendor in c.index)) return {kind: 'unknown', reason: 'unknown', pinned: true};
    return {kind: c.mods.get(vendor)?.status === 'error' ? 'error' : 'pending', set, id, run, metrics: set.metrics, pinned: true};
  }
  const over = OVERRIDES.get(key);
  if (over) return {kind: 'ready', set: null, glyph: over.glyph, metrics: over.metrics};
  for (const name of chain) {
    const set = SETS.get(name);
    if (!set) { if (dev) warnOnce('set:' + name, `x3-icon: unknown icon set "${name}" in --x3-icons (skipped).`); continue; }
    if (key in set.glyphs) return {kind: 'ready', set, glyph: set.glyphs[key], metrics: set.metrics};
    const id = set.manifest[key];
    if (id) return {kind: set.shards[id].status === 'error' ? 'error' : 'pending', set, id: `${set.name}/${id}`, run: () => loadShard(set, id), metrics: set.metrics};
  }
  return {kind: 'unknown', reason: 'unknown'};
}

/** 'ready' | 'pending' | 'error' | 'unknown' for a key through a chain (names; default Lucide only). */
export const status = (key, chain) => resolve(key, chainOf(chain)).kind;

/** Every known semantic key (any registered set, or an override). */
export function names() {
  const n = new Set(OVERRIDES.keys());
  for (const s of SETS.values()) { for (const k in s.glyphs) n.add(k); for (const k in s.manifest) n.add(k); }
  return [...n];
}

/**
 * preload(keys | shardId, {sets}) -> Promise<{loaded, failed}>, never rejects. A bare string that names
 * a shard of any chain set loads that shard (all sets that have it); otherwise it is a key.
 */
export function preload(what, {sets} = {}) {
  const chain = chainOf(sets);
  const real = chain.map(n => SETS.get(n)).filter(Boolean);
  let jobs = [];
  const byShard = typeof what === 'string' ? real.filter(s => s.shards[what]) : [];
  if (byShard.length) jobs = byShard.map(s => ({id: `${s.name}/${what}`, run: () => loadShard(s, what)}));
  else for (const key of [].concat(what)) { const r = resolve(key, chain); if (r.run && r.kind !== 'ready') jobs.push(r); }
  jobs = [...new Map(jobs.map(j => [j.id, j])).values()];
  const label = id => id.replace(/^lucide\//, '');
  return Promise.allSettled(jobs.map(j => j.run())).then(rs => ({
    loaded: jobs.filter((_, i) => rs[i].status === 'fulfilled').map(j => label(j.id)),
    failed: jobs.filter((_, i) => rs[i].status === 'rejected').map(j => label(j.id)),
  }));
}

/** A snapshot of the registered sets, for inspection and tests. */
export function describeSets() {
  return Object.fromEntries([...SETS.values()].map(s => [s.name, {
    metrics: s.metrics,
    shards: Object.fromEntries(Object.entries(s.shards).map(([id, v]) => [id, {status: v.status, size: v.keys.length}])),
    catalogue: s.cat.index ? Object.keys(s.cat.index).length : null, // null until the index is loaded
  }]));
}

// ---- Markup (the server reuses these) ----

const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

/** The inner markup of a glyph: shapes with their layer classes (`accent`, `solid`; base is the default). */
export function innerSvg(glyph) {
  if (!glyph) return '';
  if (typeof glyph.nodes === 'string') return glyph.nodes;
  return glyph.nodes.map(([tag, attrs], i) => {
    const cls = (glyph.layers?.[i] || '').split(/\s+/).filter(x => x && x !== 'base').join(' ');
    return `<${tag}${Object.entries(attrs).map(([k, v]) => ` ${k}="${esc(v)}"`).join('')}${cls ? ` class="${cls}"` : ''}/>`;
  }).join('');
}

/** The optical-adjustment transform of a set's metrics, or ''. */
export const transformOf = m => (m.scale !== 1 || m.shift ? `translateY(${m.shift}em) scale(${m.scale})` : '');

registerSet(DEFAULT_SET, lucide);
