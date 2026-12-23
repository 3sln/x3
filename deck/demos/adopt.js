import {install, memoryStore} from '@3sln/x3';

// Demo-local helper (not library API). The deck mounts every demo panel in a shadow root, which
// does not inherit the document's x3 sheets, so each demo adopts what it uses explicitly:
// norm + base (+ anim for x3 animations) and any component sheets it names (`ui.css.<name>`, or a sheet itself).
// In a light-DOM mount (tests) the document already has them, so this is a no-op there.
// `container` may also be a shadow root the demo built itself (nested hosts need the sheets too).
export function adopt(container, ...names) {
  const root = typeof ShadowRoot !== 'undefined' && container instanceof ShadowRoot ? container : container.getRootNode();
  const ui = install(root.host?.ownerDocument ?? container.ownerDocument ?? document, {dev: true});
  if (typeof ShadowRoot === 'undefined' || !(root instanceof ShadowRoot)) return ui;
  const want = [ui.css.norm, ui.css.base, ui.css.anim, ...names.map(n => (typeof n === 'string' ? ui.css[n] : n))].filter(Boolean);
  root.adoptedStyleSheets = [...want, ...root.adoptedStyleSheets.filter(s => !want.includes(s))];
  return ui;
}

// Demo-local helper (not library API): a `session` preference scope (in memory: gone on reload) next to
// `local`, the default. Several demos share a page, so an existing session store is kept.
export function sessionScope(ui) {
  if (!ui.prefs.stores.session) ui.prefs.configure({stores: local => ({...ui.prefs.stores, local, session: memoryStore()}), scope: 'local'});
  return ui.prefs;
}
