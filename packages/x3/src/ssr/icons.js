// Server-side icon helpers for @3sln/x3/ssr: pure strings, no DOM. They read the same registry the
// element does, so a server that imports a set (for example @3sln/x3/icons/material) renders it.
import {
  DEFAULT_METRICS, MISSING, chainOf, resolve, preload, warnOnce, innerSvg, transformOf, getSet, getOverride,
} from '../core/icons-registry.js';

const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

/**
 * Server-side `<svg class="x3-icon">` for a key. Servers cannot read computed styles, so the chain is
 * explicit (`sets`). Glyphs must already be loaded (`await loadIcons(keys, {sets})`); the core glyphs
 * and any glyph a page already used are. An unresolvable key renders the missing glyph and warns once.
 */
export function iconSvg(key, {label, size, sets = []} = {}) {
  const r = resolve(key, chainOf(sets));
  let glyph = null, m = DEFAULT_METRICS;
  if (r.kind === 'ready') ({glyph, metrics: m} = r);
  else warnOnce('ssr:' + key, r.kind === 'unknown' ? `x3-icon: unknown key "${key}".` : `x3-icon: "${key}" is not loaded yet; await ssr.loadIcons() first.`);
  if (!glyph) { glyph = MISSING; m = DEFAULT_METRICS; }
  const style = [size ? `--x3-icon-size:${esc(size)}` : '', transformOf(m) ? `transform:${transformOf(m)}` : '', m.strokeScale !== 1 ? `--x3-icon-stroke-scale:${m.strokeScale}` : ''].filter(Boolean).join(';');
  return `<svg class="x3-icon" viewBox="${esc(m.viewBox)}" data-paint="${m.paint}"${style ? ` style="${style}"` : ''} ${label ? `role="img" aria-label="${esc(label)}"` : 'aria-hidden="true"'}>${innerSvg(glyph)}</svg>`;
}

/** Load every shard (and pin module) the keys need, so `iconSvg` can render them synchronously. */
export const loadIcons = (keys, {sets} = {}) => preload(keys, {sets});

/**
 * `<link rel="modulepreload">` for the shards a page will hydrate. `base` is where the package's
 * `src/icons/` directory is served from. Keys whose shard is already core, or unknown, add nothing.
 */
export function iconPreloads(keys, {sets = [], base = '/node_modules/@3sln/x3/src/icons/'} = {}) {
  const hrefs = new Set();
  const chain = chainOf(sets);
  for (const key of [].concat(keys)) {
    const pin = /^([\w-]+):(.+)$/.exec(key);
    if (pin) {
      const f = getSet(pin[1])?.file;
      if (f?.catalogueFile) hrefs.add(base + f.catalogueFile);
      if (f?.catalogueDir) hrefs.add(`${base}${f.catalogueDir}${pin[2]}.js`);
      continue;
    }
    if (getOverride(key)) continue;
    for (const name of chain) {
      const set = getSet(name);
      if (!set) continue;
      if (key in set.manifest) { const file = set.shards[set.manifest[key]].file; if (file) hrefs.add(base + file); break; }
      if (key in set.glyphs) break; // a core glyph: already in the bundle
    }
  }
  return [...hrefs].map(h => `<link rel="modulepreload" href="${esc(h)}">`).join('');
}

/**
 * `<script type="application/json" data-x3-icons>` with the glyphs the keys resolve to (after `loadIcons`), for script
 * on the page: `install()` reads it, so those icons draw at once, with no shard load. Glyphs the bundle
 * already has (the core set), overrides and keys that are not loaded add nothing.
 */
export function iconData(keys, {sets = []} = {}) {
  const out = {}, chain = chainOf(sets);
  const put = (set, kind, k, g) => { ((out[set] ??= {})[kind] ??= {})[k] = g; };
  for (const key of [].concat(keys)) {
    const r = resolve(key, chain);
    if (r.kind !== 'ready' || !r.set) continue;
    if (r.pinned) put(r.set.name, 'pins', /^[\w-]+:(.+)$/.exec(key)[1], r.glyph);
    else if (key in r.set.manifest) put(r.set.name, 'glyphs', key, r.glyph);
  }
  // `<` escaped: the JSON never closes the script element
  return Object.keys(out).length ? `<script type="application/json" data-x3-icons>${JSON.stringify(out).replace(/</g, '\\u003c')}</script>` : '';
}

