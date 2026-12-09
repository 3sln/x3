// Chords the browser or OS takes, by platform. The tables are bundled in the development build and
// loaded on demand by the default build (`loadReserved()`).
import {RESERVED} from '#dev';
import {normalize} from '../core/keys-identity.js';

let TABLES = RESERVED; // null in the default build until loadReserved() resolves

/** Load the reserved-chord tables. The default build ships them lazily; the development build has them already. */
export const loadReserved = () => (TABLES ? Promise.resolve() : import('./key-bindings-reserved.js').then(m => { TABLES = m.RESERVED; }));

/**
 * Chords the browser or OS takes before the page sees them: `{normalizedCombo: reason}` for
 * this platform. Apps add more with `keys.configure({reserved: {'Mod+J': 'opens downloads'}})`.
 */
export function reserved(env = {}, extra = {}) {
  const out = {};
  for (const [c, why] of Object.entries({...TABLES?.shared, ...TABLES?.[env.mac ? 'mac' : 'pc'], ...extra})) out[normalize(c, env)] = why;
  return out;
}
