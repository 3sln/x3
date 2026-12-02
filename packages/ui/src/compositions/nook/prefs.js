// Nook preferences. DOM-free, so the rules run under Node.
//
// One localStorage record per app, independent of the app's own storage, in @3sln/ui's key scheme
// (`x3ui:v1:app:<app id>:<what>`; see deck/install.md):
//   x3ui:v1:app:<id>:nook    {v, enabled?, hand?, handle?, sensitivity?, haptics?, holdHints?, hinted?}
// `enabled` resolves app record -> the frame's default (off unless the frame says `default="on"`);
// `hand` likewise falls back to the frame's `hand` attribute. Every preference belongs to one app.
// Reading never throws and never trusts the text: another version or a wrong shape is "nothing
// stored" (re-baseline, no migration); a legacy `hidden` handle reads as `auto`.
export const VERSION = 1;
export const appKey = app => `x3ui:v1:app:${app}:nook`;
export const HANDLES = ['auto', 'docked', 'floating'];
export const SENSITIVITY = ['gentle', 'normal', 'quick'];
const SWITCHES = ['enabled', 'haptics', 'holdHints', 'hinted'];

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
  const a = read(storage, appKey(app));
  return {
    enabled: bool(a.enabled) ?? !!enabled,
    hand: a.hand === 'left' || a.hand === 'right' ? a.hand : hand,
    handle: HANDLES.includes(a.handle) ? a.handle : 'auto',
    sensitivity: SENSITIVITY.includes(a.sensitivity) ? a.sensitivity : 'normal',
    haptics: bool(a.haptics) ?? true,
    holdHints: bool(a.holdHints),
    hinted: !!a.hinted,
  };
}

/**
 * Write a patch of `{enabled, hand, handle, sensitivity, haptics, holdHints, hinted}` to the app record.
 * Storage errors (quota, blocked) are swallowed: the frame keeps the value for this page.
 */
export function writePrefs(storage, app, patch) {
  const a = read(storage, appKey(app));
  if ('hand' in patch) a.hand = patch.hand === 'left' ? 'left' : 'right';
  if ('handle' in patch) a.handle = HANDLES.includes(patch.handle) ? patch.handle : 'auto';
  if ('sensitivity' in patch) a.sensitivity = SENSITIVITY.includes(patch.sensitivity) ? patch.sensitivity : 'normal';
  for (const k of SWITCHES) if (k in patch) a[k] = !!patch[k];
  try { storage?.setItem(appKey(app), JSON.stringify({...a, v: VERSION})); } catch { /* blocked */ }
}

/** Forget this app's record: every nook preference goes back to the defaults. */
export function resetPrefs(storage, app) {
  try { storage?.removeItem(appKey(app)); } catch { /* blocked */ }
}
