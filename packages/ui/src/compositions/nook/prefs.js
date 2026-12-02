// Nook preferences. DOM-free, so the rules run under Node.
//
// Two localStorage records, independent of the app's own storage, in @3sln/ui's one key scheme
// (`x3ui:v1:shared:<what>` for the person, `x3ui:v1:app:<app id>:<what>` for one app; see deck/install.md):
//   x3ui:v1:shared:nook      every 3sln app on this origin: {v, hand, enabled?, sensitivity?, haptics?, holdHints?}
//   x3ui:v1:app:<id>:nook    one app:                       {v, enabled?, handle?, hinted?}
// `enabled` resolves app -> shared -> the app's default (off unless the frame says `default="on"`):
// the user opts in per app, or everywhere at once. `hand` (which thumb) is shared: it is about the
// person, not the app, and so are the touch `sensitivity`, `haptics` and the keyboard's `holdHints`.
// `handle` (auto | docked | floating) is per app, because dock spots differ; so is `hinted` (the
// first-run hint was shown here).
// Reading never throws and never trusts the text: another version or a wrong shape is "nothing
// stored" (re-baseline, no migration); a legacy `hidden` handle reads as `auto`.
export const VERSION = 1;
export const SHARED = 'x3ui:v1:shared:nook';
export const appKey = app => `x3ui:v1:app:${app}:nook`;
export const HANDLES = ['auto', 'docked', 'floating'];
export const SENSITIVITY = ['gentle', 'normal', 'quick'];
const PERSON = ['haptics', 'holdHints']; // shared switches

function read(storage, key) {
  let d;
  try { d = JSON.parse(storage?.getItem(key) ?? 'null'); } catch { return {}; }
  return d && typeof d === 'object' && d.v === VERSION ? d : {};
}
const bool = v => (typeof v === 'boolean' ? v : undefined);

/**
 * The resolved preferences: `{enabled, hand: 'left'|'right', handle: 'auto'|'docked'|'floating',
 * sensitivity: 'gentle'|'normal'|'quick', haptics: boolean, holdHints?: boolean, hinted: boolean}`.
 * `holdHints` is undefined until the person chooses (the app's keymap setting stands).
 */
export function readPrefs(storage, app, {enabled = false, hand = 'right'} = {}) {
  const s = read(storage, SHARED), a = read(storage, appKey(app));
  return {
    enabled: bool(a.enabled) ?? bool(s.enabled) ?? !!enabled,
    hand: s.hand === 'left' || s.hand === 'right' ? s.hand : hand,
    handle: HANDLES.includes(a.handle) ? a.handle : 'auto',
    sensitivity: SENSITIVITY.includes(s.sensitivity) ? s.sensitivity : 'normal',
    haptics: bool(s.haptics) ?? true,
    holdHints: bool(s.holdHints),
    hinted: !!a.hinted,
  };
}

/**
 * Write a patch. `enabled`, `handle` and `hinted` go to the app record; `hand`, `sensitivity`,
 * `haptics` and `holdHints` to the shared one;
 * `{everywhere: true}` writes `enabled` to the shared record instead (and clears the app's own).
 * Storage errors (quota, blocked) are swallowed: the frame keeps the value for this page.
 */
export function writePrefs(storage, app, patch, {everywhere = false} = {}) {
  const s = read(storage, SHARED), a = read(storage, appKey(app));
  if ('hand' in patch) s.hand = patch.hand === 'left' ? 'left' : 'right';
  if ('handle' in patch) a.handle = HANDLES.includes(patch.handle) ? patch.handle : 'auto';
  if ('sensitivity' in patch) s.sensitivity = SENSITIVITY.includes(patch.sensitivity) ? patch.sensitivity : 'normal';
  for (const k of PERSON) if (k in patch) s[k] = !!patch[k];
  if ('hinted' in patch) a.hinted = !!patch.hinted;
  if ('enabled' in patch) {
    if (everywhere) { s.enabled = !!patch.enabled; delete a.enabled; } else a.enabled = !!patch.enabled;
  }
  try {
    storage?.setItem(SHARED, JSON.stringify({...s, v: VERSION}));
    storage?.setItem(appKey(app), JSON.stringify({...a, v: VERSION}));
  } catch { /* blocked */ }
}

/** Forget this app's record (the shared record stays: it belongs to every app). */
export function resetPrefs(storage, app) {
  try { storage?.removeItem(appKey(app)); } catch { /* blocked */ }
}
