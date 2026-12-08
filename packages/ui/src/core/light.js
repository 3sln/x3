// Light dismiss, the pointer half (lazy: loaded with the first light-dismiss surface; see layers.js).
// A press is confirmed on the lift: it dismisses only if it began and ended on the same part of the stack (a drag that began inside
// does not), nothing in its path says `data-x3-keep-open`, and only the surfaces that were already open when it began.
export function pointers(doc, near, shown, hideAbove) {
  const ac = new AbortController(), o = {capture: true, signal: ac.signal};
  let down = null;
  const press = e => { const p = e.composedPath(); return {c: near(p, e => p.includes(e.anchor) || p.some(n => n.popoverTargetElement === e)), skip: p.some(n => n.hasAttribute?.('data-x3-keep-open')), open: shown()}; };
  doc.addEventListener('pointerdown', e => { if (e.isPrimary) down = press(e); }, o);
  doc.addEventListener('pointerup', e => {
    const d = down, u = e.isPrimary && d && !d.skip && press(e);
    down = null;
    if (u && !u.skip && u.c === d.c) hideAbove(u.c, d.open);
  }, o);
  return () => ac.abort();
}
