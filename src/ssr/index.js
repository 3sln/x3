// @3sln/x3/ssr: pure strings, no DOM, so a Worker or server can emit what install() would
// construct. The tags carry the same source strings as the constructed sheets, so hydration
// cannot flip the cascade: install() leaves `<style data-x3>` in place and adopts only `anim`.
import {LAYERS} from '../core/tokens.js';
import {styleText as sheetsText} from '../core/sheets.js';
import {themeCss} from '../theme/css.js';
import {iconSvg, iconPreloads, loadIcons, iconData} from './icons.js';
import {esc, select, textarea, choices, stepper, secret, toast, input, controls} from './fields.js';
import {badge, callout, progress, spinner, meter, state} from './status.js';
import {statusCss} from '../compositions/status/css.js';
import {chartCss} from '../compositions/chart/css.js';
import {chartHtml} from '../compositions/chart/render.js';
import {shellCss} from '../compositions/shell/css.js';
import {shell} from './shell.js';

/**
 * norm + default tokens + base + anim: exactly what install() would adopt. With `status: true`, the status pieces' sheet
 * follows (what `install(ui)` from @3sln/x3/status adopts), with `chart: true` the chart sheet (@3sln/x3/chart) and with `shell: true` the classic shell's (@3sln/x3/shell). With `theme` (what `themeCss` takes, such as
 * `{seeds: schemesFor('#c8581f')}`), the app's theme follows, as the declarations that differ from the default.
 */
export const styleText = ({theme, status, chart, shell: sh} = {}) => sheetsText() + (status ? statusCss() : '') + (chart ? chartCss() : '') + (sh ? shellCss(null) : '') + (theme ? themeCss(theme, ':root', {diff: true}) : '');
/** Where an app stores its light/dark choice: `x3:v1:app:<app>:scheme` (deck/install.md). */
export const schemeKey = (app = 'app') => `x3:v1:app:${app}:scheme`;

const nonceAttr = nonce => (nonce ? ` nonce="${esc(nonce)}"` : '');

export const ssr = {
  /** Must be the first child of <head>: pins x3 below any later-declared app layer. Never removed. */
  orderStyle: ({nonce} = {}) => `<style data-x3-order${nonceAttr(nonce)}>${LAYERS}</style>`,
  /** norm + default tokens + base + anim (what install() would adopt), the status sheet with `status: true`, then the app's `theme` if given. */
  styleText,
  /** Inline `<svg class="x3-icon">` for a key; the chain is explicit (`sets`). `await loadIcons` first for non-core keys. */
  iconSvg,
  /** `<link rel="modulepreload">` for the shards a page will hydrate. */
  iconPreloads,
  /** Load the shards (and pin modules) the keys need, so `iconSvg` renders them synchronously. */
  loadIcons,
  /** The loaded glyphs of `keys` as a JSON `<script>`, so script on the page draws them with no shard load. */
  iconData,
  select, textarea, choices, stepper, secret, toast, input,
  /** A list of adaptive fields as controls for a form, named by field id, nested fields in a fieldset per group. */
  controls,
  /** Status pieces: badges, callouts, progress bars and spinners, meters, and content states (empty, error, connecting); styled by the status sheet (`head({status: true})`). */
  badge, callout, progress, spinner, meter, state,
  /** A chart's static markup (`chart(el, spec)` of @3sln/x3/chart renders the same): `spec` as there, `{locale, tableLabel}`; styled by the chart sheet (`head({chart: true})`). */
  chart: (spec, {locale, tableLabel} = {}) => chartHtml(spec, {locale, tableLabel}),
  /** The classic shell (`<x3-shell>`): navigation as links, the page's header and its content; styled by the shell sheet (`head({shell: true})`). */
  shell,
  /** The app's scheme key, `x3:v1:app:<app>:scheme`. */
  schemeKey,
  /** Applies the app's stored `color-scheme` ('light' | 'dark', under `schemeKey(app)`) to <html> before first paint. */
  prepaint: app =>
    `try{var s=localStorage.getItem(${JSON.stringify(schemeKey(app))});if(s==='light'||s==='dark')document.documentElement.style.colorScheme=s}catch(e){}`,
  /** Everything x3 needs in <head>, with the status sheet (`status: true`), the chart sheet (`chart: true`), the shell sheet (`shell: true`) and the app's `theme` if given; put the app's own styles after it. With `app`, adds that app's prepaint. */
  head({nonce, app, theme, status, chart, shell: sh} = {}) {
    const n = nonceAttr(nonce);
    return ssr.orderStyle({nonce}) + `<style data-x3${n}>${styleText({theme, status, chart, shell: sh})}</style>`
      + (app != null ? `<script${n}>${ssr.prepaint(app)}</script>` : '');
  },
};
