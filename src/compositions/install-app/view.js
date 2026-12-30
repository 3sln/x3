// The install offer's card, and its dialog: the offer, then the steps (lazy). The steps have one drawing: a simplified phone, tablet or window whose
// layers (the browser's bar, its menu, the share sheet, the last question, the home screen) show by step. It plays by itself
// twice, then rests; a press on a step shows that step. With reduced motion it never plays by itself, and layers switch at once.
import {sheet} from '../../core/sheet.js';
import {isCell} from '../../internal/cells.js';
import {LAYERS} from '../../core/tokens.js';
import {focusTo} from '../../core/focus.js';
import {STEPS} from './platform.js';

const css = () => `${LAYERS}@layer x3.base{
:where(.x3-install){display:grid;grid-template-columns:auto minmax(0,1fr);gap:var(--x3-space-2) var(--x3-space-3);padding:var(--x3-space-4);border-radius:var(--x3-radius-3);background:var(--x3-surface-1);color:var(--x3-fg)}
:where(.x3-install)>:where(img){inline-size:2.75rem;block-size:2.75rem;border-radius:var(--x3-radius-3)}
:where(.x3-install)>:where(div,ul){grid-column:2}
:where(.x3-install)>:where(strong){grid-column:2;align-self:center}
:where(.x3-install)>:where(ul){margin:0;padding:0;list-style:none;color:var(--x3-fg-muted);font-size:var(--x3-text-sm)}
:where(.x3-install)>:where(div){display:flex;flex-wrap:wrap;gap:var(--x3-space-2);margin-block-start:var(--x3-space-2)}
:where(.x3-install[data-quiet]){grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:var(--x3-space-1) var(--x3-space-4);padding:var(--x3-space-4) 0 0;border-block-start:var(--x3-border) solid var(--x3-line);border-radius:0;background:none}
:where(.x3-install[data-quiet])>:where(strong){grid-column:1/-1}
:where(.x3-install[data-quiet])>:where(p){margin:0;color:var(--x3-fg-muted);font-size:var(--x3-text-sm)}
:where(.x3-install[data-quiet])>:where(div){margin:0;justify-content:flex-end}
:where(.x3-install-steps)>:where(svg){display:block;inline-size:100%;block-size:15rem;margin-block:var(--x3-space-3)}
:where(.x3-install-steps)>:where(svg):dir(rtl){scale:-1 1}
:where(.x3-install-steps)>:where(ol){margin:0;padding:0;list-style:none;counter-reset:s;display:grid;gap:var(--x3-space-1)}
:where(.x3-install-steps) :where(li)>:where(button){counter-increment:s;display:flex;gap:var(--x3-space-3);inline-size:100%;min-block-size:2.75rem;align-items:center;padding:var(--x3-space-2) var(--x3-space-3);border:0;border-radius:var(--x3-radius-control);background:none;color:var(--x3-fg-muted);font:inherit;text-align:start;cursor:pointer}
:where(.x3-install-steps) :where(li)>:where(button)::before{content:counter(s);flex:none;color:var(--x3-fg-subtle);font-variant-numeric:tabular-nums}
:where(.x3-install-steps) :where(li)>:where(button[aria-current]){background:var(--x3-accent-soft);color:var(--x3-accent-soft-ink)}
:where(.x3-install-steps) :where(li)>:where(button[aria-current])::before{color:inherit}
:where(.x3-install-steps)>:where(p){color:var(--x3-fg-muted);font-size:var(--x3-text-sm)}
:where(.x3-install-steps)>:where(img){display:block;inline-size:3.5rem;block-size:3.5rem;margin-block-end:var(--x3-space-3);border-radius:var(--x3-radius-3)}
:where(.x3-install-steps)>:where(ul){margin:var(--x3-space-2) 0 0;padding:0;list-style:none;color:var(--x3-fg-muted)}
:where(.x3-install-steps)>:where(h2){font-size:var(--x3-text-lg);font-weight:var(--x3-weight-strong)}:where(.x3-install-steps)>:where(h2):focus{outline:none}
:where(.x3-install-steps)>:where([data-for]):not([data-now]),:where(.x3-install-steps)>:where(footer)>:where([data-for]):not([data-now]){display:none}
:where(.x3-install-steps)>:where(footer){display:flex;flex-wrap:wrap;gap:var(--x3-space-2);justify-content:flex-end;margin-block-start:var(--x3-space-4)}
.x3-ip{--d:var(--x3-surface-3);--b:var(--x3-surface-1);stroke-linecap:round;stroke-linejoin:round}
.x3-ip .sc{fill:var(--x3-bg)}.x3-ip .fr{fill:none;stroke:var(--x3-line-strong);stroke-width:2}
.x3-ip .ln{fill:var(--d)}.x3-ip .br{fill:var(--b)}.x3-ip .fl{fill:var(--x3-surface-float);stroke:var(--x3-line);stroke-width:.75}
.x3-ip .g{fill:none;stroke:var(--x3-fg-muted);stroke-width:2}.x3-ip .ap,.x3-ip .go{fill:var(--x3-accent)}.x3-ip .in{fill:none;stroke:var(--x3-accent-ink);stroke-width:2}
.x3-ip .gd{stroke-width:4}.x3-ip .hl{fill:var(--x3-accent-soft)}.x3-ip .rg{fill:none;stroke:var(--x3-accent);stroke-width:2}
.x3-ip [data-at]{opacity:0;transition:opacity var(--x3-duration-3) var(--x3-ease-standard),translate var(--x3-duration-3) var(--x3-ease-standard),scale var(--x3-duration-3) var(--x3-ease-standard)}
.x3-ip [data-in=up]{translate:0 24px}.x3-ip [data-in=pop]{scale:.7;transform-box:fill-box;transform-origin:center}
.x3-ip .on{opacity:1;translate:0 0;scale:1}
.x3-ip .rg{transform-box:fill-box;transform-origin:center}
@media (prefers-reduced-motion:no-preference){.x3-ip .on>.rg{animation:x3-ip-tap 1.2s var(--x3-ease-standard) 2}}
@media (prefers-reduced-motion:reduce){.x3-ip [data-at]{transition:none}}
@keyframes x3-ip-tap{0%{scale:1.5;opacity:0}40%{scale:1;opacity:1}70%{scale:.9}100%{scale:1}}
@media (forced-colors:active){.x3-ip .hl{fill:Highlight}.x3-ip .rg,.x3-ip .g,.x3-ip .fr{stroke:CanvasText}.x3-ip .ap,.x3-ip .go{fill:Highlight}.x3-ip .ln{fill:GrayText}
  :where(.x3-install-steps) :where(li)>:where(button[aria-current]){outline:var(--x3-border) solid Highlight}}
}`;
/** The install offer's sheet (the card and the steps). */
export const installSheet = /* @__PURE__ */ sheet(() => css());
const adopt = root => { const s = installSheet(root); if (!root.adoptedStyleSheets.includes(s)) root.adoptedStyleSheets = [...root.adoptedStyleSheets, s]; };

/* ---- the drawing: a 200 × 220 box ---- */
const G = { // glyphs on a 24 grid
  share: 'M12 3v11M8 6.5 12 3l4 3.5M7 10H5v11h14V10h-2', menu: 'M4 7h16M4 12h16M4 17h16', dots: 'M5 12h.01M12 12h.01M19 12h.01', kebab: 'M12 5v.01M12 12v.01M12 19v.01',
  plus: 'M4 4h16v16H4zM12 8v8M8 12h8',
};
const R = (x, y, w, h, r, c) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" class="${c}"/>`;
const glyph = (k, x, y, s = 12) => `<path class="${/dots|kebab/.test(k) ? 'g gd' : 'g'}" transform="translate(${x - s / 2} ${y - s / 2}) scale(${s / 24})" d="${G[k]}"/>`;
const app = (x, y, s) => `${R(x, y, s, s, s / 4, 'ap')}<path class="in" transform="translate(${x + s * .2} ${y + s * .2}) scale(${s * .6 / 24})" d="M4 13l5 5L20 7"/>`;
const L = (at, html, how = '') => `<g data-at="${at}"${how && ` data-in="${how}"`}>${html}</g>`;
const ring = (x, y, w, h = w, r = h / 2) => R(x - w / 2, y - h / 2, w, h, r, 'rg');

/** Each platform's shape: the screen, where its bar is, its button (glyph and place) and where the menu and the sheet open. */
const PHONE = {x: 50, y: 8, w: 100, h: 204, r: 15}, PAD = {x: 14, y: 30, w: 172, h: 160, r: 10}, MAC = {x: 6, y: 24, w: 188, h: 160, r: 6};
const SHAPE = {
  'ios-safari': {s: PHONE, bar: 190, pill: [62, 62], menu: ['dots', 136]},
  'ios-safari-18': {s: PHONE, bar: 190, address: 172, share: 100, marks: [62, 81, 119, 138]},
  'ipad-safari': {s: PAD, bar: 42, pill: [60, 80], share: 164, side: true},
  'ios-chrome': {s: PHONE, bar: 32, pill: [58, 84], share: 134},
  'ios-edge': {s: PHONE, bar: 190, address: 172, menu: ['menu', 100], marks: [62, 81, 119, 138]},
  'ios-firefox': {s: PHONE, bar: 190, address: 172, menu: ['menu', 136], marks: [64, 82, 100, 118]},
  'android-firefox': {s: PHONE, bar: 32, pill: [58, 70], menu: ['kebab', 137]},
  'mac-safari': {s: MAC, bar: 48, pill: [60, 80]},
};

/** The SVG for `platform`: layers marked with the steps (0 up, the last is the app in its place) at which they show. */
export function picture(platform) {
  const {s, bar, pill, address, menu, share, side, marks = []} = SHAPE[platform], steps = STEPS[platform], end = steps.length, at = k => steps.indexOf(k);
  const mid = s.x + s.w / 2, bottom = s.y + s.h, low = bar > 110, out = [];
  const until = Array.from({length: end}, (_, i) => i).join(' ');
  // the page and the browser's bar
  let b = app(s.x + 12, (low ? s.y : bar) + 20, 18) + [0, 1, 2, 3].map(i => R(s.x + 12, (low ? s.y : bar) + 48 + i * 11, (s.w - 24) * [1, .9, 1, .6][i], 5, 2.5, 'ln')).join('');
  b += low ? R(s.x, (address ?? bar) - 14, s.w, bottom - (address ?? bar) + 14, 0, 'br') : R(s.x, s.y, s.w, bar + 12 - s.y, 0, 'br');
  if (address) b += R(s.x + 10, address - 7, s.w - 20, 14, 7, 'ln');
  if (pill) b += R(pill[0], bar - 8, pill[1], 16, 8, 'ln');
  for (const x of marks) b += R(x - 4, bar - 4, 8, 8, 3, 'ln');
  if (menu) b += glyph(menu[0], menu[1], bar);
  if (share) b += glyph('share', share, bar);
  out.push(L(until, b));
  const first = menu ? menu[1] : share;
  if (first) out.push(L(0, ring(first, bar, 20)));
  // a menu: a row of it is the answer
  const list = (x, y, w, on, pick, k) => R(x, y, w, 64, 8, 'fl') + R(x + 4, y + 5 + pick * 18, w - 8, 18, 5, 'hl') + [0, 1, 2].map(i => R(x + (i === pick && k ? 24 : 10), y + 12 + i * 18, (w - 34) * [.9, 1, .7][i], 5, 2.5, 'ln')).join('') + (k ? glyph(k, x + 14, y + 14 + pick * 18, 10) : '');
  const inMenu = menu && (at('share') >= 0 ? 'share' : 'install');
  if (inMenu) {
    const w = 78, x = Math.max(Math.min(menu[1] + 8, s.x + s.w - 4) - w, s.x + 4), y = low ? bar - 80 : bar + 13, i = at(inMenu);
    out.push(L(i, list(x, y, w, i, 1, inMenu === 'share' ? 'share' : 'plus') + ring(x + w / 2, y + 32, w - 6, 20, 6), 'pop'));
  }
  // the share sheet, from the bottom (or a popover beside the button)
  if (at('home') >= 0) {
    const w = side ? 96 : s.w - 2, x = side ? s.x + s.w - w - 4 : s.x + 1, y = side ? bar + 13 : bottom - 116, h = side ? 122 : 115;
    let g = R(x, y, w, h, 10, 'fl') + [0, 1, 2, 3].map(i => R(x + 10 + i * 21, y + 12, 15, 15, 7.5, 'ln')).join('');
    for (let i = 0; i < 4; i++) g += (i === 2 ? R(x + 5, y + 36 + i * 19, w - 10, 18, 5, 'hl') + glyph('plus', x + 15, y + 45 + i * 19, 10) : '') + R(x + (i === 2 ? 26 : 11), y + 42.5 + i * 19, (w - 40) * [.8, .6, .9, .7][i], 5, 2.5, 'ln');
    out.push(L(at('home'), g + ring(x + w / 2, y + 83, w - 8, 20, 6), side ? 'pop' : 'up'));
  }
  // a Mac's menu bar and its File menu
  if (at('file') >= 0) {
    out.push(R(0, 0, 200, 14, 0, 'br') + L(at('dock'), R(42, 1, 20, 12, 3, 'hl')) + app(6, 3, 8) + [20, 44, 66].map((x, i) => R(x, 5, [18, 15, 20][i], 4, 2, 'ln')).join(''));
    out.push(L(0, ring(51.5, 7, 24, 12, 4)));
    out.push(L(at('dock'), list(42, 15, 92, 1, 2, 'plus') + ring(88, 65, 86, 20, 6), 'pop'));
  }
  // the last question: the app's name, and Add
  {
    const w = Math.min(s.w - 12, 112), x = mid - w / 2, y = s.y + s.h / 2 - 36;
    out.push(L(at('add'), R(x, y, w, 72, 9, 'fl') + app(x + 9, y + 11, 22) + R(x + 38, y + 16, w - 52, 5, 2.5, 'ln') + R(x + 38, y + 25, w - 66, 4, 2, 'ln') + R(x + w - 41, y + 48, 32, 15, 7.5, 'go') + ring(x + w - 25, y + 55.5, 40, 23, 11.5), 'up'));
  }
  // the app in its place
  if (at('dock') >= 0) out.push(L(end, app(20, 40, 26) + [0, 1, 2, 3, 4].map(i => R(20, 78 + i * 16, [160, 140, 160, 120, 90][i], 7, 3.5, 'ln')).join('')) + L(end, R(38, 192, 124, 26, 8, 'br') + [0, 1, 2, 3].map(i => R(44 + i * 23, 196, 18, 18, 5, 'ln')).join('')) + L(end, app(137, 196, 18), 'pop'));
  else {
    const n = side ? 6 : 4, gap = s.w / n, z = 15;
    out.push(L(end, Array.from({length: n * 2 + 1}, (_, i) => R(s.x + gap * (i % n) + (gap - z) / 2, s.y + 26 + Math.floor(i / n) * 25, z, z, 4, 'ln')).join(''))
      + L(end, app(s.x + gap + (gap - z) / 2, s.y + 76, z), 'pop'));
  }
  const {x, y, w, h, r} = s, clip = `x3-ip-${platform}`;
  return `<svg class="x3-ip" viewBox="-4 -2 208 224" aria-hidden="true"><clipPath id="${clip}">${R(x, y, w, h, r, '')}</clipPath>`
    + (at('dock') >= 0 ? R(x, y, w, h, r, 'sc') + out[0] + R(x, y, w, h, r, 'fr') + out.slice(1).join('') : `${R(x, y, w, h, r, 'sc')}<g clip-path="url(#${clip})">${out.join('')}</g>${R(x, y, w, h, r, 'fr')}`) + '</svg>';
}

/* ---- the words ---- */
const WORDS = {
  menu: t => t('Tap the menu button'),
  share: t => t('Tap Share'),
  home: t => t('Scroll down and tap “Add to Home Screen”'),
  install: t => t('Tap “Install” or “Add app to Home screen”'),
  add: t => t('Tap Add'),
  file: t => t('Open the File menu'),
  dock: t => t('Choose “Add to Dock”'),
};
const read = v => String((isCell(v) ? v.getValue() : v) ?? '');
const truthy = v => !!(isCell(v) ? v.hasValue?.() !== false && v.getValue() : v); // a cell still without a value is no yes
const nameOf = (doc, o) => read(o.name) || doc.querySelector('meta[name=application-name]')?.content || doc.title;
const iconOf = (doc, o) => o.icon ?? (doc.querySelector('link[rel~=apple-touch-icon]') ?? doc.querySelector('link[rel~=icon]'))?.href;
const el = (doc, tag, props = {}, ...kids) => { const n = Object.assign(doc.createElement(tag), props); n.append(...kids.filter(Boolean)); return n; };

/** The offer's card in `host`. `dismiss()` is Not now. Returns a function that removes it. */
export function card(ui, d, host, options, dismiss) {
  const {doc} = ui, box = el(doc, 'section', {className: 'x3-install'}), T = (s, p) => ui.i18n.text(box, t => t(s, p), 'x3.install');
  const {quiet} = options, src = !quiet && iconOf(doc, options);
  if (quiet) box.dataset.quiet = '';
  adopt(host.getRootNode());
  host.append(box);
  const paint = () => {
    const name = nameOf(doc, options), title = T('Install {app}', {app: name}), had = box.contains(box.getRootNode().activeElement);
    box.setAttribute('aria-label', title);
    box.replaceChildren(...[
      src && el(doc, 'img', {src, alt: ''}),
      el(doc, 'strong', {textContent: title}),
      quiet && options.reasons?.length && el(doc, 'p', {textContent: options.reasons.map(read).join(' · ')}),
      !quiet && options.reasons?.length && el(doc, 'ul', {}, ...options.reasons.map(r => el(doc, 'li', {textContent: read(r)}))),
      el(doc, 'div', {},
        el(doc, 'button', {type: 'button', className: 'x3-secondary', textContent: d.state.getValue() === 'ready' ? T('Install') : T('Show me how'), onclick: () => d.show()}),
        el(doc, 'button', {type: 'button', className: 'x3-plain', textContent: T('Not now'), onclick: dismiss})),
    ].filter(Boolean));
    if (had) box.querySelector('button').focus();
  };
  const offs = [ui.i18n.watch(box, paint), d.state.onDirty(paint)];
  paint();
  return () => { offs.forEach(f => f()); box.remove(); };
}

const EACH = 2600; // ms a step shows while the drawing plays

/**
 * The dialog (a sheet on a phone): the steps for the current platform or, with `ask`, the offer first: the reasons, Not now, and Install
 * or Show me how, which turns the same dialog into the steps. Where the installed app starts empty, what the app wants done `before`
 * stands alone ahead of the steps until it is done. Resolves when it closes: 'dismissed', 'shown', or what the browser's dialog said.
 */
export async function open(ui, d, options, ask = false) {
  const {doc, win} = ui, manual = d.state.getValue() === 'manual', keys = manual ? STEPS[d.platform] : [], dlg = el(doc, 'dialog', {className: 'x3-install-steps'}), T = (f, p) => ui.i18n.text(dlg, typeof f === 'string' ? t => t(f, p) : f, 'x3.install');
  let timer = 0, n = 0, result = ask ? 'dismissed' : 'shown';
  adopt(doc);
  dlg.setAttribute('aria-labelledby', 'x3-install-h');
  const src = ask && iconOf(doc, options), h = el(doc, 'h2', {id: 'x3-install-h', tabIndex: -1}), ol = el(doc, 'ol'), why = el(doc, 'ul');
  const button = (className, onclick) => el(doc, 'button', {type: 'button', className, onclick}), shut = () => dlg.close();
  const {before} = options, first = manual && d.apart && before && !truthy(before.done);
  /** Show what belongs to a stage: `ask` (the offer), `before` or `steps`. */
  const stage = to => {
    for (const x of dlg.querySelectorAll('[data-for]')) x.toggleAttribute('data-now', x.dataset.for.split(' ').includes(to));
    if (to === 'steps') { result = 'shown'; play(); }
    if (dlg.open) focusTo(h, {quiet: true});
  };
  const next = () => stage(first && !readied && !truthy(before.done) ? 'before' : 'steps');
  let readied = false;
  const close = button('x3-secondary', shut), later = button('x3-plain', shut), go = button('x3-primary', () => {
    if (!manual) { result = d.show(); shut(); return; } // in the press itself: the browser's dialog needs it
    next();
  });
  const ready = button('x3-primary', async () => {
    ready.disabled = true;
    // `false` or a failure: not done. With a `done` cell that alone says when.
    try { const r = await before.run?.(); readied = isCell(before.done) ? truthy(before.done) : r !== false; } finally { ready.disabled = false; }
    if (readied && dlg.open) stage('steps');
  }), need = el(doc, 'p');
  const rows = keys.map((k, i) => el(doc, 'button', {type: 'button', onclick: () => { stop(); at(i); }}));
  ol.append(...rows.map(b => el(doc, 'li', {}, b)));
  dlg.append(...[src && el(doc, 'img', {src, alt: ''}), h].filter(Boolean));
  if (manual) dlg.insertAdjacentHTML('beforeend', picture(d.platform));
  const note = el(doc, 'p');
  dlg.append(why, need, ol, note, el(doc, 'footer', {}, later, go, ready, close));
  const mark = (to, ...xs) => { for (const x of xs) if (x) x.dataset.for = to; };
  mark('ask', dlg.querySelector('img'), why, go);
  mark('ask before', later);
  mark('before', need, ready);
  mark('steps', dlg.querySelector('svg'), ol, note, close);
  const layers = [...dlg.querySelectorAll('[data-at]')];
  const at = n => {
    for (const g of layers) g.classList.toggle('on', g.dataset.at.split(' ').includes(String(n)));
    rows.forEach((b, i) => (i === n ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current')));
  };
  const stop = () => { win.clearInterval(timer); timer = 0; };
  const play = () => { // every step, then the app in its place: twice, ending there
    if (ui.env().reducedMotion || !manual || timer) return;
    timer = win.setInterval(() => { n++; at(n % (keys.length + 1)); if (n >= 2 * (keys.length + 1) - 1) stop(); }, EACH);
  };
  const label = () => {
    h.textContent = T('Install {app}', {app: nameOf(doc, options)});
    why.replaceChildren(...(options.reasons ?? []).map(r => el(doc, 'li', {textContent: read(r)})));
    rows.forEach((b, i) => { b.textContent = keys[i] === 'add' && d.platform === 'mac-safari' ? T('Click Add') : T(WORDS[keys[i]]); });
    note.textContent = read(options.note);
    note.hidden = !note.textContent;
    need.textContent = read(before?.text);
    ready.textContent = read(before?.label);
    later.textContent = T('Not now');
    go.textContent = manual ? T('Show me how') : T('Install');
    close.textContent = ui.i18n.text(dlg, t => t('Close'), 'x3');
  };
  doc.body.append(dlg);
  // installed meanwhile, or the browser took its event back: nothing left to offer
  const offs = [ui.i18n.watch(dlg, label), d.state.onDirty(() => { if (!/ready|manual/.test(d.state.getValue())) shut(); })];
  // the app's words and its yes may come, or change, while this is open
  for (const c of [options.name, options.note, before?.text, before?.label, ...options.reasons ?? []]) if (isCell(c)) offs.push(c.onDirty(label));
  if (first && isCell(before.done)) offs.push(before.done.onDirty(() => { if (need.hasAttribute('data-now') && truthy(before.done)) stage('steps'); }));
  label(); at(0);
  if (ask) stage('ask'); else next();
  try { await ui.dialog(dlg).show(); } finally {
    stop(); offs.forEach(f => f());
    Promise.allSettled(dlg.getAnimations().map(a => a.finished)).then(() => { ui.dialog(dlg).dispose(); dlg.remove(); });
  }
  return result;
}
