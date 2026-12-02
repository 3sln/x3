// Nook's keyboard layer (P3.3 builds it; this is the seam). Loaded lazily by the frame when there is a
// fine pointer (or no coarse one), and attached with `nook.use(attach)`.
//
// What it gets (see frame.js): `nook.quick()` and `nook.runQuick(i, {source: 'alt-digit', signal})`,
// `nook.open('menu' | 'options' | 'find' | 'palette' | 'keys' | 'guide')`, `nook.interaction()`,
// `nook.root`, `nook.handle` (the anchor for overlays; it is also the `hints` anchor provider), and the
// frame's commands `nook.menu` and `nook.options`, registered without keys: this layer owns the
// default shortcuts (its own `ui.commands` registrations, e.g. `quick.1..9` on Alt+digit), so the
// keymap editor lists and remaps them. Planned: the Alt-hold strip from `ui.keymap` `hold` events
// (D016), shortcuts for every nook surface, the sequences overlay.
export default function attach(nook) {
  return {
    handle(el) { return () => {}; },
    dispose() {},
  };
}
