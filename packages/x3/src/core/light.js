// Light dismiss, the pointer half (lazy: loaded with the first light-dismiss surface; see layers.js).
// A press is confirmed on the lift: it dismisses only if it began and ended on the same part of the stack (a drag that began inside
// does not), nothing in its path says `data-x3-keep-open`, and only the surfaces that were already open when it began. A surface that
// carries `data-x3-keep-open` itself is never closed by a press (what opened above it still is), and does not mark presses inside it.
// A press on a sheet's scrim (its target is the sheet itself) closes on its click: a tap's click is aimed after the lift, and the
// sheet must still be there to take it, or it would land on the page under the scrim. A press that closes a menu (`x3-menu`, or a
// surface marked `data-x3-menu`) does nothing else: its click is swallowed, as native menus do.
const K = 'data-x3-keep-open', MENU = 'x3-menu,[data-x3-menu]';
export function pointers(doc, near, shown, hideAbove) {
  const ac = new AbortController(), o = {capture: true, signal: ac.signal};
  let down = null, wait = null, eat = null;
  const press = e => {
    const p = e.composedPath(), L = shown();
    return {p, c: near(p, e => p.includes(e.anchor) || p.some(n => n.popoverTargetElement === e)), skip: p.some(n => n.hasAttribute?.(K) && !L.includes(n)), open: L.filter(n => !n.hasAttribute(K))};
  };
  doc.addEventListener('pointerdown', e => { if (e.isPrimary) { down = press(e); wait = eat = null; } }, o);
  doc.addEventListener('pointerup', e => {
    const d = down, u = e.isPrimary && d && !d.skip && press(e);
    down = null;
    if (!u || u.skip || u.c !== d.c) return;
    if (shown().includes(u.p[0])) return void (wait = [u.p[0], u.c, d.open]);
    // a press on the page that closes a menu is only that: its click does not also follow the link or press the button under it
    eat = !u.c && d.open.some(m => m.matches(MENU)) && e.timeStamp;
    hideAbove(u.c, d.open);
  }, o);
  doc.addEventListener('click', e => {
    if (eat && e.timeStamp - eat < 500) { e.preventDefault(); e.stopImmediatePropagation(); }
    else if (wait?.[0] === e.composedPath()[0]) hideAbove(wait[1], wait[2]);
    wait = null; eat = null;
  }, o);
  return () => ac.abort();
}

/**
 * Shift+F10 and the context-menu key open the focused element's context menu wherever one is wired (`contextmenu`), as
 * they do natively on some platforms: an untrusted `contextmenu` at its box, after everything else had the key. Returns the off function.
 */
export function menuKey(win) {
  const ac = new win.AbortController();
  win.addEventListener('keydown', e => {
    let t = win.document.activeElement;
    while (t?.shadowRoot?.activeElement) t = t.shadowRoot.activeElement;
    if (e.defaultPrevented || !t || (e.key !== 'ContextMenu' && !(e.shiftKey && e.key === 'F10'))) return;
    const r = t.getBoundingClientRect();
    if (!t.dispatchEvent(new win.MouseEvent('contextmenu', {bubbles: true, cancelable: true, composed: true, clientX: r.left + 16, clientY: r.bottom}))) e.preventDefault();
  }, {signal: ac.signal});
  return () => ac.abort();
}
