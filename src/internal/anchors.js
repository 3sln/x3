// Anchors: purpose-named regions that floating compositions (toast, key hints, nook) place themselves
// against. Internal seam, not public API until a second provider outside our own compositions exists.
//
// A consumer asks by PURPOSE and shape (`resolve('status', {shape: 'column'})`); providers answer with
// GEOMETRY (`provide('status', {id, element, rect, placement, when, priority, offset})`). The highest
// priority eligible provider wins, else a default at the visible viewport's bottom edge. Eligibility is
// computed at resolve time, never cached:
//   - `when()` is not false (a provider that is switched off),
//   - a named `element` is connected and has a box,
//   - a named `element` is not inert under the topmost modal. This holds even when the provider
//     answers with `rect()`: the check is about the element, not about where the rectangle came from.
// A provider with neither `element` nor `when` cannot be judged; it should name its element.
//
// `anchors(ui)` is one registry per package (WeakMap); it emits `change` when providers come or go, when
// `changed()` is called (a provider moved) and when the layer stack changes.
const registries = new WeakMap();

const DEFAULTS = {
  // Material snackbar position: where desktop users look. Reserve and safe area come from the placed
  // element's own padding (`--x3-reserve-bottom`); the visual viewport already excludes the keyboard.
  status: v => ({id: 'viewport', rect: {x: v.x + v.w / 2, y: v.y + v.h}, placement: 'top-center', offset: 12}),
  hints: v => ({id: 'viewport', rect: {x: v.x + v.w - 16, y: v.y + v.h}, placement: 'top-end', offset: 16}),
};

/** Is `el` outside the topmost modal (and so inert while it is open)? */
export function inertUnderModal(ui, el) {
  const top = ui.layers.topModal;
  if (!top) return false;
  const box = top.container || top.el;
  for (let n = el; n; n = n.parentNode || n.host) if (n === box) return false;
  return true;
}

export function anchors(ui) {
  let a = registries.get(ui);
  if (!a) registries.set(ui, a = create(ui));
  return a;
}

function create(ui) {
  const target = new ui.win.EventTarget();
  const providers = new Map(); // purpose -> provider[] by descending priority
  let pending = false;
  const changed = () => {
    if (pending) return;
    pending = true;
    queueMicrotask(() => { pending = false; if (ui.win.Event) target.dispatchEvent(new ui.win.Event('change')); }); // not once its window went (a removed iframe)
  };
  ui.layers.addEventListener('change', changed);

  function resolve(purpose, {shape = 'column'} = {}) {
    for (const p of providers.get(purpose) ?? []) {
      if (p.when && !p.when()) continue;
      const el = typeof p.element === 'function' ? p.element() : p.element;
      if (el && (!el.isConnected || inertUnderModal(ui, el))) continue;
      let rect = p.rect?.();
      if (!rect && el) {
        const r = el.getBoundingClientRect();
        if (!r.width && !r.height) continue;
        rect = {x: r.left, y: r.top, width: r.width, height: r.height};
      }
      if (!rect) continue;
      const pl = p.placement;
      return {id: p.id, rect, placement: typeof pl === 'string' ? pl : pl?.[shape] ?? pl?.column ?? 'top-center', offset: p.offset ?? 8};
    }
    const v = ui.place.visibleRect(ui.win);
    // over a bottom sheet the bottom edge is the sheet's actions: a message goes to the top
    if (purpose === 'status' && (ui.layers.topModal?.container?.dataset?.presentation === 'sheet' || ui.layers.top?.presentation === 'sheet'))
      return {id: 'viewport', rect: {x: v.x + v.w / 2, y: v.y}, placement: 'bottom-center', offset: 12 + (parseFloat(ui.win.getComputedStyle(ui.doc.documentElement).getPropertyValue('--x3-inset-top')) || 0)};
    return (DEFAULTS[purpose] ?? DEFAULTS.status)(v);
  }

  return Object.assign(target, {
    provide(purpose, p) {
      const rec = {priority: 0, ...p};
      const list = providers.get(purpose) ?? [];
      list.push(rec);
      list.sort((x, y) => y.priority - x.priority);
      providers.set(purpose, list);
      changed();
      return () => {
        const i = list.indexOf(rec);
        if (i >= 0) { list.splice(i, 1); changed(); }
      };
    },
    changed,
    resolve,
    /** Place a fixed or top-layer element for a purpose; returns the resolution. */
    place(el, purpose, opts) {
      const r = resolve(purpose, opts);
      ui.place(el, r.rect, {placement: r.placement, offset: r.offset});
      el.dataset.anchoredBy = r.id;
      return r;
    },
    ids: purpose => (providers.get(purpose) ?? []).map(p => p.id),
    dispose() { ui.layers.removeEventListener('change', changed); providers.clear(); registries.delete(ui); },
  });
}
