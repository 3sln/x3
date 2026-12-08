// The feedback form (lazy: loaded when the form first opens): a dialog (a bottom sheet on small screens) with a
// kind, a message, attachments and, where the browser offers screen capture, a capture session. During a
// session the form closes (its draft stays in the DOM) and a compact toolbar floats over the app. See deck/feedback.md.
import {sheet} from '../../internal/driver.js';
import {createTabCaptureSession, supported} from '../capture/index.js';
import {createDraftStore} from './draft.js';

export const FEEDBACK_CSS = `
dialog.x3fb{inline-size:min(34rem,calc(100vw - 2rem))}
dialog.x3fb[data-presentation=sheet]{inline-size:100%}
.x3fb form,.x3fb fieldset{display:grid;gap:var(--x3-space-4);min-inline-size:0}
.x3fb fieldset{border:0;padding:0;margin:0}
.x3fb-head{display:flex;align-items:center;justify-content:space-between;gap:var(--x3-space-3)}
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
.x3fb-field{display:grid;gap:var(--x3-space-2)}
.x3fb textarea{inline-size:100%;min-block-size:7rem}
.x3fb [aria-invalid=true]{border-color:var(--x3-danger)}
.x3fb-err{color:var(--x3-danger-text);font-size:var(--x3-text-sm);overflow-wrap:anywhere}
.x3fb-err:empty,.x3fb-hint:empty{display:none}
.x3fb-err:focus{outline:none}
.x3fb-add{display:flex;flex-wrap:wrap;gap:var(--x3-space-2)}
.x3fb-hint,.x3fb-note,.x3fb-size{color:var(--x3-fg-muted);font-size:var(--x3-text-sm)}
.x3fb-files{display:grid;gap:var(--x3-space-2)}
.x3fb-files:empty{display:none}
.x3fb-file{display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:center;gap:var(--x3-space-3);padding:var(--x3-space-1) var(--x3-space-1) var(--x3-space-1) var(--x3-space-2);
  border:1px solid var(--x3-line);border-radius:var(--x3-radius-2)}
.x3fb-thumb{inline-size:2.5rem;block-size:2.5rem;border-radius:var(--x3-radius-1);object-fit:cover;background:var(--x3-surface-2);display:grid;place-items:center;color:var(--x3-fg-muted)}
.x3fb-name{display:grid;min-inline-size:0;font-size:var(--x3-text-sm)}
.x3fb-name b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:var(--x3-weight-regular)}
.x3fb-discard{margin-inline-end:auto}
.x3fb-foot{display:flex;flex-wrap:wrap-reverse;gap:var(--x3-space-2);justify-content:flex-end}
dialog[data-presentation=sheet] .x3fb-foot>*{flex:1}
dialog[data-presentation=sheet] .x3fb-discard{flex-basis:100%}
.x3fb-ok{display:grid;gap:var(--x3-space-3)}
.x3fb-ok p{color:var(--x3-fg-muted)}
.x3fb [aria-disabled=true]{opacity:.6;cursor:progress}

.x3fb-bar{position:fixed;inset-block:auto calc(var(--x3-space-4) + var(--x3-reserve-bottom) + var(--x3-keyboard-inset));inset-inline:0;margin:0 auto;
  inline-size:max-content;max-inline-size:calc(100vw - 2rem);padding:var(--x3-space-2);border:0;overflow:visible;
  color:var(--x3-fg);background:var(--x3-surface-float);border-radius:var(--x3-radius-float);box-shadow:var(--x3-elevation-float),0 0 0 1px var(--x3-line);
  display:none;gap:var(--x3-space-2);flex-direction:column;font-size:var(--x3-text-sm)}
.x3fb-bar:popover-open{display:flex}
.x3fb-bar [role=toolbar]{display:flex;align-items:center;gap:var(--x3-space-2)}
.x3fb-bar .x3fb-count{font-variant-numeric:tabular-nums}
.x3fb-gal{display:grid;gap:var(--x3-space-2);max-inline-size:min(34rem,calc(100vw - 3rem))}
.x3fb-gal img.x3fb-big{max-block-size:min(40vh,24rem);inline-size:100%;object-fit:contain;background:var(--x3-surface-2);border-radius:var(--x3-radius-2)}
.x3fb-tiles{display:flex;gap:var(--x3-space-2);overflow-x:auto;padding-block-end:2px}
.x3fb-tile{display:grid;gap:2px;justify-items:center;flex:none}
.x3fb-tile>button:first-child{display:grid;gap:2px;justify-items:center;padding:2px;border:2px solid transparent;border-radius:var(--x3-radius-2);font-size:var(--x3-text-xs);color:var(--x3-fg-muted)}
.x3fb-tile>button[aria-pressed=true]{border-color:var(--x3-accent);color:var(--x3-fg)}
.x3fb-tile img{inline-size:4rem;block-size:3rem;object-fit:cover;border-radius:var(--x3-radius-1)}
.x3fb-bar .x3fb-err{max-inline-size:22rem;padding-inline:var(--x3-space-1)}
:root[data-x3fb-shot] :is(.x3fb-bar,dialog.x3fb,x3ui-toasts,x3ui-popover,x3ui-menu,x3ui-tooltip,x3ui-nook-dock){visibility:hidden!important}
@media (forced-colors:active){
  .x3fb-type input:checked+span{background:Highlight;color:HighlightText;border-color:Highlight;forced-color-adjust:none}
  .x3fb-bar{border:1px solid CanvasText;background:Canvas}
  .x3fb-tile>button[aria-pressed=true]{border-color:Highlight}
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
  L(text, t => t('What happened, or what would you like to see?'), 'placeholder');
  const field = h('div', {className: 'x3fb-field'}, L(h('label', {htmlFor: text.id, className: 'x3fb-lab'}), t => t('Tell us more')), text, textErr);
  const general = h('input', {type: 'file', multiple: true, hidden: true, accept: o.accept ?? ''}), images = h('input', {type: 'file', multiple: true, hidden: true, accept: 'image/*'});
  const bCapture = textBtn('x3-secondary', 'cast', t => t('Capture app view')), bShot = textBtn('x3-secondary', 'image', t => t('Add screenshot')), bFiles = textBtn('x3-secondary', 'upload', t => t('Attach files'));
  const capErr = h('p', {className: 'x3fb-err', role: 'alert', id: `${id}-ce`});
  const hint = L(h('p', {className: 'x3fb-hint'}), t => t('or attach a screenshot you took'));
  const attErr = h('p', {className: 'x3fb-err', role: 'alert', id: `${id}-ae`});
  const list = h('ul', {className: 'x3fb-files', role: 'list'});
  const attachments = h('div', {className: 'x3fb-field'}, L(h('span', {className: 'x3fb-lab'}), t => t('Screenshots and files')),
    h('div', {className: 'x3fb-add'}, bCapture, bShot, bFiles, general, images), capErr, hint, attErr, list);
  const note = L(h('p', {className: 'x3fb-note'}), t => t('Your message is sent with this page’s address and title, your language, the window size and the time. Screenshots and files are sent only when you press Send.'));
  const set = h('fieldset', {}, kinds, field, attachments, note);
  const formErr = h('p', {className: 'x3fb-err', role: 'alert', tabIndex: -1});
  const send = textBtn('x3-primary', null, t => t('Send feedback')); send.type = 'submit';
  const cancel = L(btn('x3-secondary'), t => t('Cancel')); cancel.dataset.close = 'cancel';
  const discard = L(btn('x3-quiet x3fb-discard'), t => t('Discard draft')); discard.hidden = true;
  const form = h('form', {noValidate: true}, h('div', {className: 'x3fb-head'}, title, closeX), set, formErr, h('div', {className: 'x3fb-foot'}, discard, cancel, send));
  const okTitle = L(h('h2', {tabIndex: -1}), t => t('Thank you for the feedback.')), okText = L(h('p'), t => t('Your feedback has been sent.'));
  if (o.successMessage) okText.textContent = String(typeof o.successMessage === 'function' ? o.successMessage(doc.body) : o.successMessage);
  const again = L(btn('x3-secondary'), t => t('Send another')), done = L(btn('x3-primary'), t => t('Done')); done.dataset.close = 'done';
  const ok = h('div', {className: 'x3fb-ok', hidden: true}, okTitle, okText, h('div', {className: 'x3fb-foot'}, again, done));
  dlg.append(form, ok);
  const handle = () => ui.dialog(dlg);
  const hasPickers = o.attachments !== false;
  attachments.hidden = !hasPickers && captureOff;
  bFiles.hidden = bShot.hidden = !hasPickers;

  // ---- state
  const entries = []; // {file, kind, src: 'capture' | 'pick', url, li}
  let busy = false, finished = false, hold = null, shooting = false, selected = null, op = null;
  const labelsRun = () => labels.forEach(f => f());
  const offI18n = ui.i18n.watch(dlg, labelsRun);
  const say = f => { if (live) { live.textContent = ''; live.textContent = T(f); } };
  const setErr = (el, f) => { el.textContent = f ? (typeof f === 'string' ? f : T(f)) : ''; };
  const paint = () => { // what depends on busy / capture state
    bCapture.hidden = captureOff;
    hint.hidden = !hasPickers;
    for (const b of [bCapture, bShot, bFiles]) b.disabled = busy;
    set.disabled = busy;
    form.setAttribute('aria-busy', String(busy));
    send.setAttribute('aria-disabled', String(busy));
    labelsRun();
  };
  const sendText = send.lastChild;
  labels.push(() => { sendText.textContent = T(busy ? t => t('Sending…') : t => t('Send feedback')); });
  const full = () => entries.length >= maxFiles;

  function revoke(e) { if (e.url) win.URL.revokeObjectURL(e.url); }
  function drop(e, byUser = true) {
    const at = entries.indexOf(e);
    if (at < 0) return;
    const next = e.li.nextElementSibling?.querySelector('button') ?? bShot;
    entries.splice(at, 1);
    revoke(e); e.li.remove();
    if (selected === e) selected = null;
    setErr(attErr, '');
    changed(true);
    if (byUser && !hold) (next.isConnected ? next : bShot).focus();
    barUpdate();
  }
  function addEntry(file, src, label) {
    const name = label || file.name || T(t => t(src === 'capture' ? 'App screenshot' : 'Attachment'));
    const e = {file, kind: src === 'file' ? 'file' : 'screenshot', src, name, url: null};
    const preview = file instanceof win.Blob && file.type.startsWith('image/') ? (e.url = win.URL.createObjectURL(file)) : null;
    const rm = h('button', {type: 'button', className: 'x3-quiet'}, icon('close'));
    rm.setAttribute('aria-label', T(t => t('Remove {name}', {name})));
    e.li = h('li', {className: 'x3fb-file'}, preview ? h('img', {className: 'x3fb-thumb', src: preview, alt: ''}) : h('span', {className: 'x3fb-thumb'}, icon('file')),
      h('span', {className: 'x3fb-name'}, h('b', {textContent: name}), h('span', {className: 'x3fb-size', textContent: file.size != null ? sizeText(file.size) : ''})), rm);
    rm.addEventListener('click', () => { if (!busy) drop(e); });
    entries.push(e); list.append(e.li);
  }
  /** Add what fits (the first files; the rest are counted), say the first problem, keep the draft. */
  function stage(files, src) {
    let problem = null, added = 0, rejected = 0;
    for (const file of files) {
      if (!file) continue;
      if (full()) { rejected++; problem = t => t('You can attach up to {#} files.', {count: maxFiles}).singular('You can attach up to {#} file.'); continue; }
      if (file.size > maxBytes) { rejected++; problem ??= t => t('{name} is too large (the limit is {size}).', {name: file.name || '', size: sizeText(maxBytes)}); continue; }
      addEntry(file, src); added++;
    }
    setErr(attErr, problem);
    barUpdate();
    if (added) changed(true);
    return {added, rejected};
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
      if (!c.signal.aborted) stage(prepared ?? chosen, src);
    } catch (e) {
      if (!c.signal.aborted) setErr(attErr, e?.message || (t => t('Could not attach those files.')));
    } finally {
      if (op === c) op = null;
      if (!c.signal.aborted) { busy = false; paint(); }
    }
  }
  general.addEventListener('change', () => pick(general, 'file'));
  images.addEventListener('change', () => pick(images, 'shot'));
  bFiles.addEventListener('click', () => general.click());
  bShot.addEventListener('click', () => images.click());

  const clearUi = () => {
    for (const e of entries.splice(0)) { revoke(e); e.li.remove(); }
    text.value = '';
    radios[0].firstChild.checked = true;
    for (const el of [textErr, capErr, attErr, formErr]) setErr(el, '');
    text.removeAttribute('aria-invalid'); text.removeAttribute('aria-describedby');
    selected = null;
    barUpdate();
  };
  // ---- the draft: kept on this device (IndexedDB, else memory) until it is sent or discarded
  const store = createDraftStore(win, `x3ui:v1:app:${ui.app}:feedback`);
  let seen = null, timer = 0, dirty = false; // `seen`: the `updated` of the draft this form shows
  const hasContent = () => !!(text.value.trim() || entries.length);
  const snapshot = () => ({type: wantType(), message: text.value, attachments: entries.map(e => ({kind: e.kind, file: e.file, name: e.name, src: e.src})), updated: Date.now()});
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
  const reset = () => { win.clearTimeout(timer); timer = 0; dirty = false; clearUi(); seen = null; discard.hidden = true; return store.clear(); };
  /** Show the stored draft if it is not the one this form shows (another tab, or the first load). */
  async function sync() {
    await flush();
    const d = await store.load();
    if ((d?.updated ?? null) === seen) return;
    if (busy) return;
    clearUi();
    seen = d?.updated ?? null;
    if (d) {
      const r = radios.find(x => x.firstChild.value === d.type); if (r) r.firstChild.checked = true;
      text.value = d.message ?? '';
      for (const a of d.attachments ?? []) if (a?.file) addEntry(a.file, a.src ?? (a.kind === 'file' ? 'file' : 'shot'), a.name);
    }
    discard.hidden = !hasContent();
    barUpdate();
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
      text.setAttribute('aria-invalid', 'true'); text.setAttribute('aria-describedby', textErr.id);
      return text.focus();
    }
    text.removeAttribute('aria-invalid'); text.removeAttribute('aria-describedby'); setErr(textErr, '');
    const c = op = new AbortController();
    life.addEventListener('abort', () => c.abort(), {once: true});
    busy = true; paint();
    changed(true); // the draft is on disk before the attempt
    try {
      await o.submit({type: wantType(), message, attachments: entries.map(x => ({kind: x.kind, file: x.file})), context: context()}, {signal: c.signal});
      if (c.signal.aborted) return;
      busy = false; reset(); paint();
      if (o.toast) {
        dlg.close('sent');
        o.toast.show(T(t => t('Thanks, your feedback was sent.')), {kind: 'success'});
      } else {
        form.hidden = true; ok.hidden = false;
        done.focus();
      }
    } catch (err) {
      if (c.signal.aborted) return;
      busy = false; paint();
      setErr(formErr, err?.message ? t => t('Could not send feedback: {reason}. Your draft is still here.', {reason: String(err.message).replace(/[.\s]+$/, '')}) : t => t('Could not send feedback. Your draft is still here.'));
      formErr.focus();
    } finally {
      if (op === c) op = null;
    }
  });
  text.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); form.requestSubmit(); } });
  text.addEventListener('input', () => { changed(false); if (textErr.textContent) { setErr(textErr, ''); text.removeAttribute('aria-invalid'); text.removeAttribute('aria-describedby'); } });
  again.addEventListener('click', () => { ok.hidden = true; form.hidden = false; text.focus(); });
  dlg.addEventListener('close', () => { if (!hold) finished = false; });

  // ---- the capture session
  let bar = null, live = null, shutter, review, endBtn, gallery, big, tiles, barErr;
  function buildBar() {
    shutter = textBtn('x3-primary', 'cast', t => t('Capture'));
    const count = h('span', {className: 'x3fb-count'});
    review = btn('x3-secondary', icon('image'), count); review.setAttribute('aria-expanded', 'false');
    endBtn = textBtn('x3-quiet', null, t => t('Done'));
    const tb = h('div', {role: 'toolbar'}, shutter, review, endBtn);
    tb.setAttribute('aria-label', T(t => t('Screenshot session')));
    labels.push(() => tb.setAttribute('aria-label', T(t => t('Screenshot session'))));
    big = h('img', {className: 'x3fb-big', alt: ''}); tiles = h('div', {className: 'x3fb-tiles'});
    gallery = h('div', {className: 'x3fb-gal', hidden: true, id: `${id}-g`}, L(btn('x3-quiet'), t => t('Hide previews')), big, tiles);
    gallery.firstChild.addEventListener('click', () => collapse());
    review.setAttribute('aria-controls', gallery.id);
    live = h('p', {className: 'x3-sr-only', role: 'status'});
    barErr = h('p', {className: 'x3fb-err', role: 'alert'});
    bar = h('div', {className: 'x3fb-bar', popover: 'manual'}, gallery, barErr, tb, live);
    bar.dataset.x3Layer = 'none';
    const parts = [shutter, review, endBtn];
    tb.addEventListener('keydown', e => {
      const at = parts.indexOf(doc.activeElement?.closest('button') ?? null), rtl = bar.matches(':dir(rtl)');
      const step = e.key === 'ArrowRight' ? (rtl ? -1 : 1) : e.key === 'ArrowLeft' ? (rtl ? 1 : -1) : e.key === 'Home' ? -9 : e.key === 'End' ? 9 : 0;
      if (!step || at < 0) return;
      e.preventDefault();
      const on = parts.filter(b => !b.disabled);
      on[Math.max(0, Math.min(on.length - 1, on.indexOf(parts[at]) + step))]?.focus();
    });
    tb.addEventListener('focusin', e => parts.forEach(b => { b.tabIndex = b === e.target.closest('button') ? 0 : -1; }));
    bar.addEventListener('keydown', e => {
      if (e.key !== 'Escape') return;
      e.preventDefault(); e.stopPropagation();
      gallery.hidden ? endSession() : collapse();
    });
    shutter.addEventListener('click', shoot);
    review.addEventListener('click', () => { gallery.hidden = !gallery.hidden; review.setAttribute('aria-expanded', String(!gallery.hidden)); barUpdate(); });
    endBtn.addEventListener('click', () => endSession());
    labels.push(() => barUpdate());
  }
  const shots = () => entries.filter(e => e.src === 'capture');
  const collapse = () => { gallery.hidden = true; review.setAttribute('aria-expanded', 'false'); review.focus(); };
  function barUpdate() {
    if (!bar) return;
    const mine = shots();
    if (!mine.length && !gallery.hidden) { gallery.hidden = true; review.setAttribute('aria-expanded', 'false'); }
    review.querySelector('.x3fb-count').textContent = num(mine.length);
    review.setAttribute('aria-label', T(t => t('{#} snapshots', {count: mine.length}).singular('{#} snapshot')));
    review.disabled = !mine.length;
    shutter.disabled = shooting || full();
    if (gallery.hidden) return;
    if (!mine.includes(selected)) selected = mine[0] ?? null;
    tiles.replaceChildren(...mine.map((e, i) => {
      const n = num(i + 1), view = h('button', {type: 'button'}, h('img', {src: e.url ?? '', alt: ''}), h('span', {textContent: T(t => t('Snapshot {n}', {n}))}));
      view.setAttribute('aria-label', T(t => t('View snapshot {n}', {n}))); view.setAttribute('aria-pressed', String(e === selected));
      view.addEventListener('click', () => { selected = e; barUpdate(); });
      const rm = h('button', {type: 'button', className: 'x3-quiet', disabled: shooting}, icon('close'));
      rm.setAttribute('aria-label', T(t => t('Remove snapshot {n}', {n})));
      rm.addEventListener('click', () => { drop(e, false); say(t => t('Snapshot {n} removed.', {n})); (tiles.querySelector('button:last-child') ?? review).focus(); });
      return h('div', {className: 'x3fb-tile'}, view, rm);
    }));
    big.hidden = !selected?.url;
    selected?.url ? (big.src = selected.url) : big.removeAttribute('src');
  }
  const frames = n => new Promise(r => { const f = () => (n-- > 0 ? win.requestAnimationFrame(f) : r()); f(); });
  async function shoot() {
    if (!hold || shooting || full()) return;
    const mine = hold;
    shooting = true; barErr.textContent = ''; barUpdate(); say(t => t('Capturing…'));
    doc.documentElement.setAttribute('data-x3fb-shot', '');
    try {
      await frames(2);
      await new Promise(r => win.setTimeout(r, 60));
      const file = await session.capture({signal: mine.signal, name: `app-screenshot-${entries.filter(e => e.src === 'capture').length + 1}.png`});
      if (mine.signal.aborted || hold !== mine) return;
      stage([file], 'capture');
      const n = num(shots().length);
      say(t => t('Snapshot {n} added.', {n}));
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
      if (hold) { barUpdate(); if (bar.matches(':popover-open')) shutter.focus(); }
    }
  }
  function startSession() {
    if (busy || hold || captureOff) return;
    setErr(capErr, '');
    hold = new AbortController();
    if (!bar) buildBar();
    dlg.close('capture');
    (ui.layers.topModal?.container ?? doc.body).append(bar);
    bar.showPopover();
    barErr.textContent = ''; live.textContent = '';
    barUpdate();
    shutter.focus();
  }
  function endSession(restore = true) {
    if (!hold) return;
    const was = hold;
    hold = null;
    was.abort();
    session?.stop?.();
    if (bar.matches(':popover-open')) bar.hidePopover();
    bar.remove();
    doc.documentElement.removeAttribute('data-x3fb-shot');
    if (restore) reopen(bCapture.hidden ? bShot : bCapture);
  }
  function reopen(focus) {
    if (life.aborted) return;
    show();
    focus?.focus();
  }
  bCapture.addEventListener('click', startSession);

  function show() {
    if (dlg.open) return;
    const host = ui.layers.topModal?.container ?? doc.body;
    if (dlg.parentNode !== host) host.append(dlg);
    text.autofocus = true;
    handle().show({presentation: 'auto'});
    if (!form.hidden) text.focus();
  }
  paint();

  return {
    async open() {
      await ready;
      if (hold || life.aborted) return;
      await sync();
      if (ok.hidden === false && !busy && !dlg.open) { ok.hidden = true; form.hidden = false; }
      show();
    },
    /** Append files to the draft (the first ones that fit), then open the form unless a capture session is running. */
    async addToDraft(files, {kind = 'screenshot'} = {}) {
      await ready;
      if (life.aborted) return {added: 0, rejected: 0};
      await sync();
      const r = stage([...files], kind === 'file' ? 'file' : 'shot');
      if (r.rejected) setErr(attErr, t => t('Not added: {n} over the attachment limit.', {n: num(r.rejected)}));
      await flush();
      if (!hold) { if (!ok.hidden) { ok.hidden = true; form.hidden = false; } show(); }
      return r;
    },
    /** Whether the draft is kept in IndexedDB (false: in memory until the page closes). */
    get persistent() { return store.persistent; },
    close() { if (hold) endSession(false); if (dlg.open) dlg.close(''); },
    get isOpen() { return dlg.open || !!hold; },
    get dialog() { return dlg; },
    get capturing() { return !!hold; },
    dispose() {
      flush();
      ac.abort();
      win.removeEventListener('focus', onFocus);
      hold && endSession(false);
      session?.stop?.();
      offI18n();
      for (const e of entries.splice(0)) revoke(e);
      try { handle().dispose(); } catch { /* gone */ }
      dlg.remove(); bar?.remove();
      doc.documentElement.removeAttribute('data-x3fb-shot');
      doc.adoptedStyleSheets = doc.adoptedStyleSheets.filter(s => s !== css);
      store.close();
    },
  };
}
