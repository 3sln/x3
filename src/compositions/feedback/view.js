// The feedback composer (lazy: loaded when it first opens): one growing message box with (+) for attachments and Send,
// an attachment strip above it and, where the app defines kinds, a chip row. It is an <x3-popover>: anchored to what opened
// it on desktop, a bottom sheet over the keyboard on a phone. During a capture session it steps aside (its draft stays in the
// DOM) and a compact toolbar floats over the app. See deck/feedback.md.
import {sheet} from '../../core/sheet.js';
import {createTabCaptureSession, supported} from '../capture/index.js';
import {ariaKeys} from '../../core/keys-display.js';
import {deepActive, restoreFocus} from '../../core/popover.js';
import {fillMenu} from '../../core/menu.js';
import {focusTo} from '../../core/focus.js';
import {createDraftStore} from './draft.js';
import {backStep} from '../../internal/back.js';
import {overlay} from '../../internal/overlay.js';

const P = 'x3-popover.x3fb';
const NOTICE = 'feedback.notice'; // the acknowledgement id of the app's notice
export const FEEDBACK_CSS = `
${P}{--x3-popover-max-inline-size:24rem}${P}:not(:state(sheet)){inline-size:24rem}
${P}:state(free){inset:12dvh 0 auto;margin:0 auto;max-block-size:calc(var(--x3-vv-height,100dvh) - 12dvh - var(--x3-space-4))}
${P}:not(:state(sheet))::part(surface){padding:var(--x3-space-2) var(--x3-space-3) var(--x3-space-3)}
${P}:state(sheet)::part(surface){padding-inline:var(--x3-space-3)}
.x3fb-top{display:flex;align-items:flex-start;gap:var(--x3-space-2)}
.x3fb-top>.x3fb-kinds{flex:1;min-inline-size:0}
.x3fb-top>button{flex:none;margin-inline-start:auto}
${P}:state(sheet) .x3fb-top>button{display:none}
.x3fb h2{font-size:var(--x3-text-md);font-weight:var(--x3-weight-strong);overflow-wrap:anywhere}
.x3fb :is(h2,.x3fb-err):focus{outline:none}
.x3fb form,.x3fb-ok{display:flex;flex-direction:column;gap:var(--x3-space-2);min-inline-size:0}
.x3fb [hidden]{display:none}
.x3fb-kinds{display:flex;flex-wrap:wrap;gap:var(--x3-space-2)}
.x3fb-kinds button{--x3-control-h:2rem;font-size:var(--x3-text-sm);font-weight:var(--x3-weight-regular);white-space:normal;max-inline-size:100%}
.x3fb-files{display:flex;gap:var(--x3-space-2);overflow-x:auto;overscroll-behavior-inline:contain;touch-action:pan-x;margin:0;padding:var(--x3-space-2) 2px 2px;list-style:none}
.x3fb-files:empty,.x3fb-err:empty{display:none}
.x3fb-file{position:relative;flex:none;padding:0;display:flex;align-items:center;block-size:3.5rem;max-inline-size:11rem;border:1px solid var(--x3-line);border-radius:var(--x3-radius-2);background:var(--x3-surface-1)}
.x3fb-file img{inline-size:3.5rem;block-size:100%;object-fit:cover;border-radius:inherit}
.x3fb-file>span{display:flex;align-items:center;gap:var(--x3-space-2);min-inline-size:0;padding-inline:var(--x3-space-2) var(--x3-space-6);font-size:var(--x3-text-sm)}
.x3fb-file>span>span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.x3fb-file x3-icon{flex:none;color:var(--x3-fg-muted)}
.x3fb-x{position:absolute;inset-block-start:2px;inset-inline-end:2px;display:grid;place-items:center;inline-size:1.5rem;block-size:1.5rem;padding:0;border:0;border-radius:var(--x3-radius-full);
  background:var(--x3-surface-float);color:var(--x3-fg);box-shadow:0 0 0 1px var(--x3-line-strong);--x3-icon-size:1rem}
.x3fb-x::after{content:"";position:absolute;inset:-10px}
.x3fb-x:focus-visible{outline:var(--x3-focus-width) solid var(--x3-focus);outline-offset:1px}
.x3fb-err{color:var(--x3-danger-text);font-size:var(--x3-text-sm);overflow-wrap:anywhere}
.x3fb-box{display:flex;align-items:flex-end;gap:var(--x3-space-1);padding:var(--x3-space-1);border:1px solid var(--x3-line-strong);
  border-radius:calc(var(--x3-control-h) / 2 + var(--x3-space-1));background:var(--x3-surface-1)}
.x3fb-box:has(textarea:focus){border-color:var(--x3-focus);box-shadow:0 0 0 1px var(--x3-focus)}
.x3fb-box:has([aria-invalid=true]){border-color:var(--x3-danger)}
.x3fb-box>button{flex:none}
.x3fb-box>button:not([hidden])+textarea{padding-inline-start:0;margin-inline-start:calc(-1 * var(--x3-space-1))}
.x3fb-box{position:sticky;inset-block-end:0;z-index:1}
.x3fb textarea{flex:1;min-inline-size:0;min-block-size:var(--x3-control-h);max-block-size:calc(min(var(--x3-vv-height,100dvh),100dvh - var(--x3-keyboard-inset)) * .4);
  padding:calc((var(--x3-control-h) - 1lh) / 2) var(--x3-space-1);border:0;outline:0;background:none;resize:none;overflow-y:auto;field-sizing:content}
.x3fb-send[aria-busy=true]>x3-icon{opacity:0}
.x3fb-send[aria-busy=true]::before{content:"";position:absolute;inset:30%;border:2px solid;border-inline-end-color:transparent;border-radius:50%;animation:x3fb-spin 1s linear infinite}
@keyframes x3fb-spin{to{rotate:1turn}}
@media (prefers-reduced-motion:reduce){.x3fb-send::before{animation:none}}
:dir(rtl) .x3fb-send x3-icon{scale:-1 1}
.x3fb-ok p{color:var(--x3-fg-muted)}
.x3fb-ok button{align-self:flex-end}
.x3fb-note{color:var(--x3-fg-muted);font-size:var(--x3-text-sm)}
.x3fb-bar button{white-space:normal;overflow-wrap:break-word;max-inline-size:100%}
.x3fb-bar{position:fixed;inset-block:auto calc(var(--x3-space-4) + var(--x3-reserve-bottom) + var(--x3-keyboard-inset));inset-inline:auto var(--x3-space-4);margin:0;
  inline-size:max-content;max-inline-size:calc(100vw - 2 * var(--x3-space-4));max-block-size:calc(var(--x3-vv-height,100dvh) - 2 * var(--x3-space-4) - var(--x3-reserve-bottom));
  padding:var(--x3-space-2);border:0;overflow:visible;
  color:var(--x3-fg);background:var(--x3-surface-float);border-radius:var(--x3-radius-float);box-shadow:var(--x3-elevation-float),0 0 0 1px var(--x3-line);
  display:flex;gap:var(--x3-space-2);flex-direction:column;font-size:var(--x3-text-sm)}
.x3fb-bar>*{flex:none;min-inline-size:0}
@media (max-width:40rem){.x3fb-bar{inset-inline:var(--x3-space-2);inline-size:auto;max-inline-size:none}}
.x3fb-bar [role=toolbar]{display:flex;flex-wrap:wrap;align-items:center;gap:var(--x3-space-2)}
.x3fb-bar .x3fb-count{font-variant-numeric:tabular-nums}
.x3fb-bar .x3fb-gal{display:flex;flex-direction:column;gap:var(--x3-space-2);flex:0 1 auto;min-block-size:0;inline-size:min(26rem,calc(100vw - 4 * var(--x3-space-4)))}
.x3fb-bar .x3fb-gal[hidden]{display:none}
@media (max-width:40rem){.x3fb-bar .x3fb-gal{inline-size:100%}.x3fb-bar [role=toolbar]>button{flex:1 1 auto}
  .x3fb-bar [role=toolbar]>:last-child{order:1}.x3fb-bar [role=toolbar]>[aria-controls]{order:2}} /* Capture and Done stay together; the count is what wraps */
@media (max-height:32rem){
  .x3fb-bar{padding:var(--x3-space-1);gap:var(--x3-space-1)}
  .x3fb-bar img.x3fb-big{display:none}
  .x3fb-bar :is([role=toolbar],.x3fb-gal)>button{min-block-size:max(44px,var(--x3-hit,0px));padding-block:0}
  .x3fb-tiles{grid-template-columns:repeat(auto-fill,minmax(min(100%,12rem),1fr))}
  .x3fb-tile{grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:var(--x3-space-1)}
  .x3fb-tile>button:first-child{grid-auto-flow:column;grid-template-columns:40px minmax(0,1fr);justify-items:start;align-items:center;gap:var(--x3-space-2);text-align:start}
  .x3fb-tile img{inline-size:40px;aspect-ratio:1}
  .x3fb-tile>.x3fb-rm{position:static}
}
.x3fb-gal>button{flex:none;align-self:flex-start}
.x3fb-pv{display:grid;grid-template-columns:minmax(0,1fr);gap:var(--x3-space-2);flex:1 1 auto;min-block-size:0;overflow:auto;overscroll-behavior:contain;padding:2px}
.x3fb-gal img.x3fb-big{max-block-size:min(40vh,24rem);inline-size:0;min-inline-size:100%;object-fit:contain;background:var(--x3-surface-2);border-radius:var(--x3-radius-2)}
.x3fb-tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(5.5rem,1fr));gap:var(--x3-space-2)}
.x3fb-tile{position:relative;display:grid;min-inline-size:0}
.x3fb-tile>button:first-child{display:grid;gap:2px;justify-items:center;padding:2px;border:2px solid transparent;border-radius:var(--x3-radius-2);font-size:var(--x3-text-xs);color:var(--x3-fg-muted)}
.x3fb-tile>button[aria-pressed=true]{border-color:var(--x3-accent);color:var(--x3-fg)}
.x3fb-tile img{inline-size:100%;block-size:auto;aspect-ratio:4/3;object-fit:cover;border-radius:var(--x3-radius-1)}
.x3fb-tile>.x3fb-rm{position:absolute;inset-block-start:2px;inset-inline-end:2px;inline-size:max(40px,var(--x3-hit));block-size:max(40px,var(--x3-hit));padding:0;
  border-radius:var(--x3-radius-full);background:var(--x3-surface-float);color:var(--x3-fg);box-shadow:0 0 0 1px var(--x3-line)}
@media (max-height:32rem){.x3fb-tile>.x3fb-rm{align-self:stretch;inline-size:40px;block-size:auto;min-block-size:40px}} /* in a compact row Remove is never taller than the row, even where --x3-hit is scaled by large text */
.x3fb-bar :is(.x3fb-err,.x3fb-note){max-inline-size:min(22rem,100%);padding-inline:var(--x3-space-1);margin:0;overflow-wrap:break-word}
.x3fb-bar :is(.x3fb-err,.x3fb-note):empty{display:none}
:root[data-x3fb-shot] :is(.x3fb-bar,x3-toasts,x3-popover,x3-menu,x3-tooltip){visibility:hidden!important}
:root[data-x3fb-shot] x3-nook-frame::part(handle){visibility:hidden!important}
@media (forced-colors:active){
  .x3fb-box:has(textarea:focus){outline:2px solid Highlight}
  .x3fb-kinds [aria-pressed=true]{background:Highlight;color:HighlightText;forced-color-adjust:none}
  .x3fb-x{border:1px solid ButtonText}
  .x3fb-bar{border:1px solid CanvasText;background:Canvas}
  .x3fb-tile>button[aria-pressed=true]{border-color:Highlight}
  .x3fb .x3-primary,.x3fb-bar .x3-primary{background:Highlight;color:HighlightText;border:2px solid ButtonText;forced-color-adjust:none}
}
`;

let uid = 0;

export function mount(ui, o, api) {
  const {doc, win} = ui;
  const id = `x3fb-${++uid}`, css = FEEDBACK_SHEET(ui.doc);
  doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, css];
  const ac = new AbortController(), life = ac.signal;
  const maxFiles = o.maxFiles ?? 5, maxBytes = o.maxFileBytes ?? 10 * 1024 * 1024;
  const session = o.capture === false ? null : o.capture ?? (supported(win) ? createTabCaptureSession({window: win}) : null);
  let captureOff = !session; // set for good when the browser reports it has no capture
  const labels = [];
  const T = (f, scope = 'x3.feedback') => String(ui.i18n.text(doc.body, f, scope));
  /** Set `el`'s text (or an attribute) from a translation, kept current when a catalogue arrives. */
  const L = (el, f, attr) => { labels.push(() => { const v = T(f); attr ? el.setAttribute(attr, v) : (el.textContent = v); }); labels.at(-1)(); return el; };
  const h = (tag, props = {}, ...kids) => {
    const el = doc.createElement(tag);
    for (const [k, v] of Object.entries(props)) if (v != null) (k in el && !k.startsWith('aria') ? (el[k] = v) : el.setAttribute(k, v));
    el.append(...kids);
    return el;
  };
  const icon = key => h('x3-icon', {key});
  const btn = (cls, ...kids) => h('button', {type: 'button', className: cls}, ...kids);
  const iconBtn = (cls, key, f) => L(btn(cls, icon(key)), f, 'aria-label');
  const textBtn = (cls, key, f) => { const s = h('span'); L(s, f); return btn(cls, ...(key ? [icon(key)] : []), s); };
  const num = n => ui.i18n.number(doc.body, n);
  const sizeText = n => (n >= 1048576 ? `${num(Math.round(n / 104857.6) / 10)} MB` : n >= 1024 ? `${num(Math.round(n / 1024))} KB` : `${num(n)} B`);

  // ---- the composer
  const pop = h('x3-popover', {className: 'x3fb', id});
  const title = L(h('h2', {id: `${id}-t`, tabIndex: -1}), t => t('Feedback'));
  const more = btn('x3-quiet', icon('more')); more.setAttribute('aria-haspopup', 'menu');
  labels.push(() => more.setAttribute('aria-label', T(t => t('More actions'), 'x3')));
  const head = h('div', {className: 'x3fb-head x3-sr-only'}, title); // the name stays; nobody sees it (the chips and the box say what this is)
  const types = (o.types ?? []).map(k => ({...k, name: typeof k.label === 'function' ? () => T(k.label) : () => String(k.label)}));
  const fallbackType = types.find(k => k.default)?.value ?? null;
  const chips = types.map(k => {
    const c = btn('x3-secondary x3-round');
    labels.push(() => { c.textContent = k.name(); });
    c.addEventListener('click', () => { if (busy) return; pickType(type === k.value ? null : k.value); changed(false); });
    return c;
  });
  const kinds = L(h('div', {className: 'x3fb-kinds', role: 'group', hidden: !types.length}, ...chips), t => t('What kind of feedback?'), 'aria-label');
  const text = h('textarea', {name: 'message', rows: 1, id: `${id}-m`});
  text.setAttribute('aria-labelledby', title.id);
  const textErr = h('p', {className: 'x3fb-err', id: `${id}-me`, role: 'alert', tabIndex: -1});
  const describe = bad => { bad ? text.setAttribute('aria-describedby', textErr.id) : text.removeAttribute('aria-describedby'); bad ? text.setAttribute('aria-invalid', 'true') : text.removeAttribute('aria-invalid'); };
  const general = h('input', {type: 'file', multiple: true, hidden: true, accept: o.accept ?? ''}), images = h('input', {type: 'file', multiple: true, hidden: true, accept: 'image/*'});
  const addBtn = iconBtn('x3-quiet x3-round', 'add', t => t('Add attachment')); addBtn.setAttribute('aria-haspopup', 'menu');
  const send = iconBtn('x3-primary x3-round x3fb-send', 'forward', t => t('Send feedback')); send.type = 'submit';
  send.setAttribute('aria-keyshortcuts', ariaKeys('Mod+Enter'));
  const attErr = h('p', {className: 'x3fb-err', role: 'alert', id: `${id}-ae`, tabIndex: -1});
  const list = h('ul', {className: 'x3fb-files', role: 'list'});
  const formErr = h('p', {className: 'x3fb-err', role: 'alert', id: `${id}-fe`, tabIndex: -1});
  const form = h('form', {noValidate: true}, h('div', {className: 'x3fb-top'}, kinds, more), formErr, list, attErr, h('div', {className: 'x3fb-box'}, addBtn, text, send), textErr, general, images);
  const okTitle = L(h('h2', {id: `${id}-ok`, tabIndex: -1}), t => t('Thank you for the feedback.')), okText = L(h('p'), t => t('Your feedback has been sent.'));
  if (o.successMessage) okText.textContent = String(typeof o.successMessage === 'function' ? o.successMessage(doc.body) : o.successMessage);
  const kept = h('p', {hidden: true});
  const done = L(btn('x3-primary'), t => t('Done'));
  const ok = h('div', {className: 'x3fb-ok', hidden: true}, okTitle, okText, kept, done);
  const popLive = h('p', {className: 'x3-sr-only', role: 'status'});
  const menu = h('x3-menu');
  pop.append(head, form, ok, popLive, menu);
  const hasPickers = o.attachments !== false;
  const showForm = () => { ok.hidden = true; kept.hidden = true; form.hidden = false; pop.setAttribute('aria-labelledby', title.id); };
  const showOk = () => { form.hidden = true; ok.hidden = false; pop.setAttribute('aria-labelledby', okTitle.id); };
  showForm();

  // ---- state
  const entries = []; // {file, kind, src: 'capture' | 'pick', url, li}
  let opener = null, anchor = null, why = '', round = false, unsaid = null, busy = false, hold = null, shooting = false, selected = null, op = null, shotSeq = 0, wasFull = false, docLive = null, type = null;
  const labelsRun = () => labels.forEach(f => f());
  const offI18n = ui.i18n.watch(pop, labelsRun);
  /** A polite announcement: in the toolbar while it is up, else in the open composer, else on the page. */
  const say = (f, page) => {
    const el = !page && hold && live ? live : !page && pop.open ? popLive : (docLive ??= doc.body.appendChild(h('p', {className: 'x3-sr-only', role: 'status'})));
    el.textContent = ''; el.textContent = T(f);
  };
  const setErr = (el, f) => { el.textContent = f ? (typeof f === 'string' ? f : T(f)) : ''; };
  const sheetMode = () => pop.presentation === 'sheet' && pop.open;
  /** The kind: its chip is pressed and the box shows its placeholder (the neutral one without a kind). */
  function pickType(v) {
    type = types.some(k => k.value === v) ? v : null;
    chips.forEach((c, i) => c.setAttribute('aria-pressed', String(types[i].value === type)));
    labelsRun();
  }
  labels.push(() => {
    const k = types.find(x => x.value === type);
    text.placeholder = k?.placeholder ? (typeof k.placeholder === 'function' ? T(k.placeholder) : String(k.placeholder)) : T(t => t('Write your feedback…'));
  });
  pickType(fallbackType);
  const paint = () => { // what depends on busy, capture and draft state
    for (const b of [addBtn, ...chips]) b.setAttribute('aria-disabled', String(busy)); // not `disabled`: the focused button keeps focus
    addBtn.hidden = !choices().length && !(sheetMode() && hasContent());
    more.hidden = !hasContent();
    text.readOnly = busy;
    form.setAttribute('aria-busy', String(busy));
    if (busy) send.setAttribute('aria-busy', 'true'); else send.removeAttribute('aria-busy');
    send.setAttribute('aria-disabled', String(busy || !text.value.trim()));
    // a sheet holding a draft stays in front of the person: a press on its scrim does not close it (Escape, Back and the grip do)
    pop.toggleAttribute('data-x3-keep-open', sheetMode() && hasContent());
    labelsRun();
  };
  /** The box grows with its text where `field-sizing` is missing (it caps itself with its CSS maximum, then scrolls). */
  const sized = win.CSS?.supports?.('field-sizing', 'content');
  const grow = () => { if (!sized && pop.open) { text.style.blockSize = 'auto'; text.style.blockSize = `${text.scrollHeight}px`; } };
  const full = () => entries.length >= maxFiles;

  // ---- the (+) choices and the ⋯ menu
  const choices = () => [
    !captureOff && {label: T(t => t('Capture app view')), icon: 'cast', run: startSession},
    // a phone (the compact viewport, as the sheet) picks a photo; elsewhere an image is just a file
    hasPickers && ui.env().compact && {label: T(t => t('Photo')), icon: 'image', run: () => images.click()},
    hasPickers && (!ui.env().compact || o.accept) && {label: T(t => t('File')), icon: 'file', run: () => general.click()},
  ].filter(Boolean);
  const discardItem = () => ({label: T(t => t('Discard draft')), icon: 'delete', run: discard});
  /** Open `items` as a menu from `from`, or run a lone choice at once. A second press closes it. */
  function openMenu(from, items) {
    if (busy) return;
    if (menu.open) { const was = menu.anchor; menu.hide(); if (was === from) return; }
    if (items.length === 1 && from === addBtn) return items[0].run();
    fillMenu(menu, items);
    menu.setAttribute('label', from.getAttribute('aria-label'));
    from.setAttribute('aria-expanded', 'true');
    menu.addEventListener('x3-close', () => from.setAttribute('aria-expanded', 'false'), {once: true});
    menu.show(from);
  }
  addBtn.addEventListener('click', () => openMenu(addBtn, [...choices(), ...(sheetMode() && hasContent() ? ['-', discardItem()] : [])]));
  more.addEventListener('click', () => openMenu(more, [discardItem()]));

  function revoke(e) { if (e.url) win.URL.revokeObjectURL(e.url); }
  function drop(e, byUser = true) {
    const at = entries.indexOf(e);
    if (at < 0) return;
    const next = (e.li.nextElementSibling ?? e.li.previousElementSibling)?.querySelector('button') ?? text;
    entries.splice(at, 1);
    revoke(e); e.li.remove();
    if (selected === e) selected = null;
    setErr(attErr, '');
    say(t => t('{name} removed.', {name: e.name}));
    changed(true);
    if (byUser && !hold) focusTo(next.isConnected ? next : text);
    barUpdate();
  }
  function addEntry(file, src, label, id) {
    const name = label || file.name || T(t => t(src === 'capture' ? 'App screenshot' : 'Attachment'));
    const e = {id: id ?? win.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`, file, kind: src === 'file' ? 'file' : 'screenshot', src, name, url: null};
    const preview = file instanceof win.Blob && file.type.startsWith('image/') ? (e.url = win.URL.createObjectURL(file)) : null;
    const rm = h('button', {type: 'button', className: 'x3fb-x'}, icon('close'));
    rm.setAttribute('aria-label', T(t => t('Remove {name}', {name})));
    e.li = h('li', {className: 'x3fb-file', title: name}, preview ? h('img', {src: preview, alt: name}) : h('span', {}, icon('file'), h('span', {textContent: name})), rm);
    rm.addEventListener('click', () => { if (!busy) drop(e); });
    entries.push(e); list.append(e.li);
    return e;
  }
  const isImage = f => String(f.type).startsWith('image/');
  /** Add what fits (the first files; the rest are named), say the first problem, keep the draft. `label` names a capture. */
  function stage(files, src, label) {
    let problem = null, rejected = 0;
    const over = [], big = [], added = [];
    for (const file of files) {
      if (!file) continue;
      if (src === 'shot' && !isImage(file)) { rejected++; problem ??= t => t('{name} is not an image. Add it as a file instead.', {name: file.name || ''}); continue; }
      if (file.size > maxBytes) { rejected++; big.push(file.name || T(t => t('Attachment'))); continue; }
      if (full()) { rejected++; over.push(file.name || T(t => t('Attachment'))); continue; }
      added.push(addEntry(file, src, label).name);
    }
    const names = a => a.slice(0, 3).join(', ') + (a.length > 3 ? ` +${num(a.length - 3)}` : '');
    if (big.length && (over.length || big.length > 1)) { // every reason for this pick, grouped, in one message
      problem = t => `${t('Too large: {names}.', {names: names(big)})}${over.length ? ` ${t('Over the {#}-file limit: {names}.', {names: names(over), count: maxFiles})}` : ''}`;
    } else if (big.length) problem = t => t('{name} is too large (the limit is {size}).', {name: big[0], size: sizeText(maxBytes)});
    else if (over.length) problem = t => t('Not added: {names}, over the limit of {#} files.', {names: names(over), count: maxFiles}).singular('Not added: {names}, over the limit of {#} file.');
    setErr(attErr, problem);
    barUpdate();
    if (added.length) { changed(true); list.lastElementChild?.scrollIntoView({block: 'nearest', inline: 'nearest'}); }
    return {added: added.length, rejected, names: added};
  }
  async function pick(input, src) {
    const chosen = [...input.files];
    input.value = '';
    if (!chosen.length || busy) return;
    busy = true; paint(); setErr(attErr, '');
    const c = op = new AbortController();
    life.addEventListener('abort', () => c.abort(), {once: true});
    try {
      const prepared = o.attach ? await o.attach(chosen, {signal: c.signal}) : chosen;
      if (!c.signal.aborted) {
        const r = stage(prepared ?? chosen, src), names = r.names.join(', ');
        if (r.added) say(t => t('Added: {names}.', {names}));
      }
    } catch (e) {
      if (!c.signal.aborted) setErr(attErr, e?.message || (t => t('Could not attach those files.')));
    } finally {
      if (op === c) op = null;
      if (!c.signal.aborted) { busy = false; paint(); if (pop.open && !pop.contains(deepActive(doc))) focusTo(addBtn); }
    }
  }
  general.addEventListener('change', () => pick(general, 'file'));
  images.addEventListener('change', () => pick(images, 'shot'));

  const clearUi = () => {
    for (const e of entries.splice(0)) { revoke(e); e.li.remove(); }
    text.value = '';
    pickType(fallbackType);
    for (const el of [textErr, attErr, formErr]) setErr(el, '');
    describe(false);
    selected = null; shotSeq = 0;
    barUpdate();
  };
  // ---- the draft: kept on this device (IndexedDB, else memory) until it is sent or discarded; with `account`, one per account
  const draftName = (c = o.account, a = c?.hasValue?.() !== false ? c?.getValue() : null) => `x3:v1:app:${ui.app}:feedback${a == null ? '' : `:account:${a}`}`;
  let name = draftName(), store = createDraftStore(win, name), gate = null; // gate: the earlier accounts' last writes
  // another account: what the form shows is saved for the last one, the form empties, then shows the new account's draft.
  // The empty form can be edited before that draft has loaded: those edits are kept, after what the account had stored.
  const offAccount = o.account?.onDirty(() => queueMicrotask(async () => {
    if (life.aborted || draftName() === name) return;
    flush();
    gate = Promise.all([gate, store.close()]);
    const st = store = createDraftStore(win, name = draftName());
    applyDraft(null);
    const from = edits;
    await gate;
    let d = await st.load(), e = edits !== from && snapshot();
    if (st !== store || life.aborted || e && !d) return; // edited, nothing stored: the form is the draft, its pending write saves it
    if (e) d = {...d, message: [d.message, e.message].filter(m => m?.trim()).join('\n\n'), attachments: [...d.attachments ?? [], ...e.attachments]};
    applyDraft(d);
    e && changed(true);
  }));
  let seen = null, timer = 0, dirty = false, edits = 0; // `seen`: the `updated` of the draft this form shows; `edits`: counts changes
  let saving = Promise.resolve();
  const hasContent = () => !!(text.value.trim() || entries.length);
  const snapshot = () => ({type, message: text.value, attachments: entries.map(e => ({id: e.id, kind: e.kind, file: e.file, name: e.name, src: e.src})), updated: Date.now()});
  function flush() {
    win.clearTimeout(timer); timer = 0;
    if (!dirty) return saving;
    dirty = false;
    if (!hasContent()) { seen = null; return saving = store.clear(); }
    const d = snapshot();
    seen = d.updated;
    return saving = store.save(d);
  }
  /** The draft changed: text and kind are written after a pause, attachments at once. */
  function changed(now) {
    paint();
    dirty = true; edits++;
    win.clearTimeout(timer);
    if (now) flush(); else timer = win.setTimeout(flush, 400);
  }
  /**
   * A send went through: the stored draft (another tab may have changed it) loses what the report carried and nothing else,
   * and the form shows what is left. Returns how many attachments stayed.
   */
  async function settle(sent, sentText, st) {
    const mine = () => st === store; // false: the account changed during the send, and the new one's draft shows
    if (mine()) { win.clearTimeout(timer); timer = 0; dirty = false; }
    const d = await st.reconcile(sent.map(e => e.id), sentText, fallbackType);
    if (!mine()) { st.close(); return 0; }
    applyDraft(d);
    return d?.attachments?.length ?? 0;
  }
  const reset = () => { win.clearTimeout(timer); timer = 0; dirty = false; clearUi(); seen = null; paint(); return store.clear(); };
  /** Make the form show draft `d` (null: an empty form). */
  function applyDraft(d) {
    clearUi();
    seen = d?.updated ?? null;
    if (d) {
      pickType(d.type);
      text.value = d.message ?? '';
      for (const a of d.attachments ?? []) if (a?.file) addEntry(a.file, a.src ?? (a.kind === 'file' ? 'file' : 'shot'), a.name, a.id);
    }
    paint(); grow();
    barUpdate();
  }
  /** Show the stored draft if it is not the one this form shows (another tab, or the first load). */
  async function sync() {
    await flush(); await gate;
    const st = store, d = await st.load();
    if ((d?.updated ?? null) === seen || busy || st !== store) return;
    applyDraft(d);
  }
  const ready = sync();
  const onFocus = () => { if (!hold && !shooting) sync(); };
  win.addEventListener('focus', onFocus);
  async function discard() {
    if (busy) return;
    if (hasContent() && !(await ui.confirm({title: T(t => t('Discard this draft?')), body: T(t => t('The message and attachments are deleted from this device.')), confirm: T(t => t('Discard')), danger: true}))) return;
    reset();
    if (pop.open) focusTo(text);
  }
  const context = () => (typeof o.context === 'function' ? o.context() : o.context) ?? {
    url: win.location.href, title: doc.title, lang: doc.documentElement.lang || undefined,
    viewport: {width: win.innerWidth, height: win.innerHeight, pixelRatio: win.devicePixelRatio}, time: new Date().toISOString(),
  };

  let acking = false, noticed = null; // noticed: this session's acceptance (the stored one wins)
  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (busy) return;
    const message = text.value.trim();
    setErr(formErr, '');
    if (!message) {
      setErr(textErr, t => t('Please describe your feedback.'));
      describe(true);
      return focusTo(text);
    }
    describe(false); setErr(textErr, '');
    if (o.notice) { // the app's notice is accepted once, before the first send; declined, the draft stays and nothing is sent
      if (acking) return;
      acking = true;
      try { if (!(await ui.acknowledge(NOTICE, {...o.notice, onDecide: d => { if (d.accepted) noticed = d; o.notice.onDecide?.(d); }}))) return; } finally { acking = false; }
      if (busy || life.aborted) return;
    }
    const c = op = new AbortController();
    life.addEventListener('abort', () => c.abort(), {once: true});
    busy = true; paint();
    say(t => t('Sending…'));
    changed(true); // the draft is on disk before the attempt
    const sent = entries.slice(), sentText = text.value, st = store;
    try {
      const ack = o.notice && (ui.prefs.cell(`ack.${NOTICE}`).getValue() ?? noticed), ctx = context();
      await o.submit({type, message, attachments: sent.map(x => ({kind: x.kind, file: x.file})), context: ack ? {...ctx, notice: {id: NOTICE, version: ack.version, hash: ack.hash}} : ctx}, {signal: c.signal});
      if (c.signal.aborted) return;
      const n = await settle(sent, sentText, st);
      if (c.signal.aborted) return;
      busy = false;
      const onlyShots = n && entries.every(x => x.kind === 'screenshot');
      const keptText = n ? T(onlyShots ? t => t('{#} screenshots kept for your next report.', {count: n}).singular('{#} screenshot kept for your next report.') : t => t('{#} attachments kept for your next report.', {count: n}).singular('{#} attachment kept for your next report.')) : '';
      paint();
      if (o.toast) {
        if (pop.open) { why = 'sent'; pop.hide(); }
        unsay(); o.toast.show(`${T(t => t('Thanks, your feedback was sent.'))}${keptText && ` ${keptText}`}`, {kind: 'success'});
      } else {
        kept.textContent = keptText; kept.hidden = !n;
        showOk(); // closed meanwhile (Escape, a press outside): the result still arrives, in the composer
        pop.open ? focusTo(okTitle, {quiet: true}) : show(okTitle);
      }
    } catch (err) {
      if (c.signal.aborted) return;
      busy = false; paint();
      setErr(formErr, err?.message ? t => t('Could not send feedback: {reason}. Your draft is still here.', {reason: String(err.message).replace(/[.\s]+$/, '')}) : t => t('Could not send feedback. Your draft is still here.'));
      pop.open || hold ? focusTo(formErr, {quiet: true}) : show(formErr);
    } finally {
      if (op === c) op = null;
    }
  });
  // Mod+Enter sends; Enter alone is a new line (feedback runs to several lines)
  text.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); form.requestSubmit(); } });
  text.addEventListener('input', () => { changed(false); grow(); if (textErr.textContent) { setErr(textErr, ''); describe(false); } });
  done.addEventListener('click', () => { why = 'done'; pop.hide(); });
  const unsay = () => { const f = unsaid; unsaid = null; typeof f === 'function' && f(); };
  /** The composer is really closing: focus goes back to its anchor, else to what opened it, even when a capture session came between. */
  function giveBack() {
    const back = anchor ?? opener; opener = null; round = false;
    if (back) restoreFocus(doc, back, n => n === doc.body || pop.contains(n));
  }
  pop.addEventListener('beforetoggle', e => { if (e.newState === 'closed' && why !== 'capture') giveBack(); });
  pop.addEventListener('x3-close', e => { // closing with something in the draft says it was kept
    if (e.target !== pop) return;
    if (life.aborted || busy || hold || ['capture', 'sent', 'done'].includes(why) || !hasContent()) return;
    o.toast ? (unsaid = o.toast.show(T(t => t('Draft saved.')))) : say(t => t('Draft saved.'));
  });

  // ---- the capture session
  let lease = null, bar = null, live = null, shutter, review, endBtn, gallery, big, tiles, barErr, limit, intro;
  function buildBar() {
    shutter = textBtn('x3-primary', 'cast', t => t('Capture'));
    const count = h('span', {className: 'x3fb-count'});
    review = btn('x3-secondary', icon('image'), count); review.setAttribute('aria-expanded', 'false');
    endBtn = textBtn('x3-secondary', null, t => t('Done'));
    const tb = h('div', {role: 'toolbar'}, shutter, review, endBtn);
    tb.setAttribute('aria-label', T(t => t('Screenshot session')));
    labels.push(() => tb.setAttribute('aria-label', T(t => t('Screenshot session'))));
    big = h('img', {className: 'x3fb-big', alt: ''}); tiles = h('div', {className: 'x3fb-tiles'});
    gallery = h('div', {className: 'x3fb-gal', hidden: true, id: `${id}-g`}, h('div', {className: 'x3fb-pv'}, big, tiles));
    review.setAttribute('aria-controls', gallery.id);
    live = h('p', {className: 'x3-sr-only', role: 'status'});
    barErr = h('p', {className: 'x3fb-err', role: 'alert'});
    limit = h('p', {className: 'x3fb-note'});
    intro = L(h('p', {className: 'x3fb-note'}), t => t('Use the app, then press Capture. Done returns to your report.'));
    intro.id = `${id}-in`; tb.setAttribute('aria-describedby', intro.id);
    bar = h('div', {className: 'x3fb-bar'}, gallery, barErr, limit, intro, tb, live);
    const parts = [shutter, review, endBtn];
    tb.addEventListener('keydown', e => {
      const seen = parts.map((b, i) => [b, i]).sort((a, b) => (+win.getComputedStyle(a[0]).order - +win.getComputedStyle(b[0]).order) || a[1] - b[1]).map(x => x[0]); // arrows follow what is on screen
      const at = seen.indexOf(doc.activeElement?.closest('button') ?? null), rtl = bar.matches(':dir(rtl)');
      const step = e.key === 'ArrowRight' ? (rtl ? -1 : 1) : e.key === 'ArrowLeft' ? (rtl ? 1 : -1) : e.key === 'Home' ? -9 : e.key === 'End' ? 9 : 0;
      if (!step || at < 0) return;
      e.preventDefault();
      const on = seen.filter(b => !b.disabled);
      on[Math.max(0, Math.min(on.length - 1, on.indexOf(seen[at]) + step))]?.focus();
    });
    tb.addEventListener('focusin', e => parts.forEach(b => { b.tabIndex = b === e.target.closest('button') ? 0 : -1; }));
    bar.addEventListener('keydown', e => {
      if (e.key !== 'Escape') return;
      e.preventDefault(); e.stopPropagation();
      gallery.hidden ? endSession() : collapse();
    });
    shutter.addEventListener('click', shoot);
    review.addEventListener('click', () => {
      gallery.hidden = !gallery.hidden; review.setAttribute('aria-expanded', String(!gallery.hidden)); barUpdate();
      if (!gallery.hidden) focusTo(selected?.tile?.view ?? review); // into the previews; the count (which toggles them) keeps its place on close
    });
    endBtn.addEventListener('click', () => endSession());
    labels.push(() => barUpdate());
  }
  const shots = () => entries.filter(e => e.src === 'capture');
  const collapse = () => { gallery.hidden = true; review.setAttribute('aria-expanded', 'false'); focusTo(review); };
  /** Where focus goes when the control it was on stops being usable: Capture while it works, else the count, else Done. */
  const fit = () => (!full() ? shutter : review.disabled ? endBtn : review);
  const limitText = t => t('Attachment limit reached ({n}). Remove a screenshot in the previews, or press Done.', {n: num(maxFiles)});
  function barUpdate() {
    if (!bar) return;
    const had = bar.contains(doc.activeElement), mine = shots(), isFull = full();
    if (!mine.length && !gallery.hidden) { gallery.hidden = true; review.setAttribute('aria-expanded', 'false'); }
    review.querySelector('.x3fb-count').textContent = num(mine.length);
    review.setAttribute('aria-label', T(t => t('{#} snapshots', {count: mine.length}).singular('{#} snapshot')));
    review.disabled = !mine.length;
    shutter.setAttribute('aria-disabled', String(shooting || isFull)); // not `disabled`: focus stays where the person is
    limit.textContent = isFull ? T(limitText) : '';
    if (isFull && !wasFull) say(limitText);
    wasFull = isFull;
    intro.hidden = !!mine.length;
    if (!gallery.hidden) {
      if (!mine.includes(selected)) selected = mine[0] ?? null;
      tiles.replaceChildren(...mine.map(e => {
        const name = e.name, view = h('button', {type: 'button'}, h('img', {src: e.url ?? '', alt: ''}), h('span', {textContent: name}));
        view.setAttribute('aria-label', T(t => t('View {name}', {name}))); view.setAttribute('aria-pressed', String(e === selected));
        view.addEventListener('click', () => { selected = e; barUpdate(); focusTo(e.tile?.view); });
        const rm = h('button', {type: 'button', className: 'x3fb-rm', disabled: shooting}, icon('close'));
        rm.setAttribute('aria-label', T(t => t('Remove {name}', {name})));
        rm.addEventListener('click', () => {
          const at = shots().indexOf(e);
          drop(e, false);
          const rest = shots();
          focusTo(rest.length ? rest[Math.min(at, rest.length - 1)].tile?.view : fit());
        });
        e.tile = {view, rm};
        return h('div', {className: 'x3fb-tile'}, view, rm);
      }));
      big.hidden = !selected?.url;
      selected?.url ? (big.src = selected.url) : big.removeAttribute('src');
    }
    const cur = doc.activeElement;
    if (had && (!bar.contains(cur) || cur.disabled || (cur === shutter && isFull))) focusTo(fit());
  }
  const frames = n => new Promise(r => { const f = () => (n-- > 0 ? win.requestAnimationFrame(f) : r()); f(); });
  async function shoot() {
    if (!hold || shooting || full()) return;
    const mine = hold, within = bar.contains(doc.activeElement);
    shooting = true; barErr.textContent = ''; barUpdate();
    doc.documentElement.setAttribute('data-x3fb-shot', '');
    try {
      await frames(2);
      await new Promise(r => win.setTimeout(r, 60));
      const n = shotSeq = Math.max(shotSeq, ...entries.map(e => +(/app-screenshot-(\d+)\.png$/.exec(e.file.name)?.[1] ?? 0))) + 1; // never reused within a draft
      const file = await session.capture({signal: mine.signal, name: `app-screenshot-${n}.png`});
      if (mine.signal.aborted || hold !== mine) return;
      const label = T(t => t('Screenshot {n}', {n: num(n)}));
      say(t => t('{name} added.', {name: label}));
      stage([file], 'capture', label); // at the limit this says why Capture stopped, replacing the line above
    } catch (err) {
      if (mine.signal.aborted || hold !== mine) return;
      if (err?.name === 'NotSupportedError' || err?.name === 'TypeError') captureOff = true;
      if (!shots().length) { // nothing taken: back to the form, with the reason beside the Capture button
        endSession(false);
        paint();
        setErr(attErr, captureOff ? t => t('Screen capture is not available in this browser. Add a screenshot you took instead.') : t => t('Screen capture did not start. Try again, or add a screenshot you took.'));
        return reopen(addBtn);
      }
      setErr(barErr, t => t('Capture failed. Try again, or press Done.'));
    } finally {
      doc.documentElement.removeAttribute('data-x3fb-shot');
      shooting = false;
      if (hold) { barUpdate(); if (within && bar.isConnected && !bar.contains(doc.activeElement)) focusTo(fit()); }
    }
  }
  // Android Back during a session steps back as Escape does: the previews close first, then the session ends (never the page)
  const bk = backStep(win, () => { gallery.hidden ? endSession() : collapse(); if (hold) bk.set(true); });
  life.addEventListener('abort', () => bk.dispose());
  /** Ask the browser straight away (inside the press), then step the form aside; a refusal leaves the form as it was. */
  async function startSession() {
    if (busy || hold || captureOff) return;
    setErr(attErr, '');
    if (full()) return setErr(attErr, t => t('Attachment limit reached ({n}). Remove one to capture more.', {n: num(maxFiles)}));
    const mine = hold = new AbortController();
    try {
      if (session.start) await session.start({signal: mine.signal}); // a session without `start` asks on its first capture
    } catch (err) {
      if (mine.signal.aborted || hold !== mine) return;
      hold = null; mine.abort(); session.stop?.();
      if (err?.name === 'NotSupportedError' || err?.name === 'TypeError') captureOff = true;
      paint();
      setErr(attErr, captureOff ? t => t('Screen capture is not available in this browser. Add a screenshot you took instead.') : t => t('Screen capture did not start. Try again, or add a screenshot you took.'));
      return pop.open ? focusTo(addBtn) : reopen(addBtn);
    }
    if (mine.signal.aborted || hold !== mine) return;
    if (!bar) buildBar();
    round = true;
    why = 'capture'; pop.hide();
    lease = overlay(ui).lease({label: 'feedback capture'});
    lease.root.append(bar);
    bk.set(true);
    barErr.textContent = ''; live.textContent = ''; wasFull = full();
    barUpdate();
    focusTo(shutter);
    say(t => t('Capturing: use the app, then press Capture.'), true);
  }
  function endSession(restore = true) {
    if (!hold) return;
    const was = hold;
    hold = null; bk.set(false);
    was.abort();
    session?.stop?.();
    bar?.remove();
    lease?.release(); lease = null;
    doc.documentElement.removeAttribute('data-x3fb-shot');
    if (restore) {
      reopen(text);
      const n = entries.filter(e => e.kind === 'screenshot').length;
      say(n ? t => t('Back to your report, {#} screenshots attached.', {count: n}).singular('Back to your report, {#} screenshot attached.') : t => t('Back to your report.'));
    }
  }
  function reopen(focus) {
    if (life.aborted) return;
    show(focus);
  }

  /** Where an anchored composer opens: toward the larger side of the screen, its edge lined up with the anchor's nearer side. */
  const placementFor = a => {
    const r = a.getBoundingClientRect(), rtl = win.getComputedStyle(a).direction === 'rtl';
    return `${r.top + r.height / 2 > win.innerHeight / 2 ? 'top' : 'bottom'}-${(r.left + r.width / 2 > win.innerWidth / 2) !== rtl ? 'end' : 'start'}`;
  };
  const usable = a => !!a?.isConnected && a.checkVisibility?.() !== false && a.getBoundingClientRect().width > 0;
  /** Open the composer; focus goes to `focus` (default: the box, or the thanks when it is showing). */
  function show(focus) {
    if (pop.open) return;
    unsay(); // a lingering "Draft saved." would sit over the composer
    const ae = deepActive(doc);
    if (ae && ae !== doc.body && !bar?.contains(ae) && !pop.contains(ae)) opener = ae; // kept across a capture session, which removes the toolbar button
    else if (!round) opener = null;
    const host = ui.layers.topModal?.container ?? doc.body;
    if (pop.parentNode !== host) host.append(pop);
    why = '';
    const env = ui.env(), sheet = env.compact || env.touch, at = !sheet && usable(anchor) ? anchor : null; // a phone, or touch mode: a sheet, as menus and selects
    pop.setAttribute('presentation', sheet ? 'sheet' : 'popover');
    if (at) pop.setAttribute('placement', placementFor(at));
    const target = focus ?? (form.hidden ? okTitle : text), go = () => focusTo(target, {preventScroll: true, quiet: !focus && form.hidden});
    pop.opened = () => { if (!pop.contains(deepActive(doc))) go(); }; // a sheet would otherwise take focus itself
    pop.show(at);
    paint(); grow();
    go();
  }
  paint();

  return {
    async open(at) {
      await ready;
      if (life.aborted) return;
      if (hold) { if (bar?.isConnected) focusTo(fit()); return; } // during a session the shortcut goes to the toolbar
      await sync();
      if (!pop.open) anchor = at ?? null;
      if (ok.hidden === false && !busy && !pop.open) showForm();
      show();
    },
    /** Append files to the draft (the first ones that fit), then open the composer unless a capture session is running. */
    async addToDraft(files, {kind = 'screenshot'} = {}) {
      await ready;
      if (life.aborted) return {added: 0, rejected: 0};
      await sync();
      const r = stage([...files], kind === 'file' ? 'file' : 'shot');
      await flush();
      if (!hold) {
        if (!ok.hidden) showForm();
        show(text);
        list.lastElementChild?.scrollIntoView({block: 'nearest', inline: 'nearest'});
      }
      return {added: r.added, rejected: r.rejected};
    },
    /** Whether the draft is kept in IndexedDB (false: in memory until the page closes). */
    get persistent() { return store.persistent; },
    close() { if (hold) { endSession(false); giveBack(); } if (pop.open) { why = ''; pop.hide(); } },
    get isOpen() { return pop.open || !!hold; },
    get surface() { return pop; },
    get capturing() { return !!hold; },
    dispose() {
      flush();
      ac.abort();
      win.removeEventListener('focus', onFocus);
      offAccount?.();
      hold && endSession(false);
      session?.stop?.();
      offI18n();
      for (const e of entries.splice(0)) revoke(e);
      pop.remove(); bar?.remove(); docLive?.remove();
      doc.documentElement.removeAttribute('data-x3fb-shot');
      doc.adoptedStyleSheets = doc.adoptedStyleSheets.filter(s => s !== css);
      store.close();
    },
  };
}

// the sheets (one copy per document)
const FEEDBACK_SHEET = /* @__PURE__ */ sheet(FEEDBACK_CSS);
