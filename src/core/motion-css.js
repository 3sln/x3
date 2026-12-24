// Pure, DOM-free half of motion (D006): reduced frames and the @keyframes
// compiler. Runs in Node, Bun, a Worker or a page, so SSR can emit the anim sheet.

const MOVEMENT = new Set(['translate', 'scale', 'rotate', 'transform']);
const LEAVING = /down|out|exit|leave|close|hide/;

const kebab = k => k.replace(/[A-Z]/g, c => '-' + c.toLowerCase());

/** Frames with movement removed and opacity kept; all-movement effects degrade to a fade. */
export function reduceFrames(name, frames) {
  const kept = frames.map(f => Object.fromEntries(Object.entries(f).filter(([k]) => !MOVEMENT.has(k))));
  if (kept.some(f => 'opacity' in f)) return kept;
  const leaving = LEAVING.test(name);
  return [{opacity: leaving ? 1 : 0}, {opacity: leaving ? 0 : 1}];
}

/** One `@keyframes x3-<name>` rule from WAAPI-style keyframes (an array of frame objects). */
export function keyframesRule(name, frames) {
  const body = frames.map((f, i) => {
    const at = f.offset ?? (frames.length === 1 ? 1 : i / (frames.length - 1));
    const decls = Object.entries(f)
      .filter(([k]) => k !== 'offset' && k !== 'composite')
      .map(([k, v]) => `${k === 'easing' ? 'animation-timing-function' : kebab(k)}:${v}`)
      .join(';');
    return `${+(at * 100).toFixed(3)}%{${decls}}`;
  });
  return `@keyframes x3-${name}{${body.join('')}}`;
}

/**
 * The whole anim sheet text: every motion as `@keyframes x3-<name>`, then a
 * `prefers-reduced-motion` block redefining each with its reduced frames.
 * `entries` is `[[name, {frames, reduced}], ...]`; `prelude` is prepended
 * (install passes the `@layer x3.norm, x3.tokens, x3.base;` statement).
 */
export function compileAnim(entries, {prelude = ''} = {}) {
  const normal = entries.map(([n, m]) => keyframesRule(n, m.frames)).join('\n');
  const reduced = entries.map(([n, m]) => keyframesRule(n, m.reduced)).join('\n');
  return `${prelude}${normal}\n@media (prefers-reduced-motion:reduce){${reduced}}`;
}
