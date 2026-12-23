import {install, memoryStore, SHEETS, anim} from '@3sln/x3';

// Demo-local helper (not library API). The deck mounts every demo panel in a shadow root, which
// does not inherit the document's sheets. A panel stands in for a page, so it adopts what install() gives a page
// (core's SHEETS and anim), then the sheets a demo names (sheet functions, such as `status`).
// In a light-DOM mount (tests) the document already has them, so this is a no-op there.
// `container` may also be a shadow root the demo built itself (nested hosts need the sheets too).
export function adopt(container, ...names) {
  const root = typeof ShadowRoot !== 'undefined' && container instanceof ShadowRoot ? container : container.getRootNode();
  const ui = install(root.host?.ownerDocument ?? container.ownerDocument ?? document, {dev: true});
  if (typeof ShadowRoot === 'undefined' || !(root instanceof ShadowRoot)) return ui;
  const want = [...SHEETS, anim, ...names].map(s => s(root));
  root.adoptedStyleSheets = [...want, ...root.adoptedStyleSheets.filter(s => !want.includes(s))];
  return ui;
}

// Demo-local helper (not library API): a `session` preference scope (in memory: gone on reload) next to
// `local`, the default. Several demos share a page, so an existing session store is kept.
export function sessionScope(ui) {
  if (!ui.prefs.stores.session) ui.prefs.configure({stores: local => ({...ui.prefs.stores, local, session: memoryStore()}), scope: 'local'});
  return ui.prefs;
}
