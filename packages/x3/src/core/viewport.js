// Viewport insets: --x3-keyboard-inset and --x3-vv-height on the root element,
// and the writer for --x3-overlay-inset-bottom.
//
// Pinch zoom shrinks visualViewport exactly like an on-screen keyboard does, so
// the keyboard inset is only recomputed while the page scale is 1; while zoomed
// it keeps its last value instead of jumping (a sheet must not jump on zoom).
//
// Wiring in install(): `const stop = trackViewport(document)`, and
// `ui.overlayInset = px => setOverlayInset(document, px)`.

export function trackViewport(doc, {vv = doc.defaultView.visualViewport, win = doc.defaultView} = {}) {
  if (!vv) return () => {};
  const root = doc.documentElement;
  let keyboard = 0;
  const sync = () => {
    if (Math.abs(vv.scale - 1) < 0.01) keyboard = Math.max(0, Math.round(win.innerHeight - vv.height - vv.offsetTop));
    root.style.setProperty('--x3-keyboard-inset', `${keyboard}px`);
    root.style.setProperty('--x3-vv-height', `${Math.round(vv.height)}px`);
  };
  vv.addEventListener('resize', sync);
  vv.addEventListener('scroll', sync);
  sync();
  return () => { vv.removeEventListener('resize', sync); vv.removeEventListener('scroll', sync); };
}

/** Floating bottom chrome (nook's strip) reserves space here; the app's own dock uses --x3-app-inset-bottom. */
export function setOverlayInset(doc, px) {
  const style = doc.documentElement.style;
  if (px == null) style.removeProperty('--x3-overlay-inset-bottom');
  else style.setProperty('--x3-overlay-inset-bottom', `${Math.max(0, Math.round(px))}px`);
}
