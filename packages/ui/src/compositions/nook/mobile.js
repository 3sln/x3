// Nook's touch layer (P3.2 builds it; this is the seam). Loaded lazily by the frame when the device has
// any coarse pointer, and attached with `nook.use(attach)`.
//
// What it gets (see frame.js): `nook.handle` (the element the user reaches the nook by), `nook.quick()`
// (stable slots), `nook.runQuick(i, {source, signal})`, `nook.open(view)`, `nook.interaction()` (an abort
// signal for a swipe: it fires when the nook goes off, re-docks, suspends or disconnects), `nook.root`
// (the shadow root to render the strip into, so it follows the nook into a scoped modal), `nook.prefs`,
// `nook.say()`. Planned: swipe sideways = strip above the finger, up or diagonal = menu, hold then
// release = options, rest then slide up on a choice or range (D018), all through `ui.gesture.drag` on
// each handle. A gesture that ends in a tap calls `preventDefault()` on the click it consumes, or the
// frame toggles the menu as well.
export default function attach(nook) {
  return {
    /** Wire one handle element (the floating button or a dock cell); returns its cleanup. */
    handle(el) { return () => {}; },
    dispose() {},
  };
}
