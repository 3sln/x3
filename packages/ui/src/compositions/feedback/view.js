// The feedback form (lazy: loaded when the form first opens): a dialog (a bottom sheet on small screens) with a
// kind, a message, attachments and, where the browser offers screen capture, a capture session. During a
// session the form closes (its draft stays in the DOM) and a compact toolbar floats over the app. See deck/feedback.md.
import {sheet} from '../../internal/driver.js';
import {createTabCaptureSession, supported} from '../capture/index.js';
import {ariaKeys, showKeys} from '../../core/keys-display.js';
import {deepActive, restoreFocus} from '../../core/popover.js';
import {createDraftStore} from './draft.js';

export const FEEDBACK_CSS = `
dialog.x3fb{inline-size:min(34rem,calc(100vw - 2rem));max-block-size:min(calc(100dvh - 1rem),calc(100dvh - var(--x3-keyboard-inset) - 1rem),calc(var(--x3-vv-height,100dvh) - 1rem))}
dialog.x3fb>.x3-grip{min-block-size:44px}
dialog.x3fb:not([data-presentation=sheet]){inset-block-end:var(--x3-keyboard-inset)}
dialog.x3fb[data-presentation=sheet]{inline-size:100%}
dialog.x3fb{--x3fb-pt:var(--x3-space-5)}
dialog.x3fb[data-presentation=sheet]{--x3fb-pt:var(--x3-space-4)}
dialog.x3fb[open]{display:flex;flex-direction:column;overflow:auto;padding-block:var(--x3fb-pt) 0}
.x3fb form{display:flex;flex-direction:column;gap:var(--x3-space-4);min-inline-size:0;flex:none}
.x3fb-body,.x3fb fieldset{display:grid;grid-template-columns:minmax(0,1fr);gap:var(--x3-space-4);min-inline-size:0}
.x3fb-body{flex:none;overflow-x:clip;container-type:inline-size}
.x3fb fieldset{border:0;padding:0;margin:0}
.x3fb-tail{display:grid;grid-template-columns:minmax(0,1fr);gap:var(--x3-space-3);flex:none;position:sticky;inset-block-end:0;z-index:2;background:var(--x3-surface-float);
  padding-block:var(--x3-space-2) var(--x3-space-5)}
dialog.x3fb[data-presentation=sheet] .x3fb-tail{padding-block-end:calc(var(--x3-space-4) + var(--x3-inset-bottom))}
.x3fb-ok{overflow:auto}
.x3fb :is(button,legend,label),.x3fb-bar button,.x3fb-type span{white-space:normal;overflow-wrap:break-word;max-inline-size:100%}
.x3fb-head{display:flex;align-items:center;justify-content:space-between;gap:var(--x3-space-3);flex:none}
.x3fb h2{font-size:var(--x3-text-lg);font-weight:var(--x3-weight-strong)}
.x3fb h2:focus{outline:none}
.x3fb legend,.x3fb-lab{font-size:var(--x3-text-sm);font-weight:var(--x3-weight-strong);color:var(--x3-fg-muted);padding:0}
.x3fb legend{margin-block-end:var(--x3-space-2)}
.x3fb-types{display:flex;flex-wrap:wrap;gap:var(--x3-space-2)}
.x3fb-type{position:relative;display:inline-flex}
.x3fb-type input{position:absolute;inset:0;margin:0;opacity:0;cursor:pointer}
.x3fb-type span{display:inline-flex;align-items:center;min-block-size:max(var(--x3-control-h),var(--x3-hit,0px));padding-inline:var(--x3-space-3);
  border:1px solid var(--x3-line-strong);border-radius:var(--x3-radius-full);font-size:var(--x3-control-text);background:var(--x3-surface-1);color:var(--x3-fg)}
.x3fb-type input:checked+span{background:var(--x3-accent-soft);color:var(--x3-accent-soft-ink);border-color:var(--x3-accent);font-weight:var(--x3-weight-strong)}
.x3fb-type input:focus-visible+span{outline:var(--x3-focus-width) solid var(--x3-focus);outline-offset:var(--x3-focus-offset)}
.x3fb-field{display:flex;flex-direction:column;gap:var(--x3-space-2)}
.x3fb-field>*{min-inline-size:0}
.x3fb-field>label.x3fb-lab{position:sticky;inset-block-start:calc(-1 * var(--x3fb-pt));z-index:1;background:var(--x3-surface-float)}
.x3fb textarea{inline-size:100%;block-size:min(calc(5lh + 1em),calc(var(--x3-vv-height,100dvh) * .3));min-block-size:calc(2lh + 1em)}
.x3fb [aria-invalid=true]{border-color:var(--x3-danger)}
.x3fb-err{color:var(--x3-danger-text);font-size:var(--x3-text-sm);overflow-wrap:anywhere}
.x3fb-err:empty,.x3fb-hint:empty{display:none}
.x3fb-err:focus{outline:none}
.x3fb-add{display:grid;grid-template-columns:minmax(0,1fr);align-items:start;gap:var(--x3-space-3) var(--x3-space-4)}
@container (min-width:28rem){.x3fb-add{grid-auto-flow:column;grid-auto-columns:minmax(0,1fr)}}
.x3fb-opt{display:grid;grid-template-columns:minmax(0,1fr);gap:var(--x3-space-1);justify-items:stretch;min-inline-size:0;max-inline-size:100%}
.x3fb-opt>button{inline-size:100%}
.x3fb-opt>.x3fb-hint{justify-self:start}
.x3fb-opt[hidden]{display:none}
.x3fb-help{color:var(--x3-fg);font-size:var(--x3-text-sm)}
.x3fb kbd{margin-inline-start:var(--x3-space-2)}
@media (hover:none),(pointer:coarse),(max-width:40rem){.x3fb kbd{display:none}}
.x3fb-hint,.x3fb-note,.x3fb-size{color:var(--x3-fg-muted);font-size:var(--x3-text-sm)}
.x3fb-files{display:grid;gap:var(--x3-space-2)}
.x3fb-files:empty{display:none}
.x3fb-file{display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:center;gap:var(--x3-space-3);padding:var(--x3-space-1) var(--x3-space-1) var(--x3-space-1) var(--x3-space-2);
  border:1px solid var(--x3-line);border-radius:var(--x3-radius-2)}
.x3fb-thumb{inline-size:2.5rem;block-size:2.5rem;border-radius:var(--x3-radius-1);object-fit:cover;background:var(--x3-surface-2);display:grid;place-items:center;color:var(--x3-fg-muted)}
.x3fb-name{display:grid;min-inline-size:0;font-size:var(--x3-text-sm)}
.x3fb-name b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:var(--x3-weight-regular)}
.x3fb-foot{display:flex;flex-wrap:wrap;gap:var(--x3-space-2);justify-content:flex-end}
.x3fb-foot>*{flex:0 1 max-content}
.x3fb-discard{justify-self:start}
dialog[data-presentation=sheet] .x3fb-foot>*{flex:1 1 max-content}
@media (max-height:32rem){
  dialog.x3fb,dialog.x3fb[data-presentation=sheet]{--x3fb-pt:var(--x3-space-2);padding:var(--x3fb-pt) var(--x3-space-3) 0;max-block-size:min(calc(100dvh - var(--x3-keyboard-inset) - .5rem),calc(var(--x3-vv-height,100dvh) - .5rem))}
  dialog.x3fb>.x3-grip{min-block-size:16px;margin-block-end:0;margin-inline:calc(-1 * var(--x3-space-3))}
  .x3fb form,.x3fb-tail{gap:var(--x3-space-1)}
  dialog.x3fb .x3fb-tail,dialog.x3fb[data-presentation=sheet] .x3fb-tail{padding-block-end:var(--x3-space-2)}
}
.x3fb-ok{display:grid;gap:var(--x3-space-3)}
.x3fb-ok p{color:var(--x3-fg-muted)}
.x3fb [aria-disabled=true],.x3fb-bar [aria-disabled=true]{opacity:.6;cursor:default}
.x3fb form[aria-busy=true] [aria-disabled=true]{cursor:progress}

.x3fb-bar{position:fixed;inset-block:auto calc(var(--x3-space-4) + var(--x3-reserve-bottom) + var(--x3-keyboard-inset));inset-inline:auto var(--x3-space-4);margin:0;
  inline-size:max-content;max-inline-size:calc(100vw - 2 * var(--x3-space-4));max-block-size:calc(var(--x3-vv-height,100dvh) - 2 * var(--x3-space-4) - var(--x3-reserve-bottom));
  padding:var(--x3-space-2);border:0;overflow:visible;
  color:var(--x3-fg);background:var(--x3-surface-float);border-radius:var(--x3-radius-float);box-shadow:var(--x3-elevation-float),0 0 0 1px var(--x3-line);
  display:none;gap:var(--x3-space-2);flex-direction:column;font-size:var(--x3-text-sm)}
.x3fb-bar:popover-open{display:flex}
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
:root[data-x3fb-shot] :is(.x3fb-bar,dialog.x3fb,x3ui-toasts,x3ui-popover,x3ui-menu,x3ui-tooltip){visibility:hidden!important}
:root[data-x3fb-shot] x3ui-nook-frame::part(handle){visibility:hidden!important}
@media (forced-colors:active){
  .x3fb-type input:checked+span{background:Highlight;color:HighlightText;border-color:Highlight;forced-color-adjust:none}
  .x3fb-bar{border:1px solid CanvasText;background:Canvas}
  .x3fb-tile>button[aria-pressed=true]{border-color:Highlight}
  .x3fb .x3-primary,.x3fb-bar .x3-primary{background:Highlight;color:HighlightText;border:2px solid ButtonText;forced-color-adjust:none}
}
`;

const TYPES = [['bug', 'Bug report'], ['ui', 'UI / usability'], ['feature', 'Feature request'], ['other', 'Other']];
let uid = 0;

export function mount(ui, o, api) {
  const {doc, win} = ui;
  const id = `x3fb-${++uid}`, css = sheet(ui, FEEDBACK_CSS);
  doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, css];
  const ac = new AbortController(), life = ac.signal;
  const maxFiles = o.maxFiles ?? 5, maxBytes = o.maxFileBytes ?? 10 * 1024 * 1024;
  const session = o.capture === false ? null : o.capture ?? (supported(win) ? createTabCaptureSession({window: win}) : null);
  let captureOff = !session; // set for good when the browser reports it has no capture
  const labels = [];
  const T = f => String(ui.i18n.text(doc.body, f, 'x3ui.feedback'));
  /** Set `el`'s text (or an attribute) from a translation, kept current when a catalogue arrives. */
  const L = (el, f, attr) => { labels.push(() => { const v = T(f); attr ? el.setAttribute(attr, v) : (el.textContent = v); }); labels.at(-1)(); return el; };
  const h = (tag, props = {}, ...kids) => {
    const el = doc.createElement(tag);
    for (const [k, v] of Object.entries(props)) if (v != null) (k in el && !k.startsWith('aria') ? (el[k] = v) : el.setAttribute(k, v));
    el.append(...kids);
    return el;
  };
  const icon = key => h('x3ui-icon', {key});
  const btn = (cls, ...kids) => h('button', {type: 'button', className: cls}, ...kids);
  const iconBtn = (cls, key, f) => L(btn(cls, icon(key)), f, 'aria-label');
  const textBtn = (cls, key, f) => { const s = h('span'); L(s, f); return btn(cls, ...(key ? [icon(key)] : []), s); };
  const num = n => ui.i18n.number(doc.body, n);
  const sizeText = n => (n >= 1048576 ? `${num(Math.round(n / 104857.6) / 10)} MB` : n >= 1024 ? `${num(Math.round(n / 1024))} KB` : `${num(n)} B`);

  // ---- the form
  const dlg = h('dialog', {className: 'x3fb', id});
  dlg.setAttribute('aria-labelledby', `${id}-t`);
  const title = L(h('h2', {id: `${id}-t`, tabIndex: -1}), t => t('Send feedback'));
  const closeX = iconBtn('x3-quiet', 'close', t => t('Close')); closeX.dataset.close = '';
  const types = o.types ?? TYPES.map(([value, label]) => ({value, label: tr => tr(label)}));
  const radios = types.map((t, i) => {
    const r = h('input', {type: 'radio', name: `${id}-type`, value: t.value, checked: i === 0}), s = h('span');
    typeof t.label === 'function' || TYPES.some(x => x[1] === t.label) ? L(s, typeof t.label === 'function' ? t.label : tr => tr(t.label)) : (s.textContent = t.label);
    return h('label', {className: 'x3fb-type'}, r, s);
  });
  const kinds = h('fieldset', {}, L(h('legend'), t => t('What kind of feedback?')), h('div', {className: 'x3fb-types'}, ...radios));
  const text = h('textarea', {name: 'message', required: true, rows: 5, id: `${id}-m`});
  const textErr = h('p', {className: 'x3fb-err', id: `${id}-me`, role: 'alert'});
  const help = L(h('p', {className: 'x3fb-help', id: `${id}-mh`}), t => t('What happened, and what did you expect?'));
  const describe = bad => { text.setAttribute('aria-describedby', bad ? `${help.id} ${textErr.id}` : help.id); bad ? text.setAttribute('aria-invalid', 'true') : text.removeAttribute('aria-invalid'); };
  describe(false);
  const field = h('div', {className: 'x3fb-field'}, L(h('label', {htmlFor: text.id, className: 'x3fb-lab'}), t => t('Tell us more')), text, help, textErr);
  const general = h('input', {type: 'file', multiple: true, hidden: true, accept: o.accept ?? ''}), images = h('input', {type: 'file', multiple: true, hidden: true, accept: 'image/*'});
  const bCapture = textBtn('x3-secondary', 'cast', t => t('Capture app view')), bShot = textBtn('x3-secondary', 'image', t => t('Add screenshot')), bFiles = textBtn('x3-secondary', 'upload', t => t('Attach files'));
  const capErr = h('p', {className: 'x3fb-err', role: 'alert', id: `${id}-ce`});
  const hintShot = L(h('p', {className: 'x3fb-hint', id: `${id}-hs`}), t => t('Take a screenshot first, then add it here.'));
  const hintFiles = L(h('p', {className: 'x3fb-hint', id: `${id}-hf`}), t => t('Logs or other files.'));
  bShot.setAttribute('aria-describedby', hintShot.id); bFiles.setAttribute('aria-describedby', hintFiles.id);
  const optCapture = h('div', {className: 'x3fb-opt'}, bCapture), optShot = h('div', {className: 'x3fb-opt'}, bShot, hintShot), optFiles = h('div', {className: 'x3fb-opt'}, bFiles, hintFiles);
  const attErr = h('p', {className: 'x3fb-err', role: 'alert', id: `${id}-ae`});
  const list = h('ul', {className: 'x3fb-files', role: 'list'});
  const attachments = h('div', {className: 'x3fb-field'}, L(h('span', {className: 'x3fb-lab'}), t => t('Screenshots and files')),
    h('div', {className: 'x3fb-add'}, optCapture, optShot, optFiles, general, images), capErr, attErr, list);
  const note = L(h('p', {className: 'x3fb-note'}), t => t('Your message is sent with this page’s address and title, your language, the window size and the time. Screenshots and files are sent only when you press Send.'));
  const discard = L(btn('x3-secondary x3fb-discard'), t => t('Discard draft')); discard.hidden = true;
  const set = h('fieldset', {}, kinds, field, attachments, note, discard);
  const formErr = h('p', {className: 'x3fb-err', role: 'alert', tabIndex: -1});
  const send = textBtn('x3-primary', null, t => t('Send feedback')); send.type = 'submit';
  send.setAttribute('aria-keyshortcuts', ariaKeys('Mod+Enter'));
  const sendKeys = h('kbd'); send.append(sendKeys);
  const cancel = L(btn('x3-secondary'), t => t('Cancel')); cancel.dataset.close = 'cancel';
  const form = h('form', {noValidate: true}, h('div', {className: 'x3fb-head'}, title, closeX), h('div', {className: 'x3fb-body'}, set),
    h('div', {className: 'x3fb-tail'}, formErr, h('div', {className: 'x3fb-foot'}, cancel, send)));
  const okTitle = L(h('h2', {id: `${id}-ok`, tabIndex: -1}), t => t('Thank you for the feedback.')), okText = L(h('p'), t => t('Your feedback has been sent.'));
  if (o.successMessage) okText.textContent = String(typeof o.successMessage === 'function' ? o.successMessage(doc.body) : o.successMessage);
  const kept = h('p', {className: 'x3fb-note', hidden: true});
  const again = L(btn('x3-secondary'), t => t('Send another')), done = L(btn('x3-primary'), t => t('Done')); done.dataset.close = 'done';
  const ok = h('div', {className: 'x3fb-ok', hidden: true}, okTitle, okText, kept, h('div', {className: 'x3fb-foot'}, again, done));
  const dlgLive = h('p', {className: 'x3-sr-only', role: 'status'});
  dlg.append(form, ok, dlgLive);
  const handle = () => ui.dialog(dlg);
  const tail = form.querySelector('.x3fb-tail'), msgLabel = field.firstChild;
  // the sticky footer and message label cover the scroller's edges: scrolling to the caret or a field keeps clear of them
  const pad = () => {
    dlg.style.setProperty('scroll-padding-block-end', `${tail.offsetHeight}px`);
    dlg.style.setProperty('scroll-padding-block-start', `${msgLabel.offsetHeight}px`);
  };
  const ro = win.ResizeObserver ? new win.ResizeObserver(pad) : null;
  ro?.observe(tail); ro?.observe(msgLabel);
  const hasPickers = o.attachments !== false;
  attachments.hidden = !hasPickers && captureOff;
  optShot.hidden = optFiles.hidden = !hasPickers;
  labels.push(() => { sendKeys.textContent = showKeys('Mod+Enter', dlg); });
  const showForm = () => { ok.hidden = true; kept.hidden = true; form.hidden = false; dlg.setAttribute('aria-labelledby', title.id); };
  const showOk = () => { form.hidden = true; ok.hidden = false; dlg.setAttribute('aria-labelledby', okTitle.id); };

  // ---- state
  const entries = []; // {file, kind, src: 'capture' | 'pick', url, li}
  let opener = null, round = false, unsaid = null, busy = false, finished = false, hold = null, shooting = false, selected = null, op = null, shotSeq = 0, wasFull = false, docLive = null;
  const labelsRun = () => labels.forEach(f => f());
  const offI18n = ui.i18n.watch(dlg, labelsRun);
  /** A polite announcement: in the toolbar while it is up, else in the open form, else on the page. */
  const say = (f, page) => {
    const el = !page && hold && live ? live : !page && dlg.open ? dlgLive : (docLive ??= doc.body.appendChild(h('p', {className: 'x3-sr-only', role: 'status'})));
    el.textContent = ''; el.textContent = T(f);
  };
  const setErr = (el, f) => { el.textContent = f ? (typeof f === 'string' ? f : T(f)) : ''; };
  const paint = () => { // what depends on busy / capture state
    bCapture.hidden = captureOff;
    optCapture.hidden = captureOff;
    for (const b of [bCapture, bShot, bFiles]) b.setAttribute('aria-disabled', String(busy)); // not `disabled`: the focused button keeps focus
    text.readOnly = busy;
    form.setAttribute('aria-busy', String(busy));
    send.setAttribute('aria-disabled', String(busy));
    labelsRun();
  };
  const sendText = send.querySelector('span');
  labels.push(() => { sendText.textContent = T(busy ? t => t('Sending…') : t => t('Send feedback')); });
  const full = () => entries.length >= maxFiles;

  function revoke(e) { if (e.url) win.URL.revokeObjectURL(e.url); }
  function drop(e, byUser = true) {
    const at = entries.indexOf(e);
    if (at < 0) return;
    const next = (e.li.nextElementSibling ?? e.li.previousElementSibling)?.querySelector('button') ?? bShot;
    entries.splice(at, 1);
    revoke(e); e.li.remove();
    if (selected === e) selected = null;
    setErr(attErr, '');
    say(t => t('{name} removed.', {name: e.name}));
    changed(true);
    if (byUser && !hold) (next.isConnected ? next : bShot).focus();
    barUpdate();
  }
  function addEntry(file, src, label, id) {
    const name = label || file.name || T(t => t(src === 'capture' ? 'App screenshot' : 'Attachment'));
    const e = {id: id ?? win.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`, file, kind: src === 'file' ? 'file' : 'screenshot', src, name, url: null};
    const preview = file instanceof win.Blob && file.type.startsWith('image/') ? (e.url = win.URL.createObjectURL(file)) : null;
    const rm = h('button', {type: 'button', className: 'x3-quiet'}, icon('close'));
    rm.setAttribute('aria-label', T(t => t('Remove {name}', {name})));
    e.li = h('li', {className: 'x3fb-file'}, preview ? h('img', {className: 'x3fb-thumb', src: preview, alt: ''}) : h('span', {className: 'x3fb-thumb'}, icon('file')),
      h('span', {className: 'x3fb-name'}, h('b', {textContent: name}), h('span', {className: 'x3fb-size', textContent: file.size != null ? sizeText(file.size) : ''})), rm);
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
      if (src === 'shot' && !isImage(file)) { rejected++; problem ??= t => t('{name} is not an image. Use Attach files for other files.', {name: file.name || ''}); continue; }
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
    if (added.length) changed(true);
    return {added: added.length, rejected, names: added};
  }
  async function pick(input, src, opener) {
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
      if (!c.signal.aborted) { busy = false; paint(); if (dlg.open && !dlg.contains(doc.activeElement)) opener.focus(); }
    }
  }
  general.addEventListener('change', () => pick(general, 'file', bFiles));
  images.addEventListener('change', () => pick(images, 'shot', bShot));
  bFiles.addEventListener('click', () => { if (!busy) general.click(); });
  bShot.addEventListener('click', () => { if (!busy) images.click(); });

  const clearUi = () => {
    for (const e of entries.splice(0)) { revoke(e); e.li.remove(); }
    text.value = '';
    radios[0].firstChild.checked = true;
    for (const el of [textErr, capErr, attErr, formErr]) setErr(el, '');
    describe(false);
    selected = null; shotSeq = 0;
    barUpdate();
  };
  // ---- the draft: kept on this device (IndexedDB, else memory) until it is sent or discarded
  const store = createDraftStore(win, `x3ui:v1:app:${ui.app}:feedback`);
  let seen = null, timer = 0, dirty = false; // `seen`: the `updated` of the draft this form shows
  const hasContent = () => !!(text.value.trim() || entries.length);
  const snapshot = () => ({type: wantType(), message: text.value, attachments: entries.map(e => ({id: e.id, kind: e.kind, file: e.file, name: e.name, src: e.src})), updated: Date.now()});
  function flush() {
    win.clearTimeout(timer); timer = 0;
    if (!dirty) return Promise.resolve();
    dirty = false;
    if (!hasContent()) { seen = null; return store.clear(); }
    const d = snapshot();
    seen = d.updated;
    return store.save(d);
  }
  /** The draft changed: text and kind are written after a pause, attachments at once. */
  function changed(now) {
    discard.hidden = !hasContent();
    dirty = true;
    win.clearTimeout(timer);
    if (now) flush(); else timer = win.setTimeout(flush, 400);
  }
  /**
   * A send went through: the stored draft (another tab may have changed it) loses what the report carried and nothing else,
   * and the form shows what is left. Returns how many attachments stayed.
   */
  async function settle(sent, sentText) {
    win.clearTimeout(timer); timer = 0; dirty = false;
    const d = await store.reconcile(sent.map(e => e.id), sentText, types[0]?.value);
    applyDraft(d);
    return d?.attachments?.length ?? 0;
  }
  const reset = () => { win.clearTimeout(timer); timer = 0; dirty = false; clearUi(); seen = null; discard.hidden = true; return store.clear(); };
  /** Make the form show draft `d` (null: an empty form). */
  function applyDraft(d) {
    clearUi();
    seen = d?.updated ?? null;
    if (d) {
      const r = radios.find(x => x.firstChild.value === d.type); if (r) r.firstChild.checked = true;
      text.value = d.message ?? '';
      for (const a of d.attachments ?? []) if (a?.file) addEntry(a.file, a.src ?? (a.kind === 'file' ? 'file' : 'shot'), a.name, a.id);
    }
    discard.hidden = !hasContent();
    barUpdate();
  }
  /** Show the stored draft if it is not the one this form shows (another tab, or the first load). */
  async function sync() {
    await flush();
    const d = await store.load();
    if ((d?.updated ?? null) === seen || busy) return;
    applyDraft(d);
  }
  const ready = sync();
  const onFocus = () => { if (!hold && !shooting) sync(); };
  win.addEventListener('focus', onFocus);
  for (const r of radios) r.firstChild.addEventListener('change', () => changed(false));
  discard.addEventListener('click', async () => {
    if (busy) return;
    if (hasContent() && !(await ui.confirm({title: T(t => t('Discard this draft?')), body: T(t => t('The message and attachments are deleted from this device.')), confirm: T(t => t('Discard')), danger: true}))) return;
    reset();
    text.focus();
  });
  const wantType = () => radios.find(r => r.firstChild.checked)?.firstChild.value ?? types[0]?.value;
  const context = () => (typeof o.context === 'function' ? o.context() : o.context) ?? {
    url: win.location.href, title: doc.title, lang: doc.documentElement.lang || undefined,
    viewport: {width: win.innerWidth, height: win.innerHeight, pixelRatio: win.devicePixelRatio}, time: new Date().toISOString(),
  };

  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (busy) return;
    const message = text.value.trim();
    setErr(formErr, '');
    if (!message) {
      setErr(textErr, t => t('Please describe your feedback.'));
      describe(true);
      return text.focus();
    }
    describe(false); setErr(textErr, '');
    const c = op = new AbortController();
    life.addEventListener('abort', () => c.abort(), {once: true});
    busy = true; paint();
    say(t => t('Sending…'));
    changed(true); // the draft is on disk before the attempt
    const sent = entries.slice(), sentText = text.value;
    try {
      await o.submit({type: wantType(), message, attachments: sent.map(x => ({kind: x.kind, file: x.file})), context: context()}, {signal: c.signal});
      if (c.signal.aborted) return;
      const n = await settle(sent, sentText);
      if (c.signal.aborted) return;
      busy = false;
      const onlyShots = n && entries.every(x => x.kind === 'screenshot');
      const keptText = n ? T(onlyShots ? t => t('{#} screenshots kept for your next report.', {count: n}).singular('{#} screenshot kept for your next report.') : t => t('{#} attachments kept for your next report.', {count: n}).singular('{#} attachment kept for your next report.')) : '';
      paint();
      if (o.toast) {
        if (dlg.open) dlg.close('sent');
        unsay(); o.toast.show(`${T(t => t('Thanks, your feedback was sent.'))}${keptText && ` ${keptText}`}`, {kind: 'success'});
      } else {
        kept.textContent = keptText; kept.hidden = !n;
        showOk(); // closed meanwhile (Escape, Cancel): the result still arrives, in the form
        dlg.open ? okTitle.focus() : show(okTitle);
      }
    } catch (err) {
      if (c.signal.aborted) return;
      busy = false; paint();
      setErr(formErr, err?.message ? t => t('Could not send feedback: {reason}. Your draft is still here.', {reason: String(err.message).replace(/[.\s]+$/, '')}) : t => t('Could not send feedback. Your draft is still here.'));
      dlg.open || hold ? formErr.focus() : show(formErr);
    } finally {
      if (op === c) op = null;
    }
  });
  text.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); form.requestSubmit(); } });
  text.addEventListener('input', () => { changed(false); if (textErr.textContent) { setErr(textErr, ''); describe(false); } });
  again.addEventListener('click', () => { showForm(); text.focus(); });
  const unsay = () => { const f = unsaid; unsaid = null; typeof f === 'function' && f(); };
  /** The form is really closed: focus goes back to what opened it, even when a capture session came between. */
  function giveBack() {
    const back = opener; opener = null; round = false;
    if (back) restoreFocus(doc, back, n => n === doc.body || dlg.contains(n));
  }
  dlg.addEventListener('close', () => { // closing with something in the draft says it was kept (Cancel is not Discard)
    if (!hold) finished = false;
    if (dlg.returnValue !== 'capture') giveBack();
    if (life.aborted || busy || hold || ['capture', 'sent', 'done'].includes(dlg.returnValue) || !hasContent()) return;
    o.toast ? (unsaid = o.toast.show(T(t => t('Draft saved.')))) : say(t => t('Draft saved.'));
  });

  // ---- the capture session
  let bar = null, live = null, shutter, review, endBtn, gallery, big, tiles, barErr, limit, intro;
  function buildBar() {
    shutter = textBtn('x3-primary', 'cast', t => t('Capture'));
    const count = h('span', {className: 'x3fb-count'});
    review = btn('x3-secondary', icon('image'), count); review.setAttribute('aria-expanded', 'false');
    endBtn = textBtn('x3-secondary', null, t => t('Done'));
    const tb = h('div', {role: 'toolbar'}, shutter, review, endBtn);
    tb.setAttribute('aria-label', T(t => t('Screenshot session')));
    labels.push(() => tb.setAttribute('aria-label', T(t => t('Screenshot session'))));
    big = h('img', {className: 'x3fb-big', alt: ''}); tiles = h('div', {className: 'x3fb-tiles'});
    const hide = textBtn('x3-secondary', 'chevron-down', t => t('Hide previews'));
    gallery = h('div', {className: 'x3fb-gal', hidden: true, id: `${id}-g`}, hide, h('div', {className: 'x3fb-pv'}, big, tiles));
    hide.addEventListener('click', () => collapse());
    review.setAttribute('aria-controls', gallery.id);
    live = h('p', {className: 'x3-sr-only', role: 'status'});
    barErr = h('p', {className: 'x3fb-err', role: 'alert'});
    limit = h('p', {className: 'x3fb-note'});
    intro = L(h('p', {className: 'x3fb-note'}), t => t('Use the app, then press Capture. Done returns to your report.'));
    intro.id = `${id}-in`; tb.setAttribute('aria-describedby', intro.id);
    bar = h('div', {className: 'x3fb-bar', popover: 'manual'}, gallery, barErr, limit, intro, tb, live);
    bar.dataset.x3Layer = 'none';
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
      if (!gallery.hidden) (selected?.tile?.view ?? hide).focus(); // into the previews; the count takes focus back on close
    });
    endBtn.addEventListener('click', () => endSession());
    labels.push(() => barUpdate());
  }
  const shots = () => entries.filter(e => e.src === 'capture');
  const collapse = () => { gallery.hidden = true; review.setAttribute('aria-expanded', 'false'); review.focus(); };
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
        view.addEventListener('click', () => { selected = e; barUpdate(); e.tile?.view.focus(); });
        const rm = h('button', {type: 'button', className: 'x3fb-rm', disabled: shooting}, icon('close'));
        rm.setAttribute('aria-label', T(t => t('Remove {name}', {name})));
        rm.addEventListener('click', () => {
          const at = shots().indexOf(e);
          drop(e, false);
          const rest = shots();
          if (rest.length) rest[Math.min(at, rest.length - 1)].tile?.view.focus(); else fit().focus();
        });
        e.tile = {view, rm};
        return h('div', {className: 'x3fb-tile'}, view, rm);
      }));
      big.hidden = !selected?.url;
      selected?.url ? (big.src = selected.url) : big.removeAttribute('src');
    }
    const cur = doc.activeElement;
    if (had && (!bar.contains(cur) || cur.disabled || (cur === shutter && isFull))) fit().focus();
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
        setErr(capErr, captureOff ? t => t('Screen capture is not available in this browser. Add a screenshot you took instead.') : t => t('Screen capture did not start. Try again, or add a screenshot you took.'));
        return reopen(captureOff ? bShot : bCapture);
      }
      setErr(barErr, t => t('Capture failed. Try again, or press Done.'));
    } finally {
      doc.documentElement.removeAttribute('data-x3fb-shot');
      shooting = false;
      if (hold) { barUpdate(); if (within && bar.matches(':popover-open') && !bar.contains(doc.activeElement)) fit().focus(); }
    }
  }
  /** Ask the browser straight away (inside the press), then step the form aside; a refusal leaves the form as it was. */
  async function startSession() {
    if (busy || hold || captureOff) return;
    setErr(capErr, '');
    if (full()) return setErr(capErr, t => t('Attachment limit reached ({n}). Remove one to capture more.', {n: num(maxFiles)}));
    const mine = hold = new AbortController();
    try {
      if (session.start) await session.start({signal: mine.signal}); // a session without `start` asks on its first capture
    } catch (err) {
      if (mine.signal.aborted || hold !== mine) return;
      hold = null; mine.abort(); session.stop?.();
      if (err?.name === 'NotSupportedError' || err?.name === 'TypeError') captureOff = true;
      paint();
      setErr(capErr, captureOff ? t => t('Screen capture is not available in this browser. Add a screenshot you took instead.') : t => t('Screen capture did not start. Try again, or add a screenshot you took.'));
      return dlg.open ? (captureOff ? bShot : bCapture).focus() : reopen(captureOff ? bShot : bCapture);
    }
    if (mine.signal.aborted || hold !== mine) return;
    if (!bar) buildBar();
    round = true;
    dlg.close('capture');
    (ui.layers.topModal?.container ?? doc.body).append(bar);
    bar.showPopover();
    barErr.textContent = ''; live.textContent = ''; wasFull = full();
    barUpdate();
    shutter.focus();
    say(t => t('Capturing: use the app, then press Capture.'), true);
  }
  function endSession(restore = true) {
    if (!hold) return;
    const was = hold;
    hold = null;
    was.abort();
    session?.stop?.();
    if (bar?.matches(':popover-open')) bar.hidePopover();
    bar?.remove();
    doc.documentElement.removeAttribute('data-x3fb-shot');
    if (restore) {
      reopen(bCapture.hidden ? bShot : bCapture);
      const n = entries.filter(e => e.kind === 'screenshot').length;
      say(n ? t => t('Back to your report, {#} screenshots attached.', {count: n}).singular('Back to your report, {#} screenshot attached.') : t => t('Back to your report.'));
    }
  }
  function reopen(focus) {
    if (life.aborted) return;
    show(focus);
  }
  bCapture.addEventListener('click', startSession);

  /** Open the form; focus goes to `focus` (default: the message, or the thanks when it is showing). */
  function show(focus) {
    if (dlg.open) return;
    unsay(); // a lingering "Draft saved." would sit over the footer
    const ae = deepActive(doc);
    if (ae && ae !== doc.body && !bar?.contains(ae) && !dlg.contains(ae)) opener = ae; // kept across a capture session, which removes the toolbar button
    else if (!round) opener = null;
    const host = ui.layers.topModal?.container ?? doc.body;
    if (dlg.parentNode !== host) host.append(dlg);
    dlg.returnValue = '';
    text.autofocus = !focus && !form.hidden;
    handle().show({presentation: 'auto'});
    pad();
    (focus ?? (form.hidden ? okTitle : text)).focus();
  }
  paint();

  return {
    async open() {
      await ready;
      if (life.aborted) return;
      if (hold) { if (bar?.matches(':popover-open')) fit().focus(); return; } // during a session the shortcut goes to the toolbar
      await sync();
      if (ok.hidden === false && !busy && !dlg.open) showForm();
      show();
    },
    /** Append files to the draft (the first ones that fit), then open the form unless a capture session is running. */
    async addToDraft(files, {kind = 'screenshot'} = {}) {
      await ready;
      if (life.aborted) return {added: 0, rejected: 0};
      await sync();
      const r = stage([...files], kind === 'file' ? 'file' : 'shot');
      await flush();
      if (!hold) {
        if (!ok.hidden) showForm();
        show(title); // the top of the form, not the keyboard; the new attachment is scrolled into view
        pad();
        list.lastElementChild?.scrollIntoView({block: 'nearest'});
      }
      return {added: r.added, rejected: r.rejected};
    },
    /** Whether the draft is kept in IndexedDB (false: in memory until the page closes). */
    get persistent() { return store.persistent; },
    close() { if (hold) { endSession(false); giveBack(); } if (dlg.open) dlg.close(''); },
    get isOpen() { return dlg.open || !!hold; },
    get dialog() { return dlg; },
    get capturing() { return !!hold; },
    dispose() {
      flush();
      ac.abort();
      win.removeEventListener('focus', onFocus);
      hold && endSession(false);
      session?.stop?.();
      offI18n(); ro?.disconnect();
      for (const e of entries.splice(0)) revoke(e);
      try { handle().dispose(); } catch { /* gone */ }
      dlg.remove(); bar?.remove(); docLive?.remove();
      doc.documentElement.removeAttribute('data-x3fb-shot');
      doc.adoptedStyleSheets = doc.adoptedStyleSheets.filter(s => s !== css);
      store.close();
    },
  };
}
