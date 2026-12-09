// Light dismiss, the pointer half (lazy: loaded with the first light-dismiss surface; see layers.js).
// A press is confirmed on the lift: it dismisses only if it began and ended on the same part of the stack (a drag that began inside
// does not), nothing in its path says `data-x3-keep-open`, and only the surfaces that were already open when it began. A surface that
// carries `data-x3-keep-open` itself is never closed by a press (what opened above it still is), and does not mark presses inside it.
// A press on a sheet's scrim (its target is the sheet itself) closes on its click: a tap's click is aimed after the lift, and the
// sheet must still be there to take it, or it would land on the page under the scrim.
const K = 'data-x3-keep-open';
export function pointers(doc, near, shown, hideAbove) {
  const ac = new AbortController(), o = {capture: true, signal: ac.signal};
  let down = null, wait = null;
  const press = e => {
    const p = e.composedPath(), L = shown();
    return {p, c: near(p, e => p.includes(e.anchor) || p.some(n => n.popoverTargetElement === e)), skip: p.some(n => n.hasAttribute?.(K) && !L.includes(n)), open: L.filter(n => !n.hasAttribute(K))};
  };
  doc.addEventListener('pointerdown', e => { if (e.isPrimary) { down = press(e); wait = null; } }, o);
  doc.addEventListener('pointerup', e => {
    const d = down, u = e.isPrimary && d && !d.skip && press(e);
    down = null;
    if (u && !u.skip && u.c === d.c) shown().includes(u.p[0]) ? (wait = [u.p[0], u.c, d.open]) : hideAbove(u.c, d.open);
  }, o);
  doc.addEventListener('click', e => { if (wait?.[0] === e.composedPath()[0]) hideAbove(wait[1], wait[2]); wait = null; }, o);
  return () => ac.abort();
}
