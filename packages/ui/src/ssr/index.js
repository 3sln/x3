// @3sln/ui/ssr: pure strings, no DOM, so a Worker or server can emit what install() would
// construct. The tags carry the same source strings as the constructed sheets, so hydration
// cannot flip the cascade: install() leaves `<style data-x3ui>` in place and adopts only `anim`.
import {LAYERS} from '../core/tokens.js';
import {styleText} from '../core/sheets.js';

const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const nonceAttr = nonce => (nonce ? ` nonce="${esc(nonce)}"` : '');

export const ssr = {
  /** Must be the first child of <head>: pins x3 below any later-declared app layer. Never removed. */
  orderStyle: ({nonce} = {}) => `<style data-x3ui-order${nonceAttr(nonce)}>${LAYERS}</style>`,
  /** norm + default tokens + base + anim: exactly what install() would adopt. */
  styleText,
  /** Applies a stored `color-scheme` to <html> before first paint. */
  prepaint: (key = 'x3:scheme') =>
    `try{var s=localStorage.getItem(${JSON.stringify(key)});if(s==='light'||s==='dark')document.documentElement.style.colorScheme=s}catch(e){}`,
  /** Everything x3 needs in <head>; put the app's own theme and styles after it. */
  head({nonce, schemeKey} = {}) {
    const n = nonceAttr(nonce);
    return ssr.orderStyle({nonce}) + `<style data-x3ui${n}>${styleText()}</style>`
      + (schemeKey ? `<script${n}>${ssr.prepaint(schemeKey)}</script>` : '');
  },
};

export {styleText};
