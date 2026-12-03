// Shortcut text for core's own surfaces (menu items, tooltips), with no keyboard registry: the
// platform comes from the element's window, word forms (Shift, Space, then…) from its locale.
import {aria, format, formatAria, isMac} from './keys-identity.js';
import {i18n} from './i18n.js';

const env = el => ({mac: isMac(el.ownerDocument?.defaultView?.navigator)});
const tr = el => ({t: w => i18n.for(el, 'x3ui.keymap')(w)});

/** 'Mod+K' as ⌘K on Mac, Ctrl+K elsewhere, for display inside `el`. */
export const showKeys = (combo, el) => format(combo, env(el), tr(el));

/** An `aria-keyshortcuts` value ('Control+K') as display text inside `el`. */
export const showAria = (value, el) => {
  // 'Control+B Meta+B' is one action for both platforms: show only this platform's chord
  const e = env(el), mac = e.mac, [a, b] = mac ? ['Control', 'Meta'] : ['Meta', 'Control'], all = String(value).trim().split(/\s+/);
  return formatAria(all.filter(c => !(c.includes(a) && all.includes(c.replace(a, b)))).join(' '), e, tr(el));
};

/** A combo ('Mod+K') as an `aria-keyshortcuts` value naming both platforms' chords: 'Control+K Meta+K'. */
export const ariaKeys = combo => [...new Set([0, 1].map(mac => aria(combo, {mac})))].join(' ');
