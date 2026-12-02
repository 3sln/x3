// Shortcut text for core's own surfaces (menu items, tooltips), with no keyboard registry: the
// platform comes from the element's window, word forms (Shift, Space, then…) from its locale.
import {format, formatAria, isMac} from './keys-identity.js';
import {i18n} from './i18n.js';

const env = el => ({mac: isMac(el.ownerDocument?.defaultView?.navigator)});
const tr = el => ({t: w => i18n.for(el, 'x3ui.keymap')(w)});

/** 'Mod+K' as ⌘K on Mac, Ctrl+K elsewhere, for display inside `el`. */
export const showKeys = (combo, el) => format(combo, env(el), tr(el));

/** An `aria-keyshortcuts` value ('Control+K') as display text inside `el`. */
export const showAria = (value, el) => formatAria(value, env(el), tr(el));
