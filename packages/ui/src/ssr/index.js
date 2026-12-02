// @3sln/ui/ssr: pure strings, no DOM, so a Worker or server can emit what install() would
// construct. The tags carry the same source strings as the constructed sheets, so hydration
// cannot flip the cascade: install() leaves `<style data-x3ui>` in place and adopts only `anim`.
import {LAYERS} from '../core/tokens.js';
import {styleText} from '../core/sheets.js';
import {iconSvg, iconPreloads, loadIcons} from './icons.js';

const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
/** Where an app stores the person's light/dark choice (the shared half of the `x3ui:v1:` scheme, deck/install.md). */
export const SCHEME_KEY = 'x3ui:v1:shared:scheme';

const nonceAttr = nonce => (nonce ? ` nonce="${esc(nonce)}"` : '');

export const ssr = {
  /** Must be the first child of <head>: pins x3 below any later-declared app layer. Never removed. */
  orderStyle: ({nonce} = {}) => `<style data-x3ui-order${nonceAttr(nonce)}>${LAYERS}</style>`,
  /** norm + default tokens + base + anim: exactly what install() would adopt. */
  styleText,
  /** Inline `<svg class="x3-icon">` for a key; the chain is explicit (`sets`). `await loadIcons` first for non-core keys. */
  iconSvg,
  /** `<link rel="modulepreload">` for the shards a page will hydrate. */
  iconPreloads,
  /** Load the shards (and pin modules) the keys need, so `iconSvg` renders them synchronously. */
  loadIcons,
  /** Applies a stored `color-scheme` ('light' | 'dark') to <html> before first paint. The default key is the person's
   *  choice across 3sln apps on this origin; an app with its own choice passes `x3ui:v1:app:<app>:scheme`. */
  prepaint: (key = SCHEME_KEY) =>
    `try{var s=localStorage.getItem(${JSON.stringify(key)});if(s==='light'||s==='dark')document.documentElement.style.colorScheme=s}catch(e){}`,
  /** Everything x3 needs in <head>; put the app's own theme and styles after it. */
  head({nonce, schemeKey} = {}) {
    const n = nonceAttr(nonce);
    return ssr.orderStyle({nonce}) + `<style data-x3ui${n}>${styleText()}</style>`
      + (schemeKey ? `<script${n}>${ssr.prepaint(schemeKey === true ? SCHEME_KEY : schemeKey)}</script>` : '');
  },
};

export {styleText};
