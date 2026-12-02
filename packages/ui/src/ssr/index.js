// @3sln/ui/ssr: pure strings, no DOM, so a Worker or server can emit what install() would
// construct. The tags carry the same source strings as the constructed sheets, so hydration
// cannot flip the cascade: install() leaves `<style data-x3ui>` in place and adopts only `anim`.
import {LAYERS} from '../core/tokens.js';
import {styleText} from '../core/sheets.js';
import {iconSvg, iconPreloads, loadIcons} from './icons.js';

const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
/** Where an app stores its light/dark choice: `x3ui:v1:app:<app>:scheme` (deck/install.md). */
export const schemeKey = (app = 'app') => `x3ui:v1:app:${app}:scheme`;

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
  /** The app's scheme key, `x3ui:v1:app:<app>:scheme`. */
  schemeKey,
  /** Applies the app's stored `color-scheme` ('light' | 'dark', under `schemeKey(app)`) to <html> before first paint. */
  prepaint: app =>
    `try{var s=localStorage.getItem(${JSON.stringify(schemeKey(app))});if(s==='light'||s==='dark')document.documentElement.style.colorScheme=s}catch(e){}`,
  /** Everything x3 needs in <head>; put the app's own theme and styles after it. With `app`, adds that app's prepaint. */
  head({nonce, app} = {}) {
    const n = nonceAttr(nonce);
    return ssr.orderStyle({nonce}) + `<style data-x3ui${n}>${styleText()}</style>`
      + (app != null ? `<script${n}>${ssr.prepaint(app)}</script>` : '');
  },
};

export {styleText};
