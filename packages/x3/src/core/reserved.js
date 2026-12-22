// Chords the browser or OS takes, by platform. The tables load on demand (`loadReserved()`): the keymap
// editor's refusals and, with `install(doc, {dev: true})`, the bind-time warnings.
import {normalize} from './keys-identity.js';

let TABLES = null;
export const loadReserved = () => (TABLES ? Promise.resolve() : import('./reserved-tables.js').then(m => { TABLES = m.RESERVED; }));

/**
 * Chords the browser or OS takes before the page sees them: `{normalizedCombo: reason}` for
 * this platform. Apps add more with `keys.configure({reserved: {'Mod+J': 'opens downloads'}})`.
 */
export function reserved(env = {}, extra = {}) {
  const out = {};
  for (const [c, why] of Object.entries({...TABLES?.shared, ...TABLES?.[env.mac ? 'mac' : 'pc'], ...extra})) out[normalize(c, env)] = why;
  return out;
}
