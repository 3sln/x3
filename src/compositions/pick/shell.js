// The quick-pick shell: one field and a grouped listbox that palette, search and nook's menu share.
//
// Invariants (each is a test in test/dom/pick.test.js):
//  - the <input> is created once and never replaced, and queries run on committed text only (IME);
//  - a row, once painted, never moves after the user interacts or `settle` ms have passed: late rows
//    append below, late sections append after the last one (a repeated header if the section is not last);
//  - the highlight follows the first row until the user acts, then sticks to its row key;
//  - Enter runs exactly the highlighted row, or is queued and runs the first row that arrives;
//  - state ticks (`refresh()`) repaint rows in place; only `requery({keep: true})` runs the sources again;
//  - Tab is never captured; a polite live region says the counts, failures and "still searching…".
import {runSources, fold} from './sources.js';
import {focusTo} from '../../core/focus.js';
import {norm as x3Norm, states as x3States, focus as x3Focus, kbd as x3Kbd, buttons as x3Buttons, switches as x3Switches, fields as x3Fields, details as x3Details, surfaces as x3Surfaces, grip as x3Grip, hidden as x3Hidden} from '../../core/sheets.js';

const SCOPE = 'x3.pick';
let uid = 0;

export const PICK_CSS = `
:host{display:contents}
dialog:not([data-presentation=sheet]){position:fixed;inset:max(8vh,1rem) 0 auto;margin:0 auto;padding:0;inline-size:min(40rem,calc(100vw - 2rem));max-block-size:min(34rem,calc(100dvh - var(--x3-keyboard-inset) - max(8vh,1rem) - 1rem))}
dialog[data-presentation=sheet]{padding:0;max-block-size:min(85dvh,calc(100dvh - var(--x3-keyboard-inset) - 3rem));min-block-size:min(var(--x3pick-keep,0px),calc(100dvh - var(--x3-keyboard-inset) - 3rem))}
dialog[open]{display:flex;flex-direction:column;overflow:hidden}
dialog>.x3-grip{margin:0 0 -1.25rem;inline-size:100%}
dialog:not([data-presentation=sheet])>.x3-sr-only{display:none}
@media (max-height:32rem){dialog[data-presentation=sheet]{max-block-size:min(85dvh,calc(100dvh - var(--x3-keyboard-inset) - .5rem))}dialog[data-presentation=sheet] .x3-grip{display:none}}
.shell{display:flex;flex-direction:column;min-block-size:0;flex:1 1 auto}
.inline .shell{background:var(--x3-surface-float);border-radius:var(--x3-radius-float);box-shadow:0 0 0 1px var(--x3-line);overflow:hidden}
.inline .shell:has(input:focus-visible){outline:var(--x3-focus-width) solid var(--x3-focus)}
.bar{display:flex;align-items:center;gap:var(--x3-space-2);padding:0 var(--x3-space-3);min-block-size:3.25rem}
.inline[data-c]:not(:focus-within) .list{display:none}
.why{margin:0 var(--x3-space-4) var(--x3-space-2);color:var(--x3-danger-text);font-size:var(--x3-text-sm)}
.bar x3-icon{color:var(--x3-fg-muted)}
.crumb{display:inline-flex;align-items:center;gap:.25rem;min-inline-size:0;max-inline-size:50%;margin:0;border:0;color:inherit;font:inherit;font-size:var(--x3-text-sm);min-block-size:max(1.75rem,var(--x3-hit,0px));padding:.15rem .6rem .15rem .35rem;border-radius:var(--x3-radius-2);background:var(--x3-surface-3);white-space:nowrap;cursor:pointer}
.crumb[hidden]{display:none}
.crumb span{overflow:hidden;text-overflow:ellipsis}
:dir(rtl) :is(.crumb x3-icon,.act x3-icon[key=go-to]){scale:-1 1}
input{flex:1;min-inline-size:8em;padding:.6rem 0;border:0;background:none;outline:none;box-shadow:none;font-size:max(var(--x3-text-lg),var(--x3-field-min-text,0px))}
.list:not(:empty){border-block-start:1px solid var(--x3-line)}
.list{flex:1;min-block-size:0;overflow:auto;overscroll-behavior:contain;padding:var(--x3-space-1) 0 var(--x3-space-2)}
.hd{display:flex;align-items:center;gap:.5rem;padding:var(--x3-space-3) var(--x3-space-4) var(--x3-space-1);font-size:var(--x3-text-xs);font-weight:var(--x3-weight-strong);color:var(--x3-fg-muted);text-transform:uppercase;letter-spacing:.04em}
.slow{font-weight:var(--x3-weight-regular);text-transform:none;letter-spacing:0}
.spin{inline-size:.7rem;block-size:.7rem;border-radius:50%;border:2px solid var(--x3-line-strong);border-block-start-color:var(--x3-fg-muted);animation:x3pick-spin .8s linear infinite}
@keyframes x3pick-spin{to{rotate:1turn}}
@media (prefers-reduced-motion:reduce){.spin{animation:none}}
.row{position:relative;display:flex;align-items:center;gap:var(--x3-space-3);margin:0 var(--x3-space-2);padding:.45rem var(--x3-space-4);min-block-size:max(2.75rem,var(--x3-hit,0px));border-radius:var(--x3-radius-2);cursor:pointer}
.row[aria-selected=true]{background:var(--x3-surface-3)}
.line{position:relative}
.act{position:absolute;inset-block:0;inset-inline-end:var(--x3-space-3);margin-block:auto;block-size:fit-content}
.line .row{padding-inline-end:calc(var(--x3-space-3) + max(2.25rem,var(--x3-hit,0px)))}
.line.c{display:flex;align-items:center;gap:var(--x3-space-1);margin-inline-end:var(--x3-space-4)}
.line.c .row{flex:1;min-inline-size:0;padding-inline-end:var(--x3-space-2)}
.line.c .act{position:relative;inset:auto;margin:0}
.ctl{flex:none;display:flex;align-items:center;--x3-field-inline-size:min(10rem,36vw)}
mark{background:none;color:inherit;font-weight:var(--x3-weight-strong)}
.row[aria-disabled=true]{opacity:.55}
.txt{flex:1;min-inline-size:0;display:grid}
.t,.s{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.s{font-size:var(--x3-text-sm);color:var(--x3-fg-muted)}
.s x3-icon{--x3-icon-size:1em;vertical-align:-.15em;margin-inline-end:.3em}
.end{display:flex;gap:.25rem;align-items:center;color:var(--x3-fg-muted);font-size:var(--x3-text-sm)}
.chip{padding:.1rem .45rem;border-radius:999px;background:var(--x3-surface-2);font-size:var(--x3-text-xs);white-space:nowrap}
kbd{min-inline-size:0;padding:0;background:none;box-shadow:none;font-size:var(--x3-text-xs);color:var(--x3-fg-subtle);font-variant-numeric:tabular-nums}
@media not (any-pointer:fine){.end kbd{display:none}}
.sw{inline-size:1.6rem;block-size:.9rem;border:1px solid;color:var(--x3-line-strong);border-radius:999px;background:currentcolor;position:relative}
.sw::after{content:"";position:absolute;inset:.05rem auto .05rem .05rem;aspect-ratio:1;border-radius:50%;background:var(--x3-surface-float)}
.sw.on{color:var(--x3-fg)}
.sw.on::after{inset-inline:auto .05rem}
.empty,.err{margin:0 var(--x3-space-2);padding:.45rem var(--x3-space-4);font-size:var(--x3-text-sm)}
.empty{padding:var(--x3-space-5) var(--x3-space-4);color:var(--x3-fg-muted);text-align:center}
.err{color:var(--x3-fg-muted);border-inline-start:2px solid var(--x3-danger)}
@media (forced-colors:active){
.row[aria-selected=true]{background:Highlight;color:HighlightText}
.row[aria-selected=true] *{color:inherit}
mark{text-decoration:underline}
.bar:focus-within{outline:2px solid Highlight;outline-offset:-2px}
.crumb{border:1px solid ButtonText}
.sw{background:Canvas;border-color:CanvasText}.sw::after,.sw.on{background:CanvasText}.sw.on::after{background:Canvas}
}
`;

/**
 * createPick(ui, options, sheet, live) -> handle, kept in the `live` set until disposed. Reached as `install(ui).create(options)`.
 *
 * options: {
 *   sources: source[] | (text) => source[]     see sources.js
 *   onAccept(row, {source, section, recent, pick}) -> 'close' | 'stay' | {ask: step} | undefined (= close)
 *   live?(row) -> fields to merge | null       state ticks: read on every paint, so refresh() never re-queries
 *   label, placeholder, empty                  string | (tr) => string
 *   presentation: 'auto' | 'dialog' | 'sheet' | 'inline'   (auto: sheet below the compact breakpoint)
 *   container?                                 where the host mounts (default: document.body)
 *   recents?: {key, max?: 8, store?: {get(), set(list)}}   recorded when a pick closes the surface
 *   limit: 50, settle: 250, announce: 350, onClose?, onEscape?
 *   onDone?(row, {…meta, step})                an inline pick: a row (or a step's answer) was accepted and the field reset
 * }
 * step: {title, placeholder?, sources: source[], onPick(row) -> result,   a nested question in the same field
 *        digits?,                     1-9 in the empty field pick the first nine rows
 *        value?, inputMode?, enter?(text) -> result | {why},   the field is the input: prefilled and selected, Enter answers
 *        form?(signal, answer) -> Element, css?}   a form in place of the list (`answer(result)` when it is submitted); css: sheet functions
 */
export function createPick(ui, options, sheet, live) {
  const o = {limit: 50, settle: 250, announce: 350, presentation: 'auto', ...options};
  const doc = ui.doc;
  const inline = o.presentation === 'inline';
  const T = (f, scope = 'x3') => ui.i18n.text(host, f, scope);
  const C = f => T(f, SCOPE); // library chrome
  const h = (tag, props, ...kids) => {
    const el = doc.createElement(tag);
    for (const k in props) if (props[k] != null) { if (k === 'style') el.style.cssText = props[k]; else el.setAttribute(k, props[k]); } // a strict policy refuses the attribute
    el.append(...kids.filter(Boolean));
    return el;
  };
  const icon = key => h('x3-icon', {key});

  const host = h('div', {'data-x3-surface': '', style: 'display:contents'});
  const root = host.attachShadow({mode: 'open'});
  const r = root; // the field, rows and their key hints, the row controls and asked forms (adaptive fields, More options), its dialog and the sheet's grip
  r.adoptedStyleSheets = [x3Norm(r), x3States(r), x3Focus(r), x3Kbd(r), x3Buttons(r), x3Switches(r), x3Fields(r), x3Details(r), x3Surfaces(r), x3Grip(r), x3Hidden(r), sheet(r)];
  const listId = `x3pick-${++uid}`;
  const input = h('input', {type: 'text', role: 'combobox', 'aria-expanded': 'true', 'aria-controls': listId, 'aria-autocomplete': 'list', autocomplete: 'off', spellcheck: 'false'});
  const crumb = h('button', {class: 'crumb', type: 'button', hidden: ''});
  const list = h('div', {class: 'list', id: listId, role: 'listbox'});
  const status = h('div', {class: 'x3-sr-only', role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true'});
  const why = h('div', {class: 'why', role: 'alert', id: `${listId}-why`, hidden: ''}), ttl = h('span', {class: 'ftl'}), formBox = h('div', {class: 'form'});
  const shell = h('div', {class: 'shell'}, h('div', {class: 'bar'}, icon('search'), crumb, input), why, list, formBox, status);
  const end = h('button', {class: 'x3-sr-only', type: 'button', tabindex: '-1', 'data-close': ''}); // unseen, at the end of a sheet: a screen reader without an Escape key closes with it
  const dlg = inline ? null : h('dialog', {}, shell, end);
  const box = dlg ? null : h('div', {class: 'inline'}, shell);
  if (box && o.collapsible) { box.setAttribute('data-c', ''); input.addEventListener('focus', () => srcs || query()); }
  root.append(dlg ?? box);
  (o.container ?? doc.body).append(host);

  // ---- state of the current query ----
  let ac = null, token = 0, done = false, qtext = '', step = null, origin = null, release = null, trail = [], shown = true, restore = null, lead = '', hintF = null;
  let srcs, secs, segs, els = new Map(), secEls = new Map(), want = new Map(), order = [];
  let frozen = false, follow = true, settling = false, queued = false, active = null, selEl = null, growing = new Set();
  let settleT, annT, composing = false, dirs, formAc = null;
  const expanded = new Map(); // section id -> rows shown past its limit (a page per "Show more")
  const offs = [];
  const recents = o.recents && {
    key: `x3:v1:app:${ui.app}:pick:${o.recents.key}`,
    get() { try { return o.recents.store ? o.recents.store.get() : JSON.parse(ui.win.localStorage.getItem(this.key)) ?? []; } catch { return []; } },
    set(l) { try { o.recents.store ? o.recents.store.set(l) : ui.win.localStorage.setItem(this.key, JSON.stringify(l)); } catch { /* storage unavailable */ } },
  };

  // ---- rows ----
  const sigOf = (r, q) => JSON.stringify([q, r.gshow, r.title, r.subtitle, r.icon, r.state, r.value, r.chips, r.kbd, r.disabled, r.why, r.matches, r.aria, r.act, r.ctl?.key, r.group, r.gicon]);
  function fill(el, r) {
    const q = qtext.replace(/^\s*>/, '').trim().length > 1, sig = sigOf(r, q); // fuzzy highlights need two characters: one letter marks a scattered letter in every title
    if (el.sig === sig) return; // untouched rows are not mutated: nothing to re-announce, no flicker
    el.sig = sig;
    const set = (n, v) => (v == null ? el.removeAttribute(n) : el.setAttribute(n, v));
    set('aria-disabled', r.disabled ? 'true' : null);
    set('aria-checked', r.state ? String(r.state === 'on') : null);
    set('aria-keyshortcuts', r.aria);
    set('aria-description', r.act?.hint);
    const title = h('span', {class: 't'});
    let i = 0;
    if (q && r.matches?.length && typeof r.title === 'string') {
      for (const [a, b] of [...r.matches].sort((x, y) => x[0] - y[0])) if (a >= i) { title.append(r.title.slice(i, a), h('mark', {}, r.title.slice(a, b))); i = b; }
    }
    title.append(String(r.title ?? '').slice(i));
    const end = h('span', {class: 'end'}, ...(r.chips ?? []).map(c => h('span', {class: 'chip'}, c)),
      !r.ctl && r.state && h('span', {class: `sw${r.state === 'on' ? ' on' : ''}`, 'aria-hidden': 'true'}), r.state && h('span', {class: 'x3-sr-only'}, C(tr => tr(r.state === 'on' ? 'On' : 'Off'))),
      !r.ctl && r.value != null && h('span', {}, r.value), ...(r.kbd ?? []).map(k => h('kbd', {'aria-hidden': 'true'}, k)));
    const sub = r.disabled && r.why ? r.why : r.subtitle, from = r.group && h('span', {class: r.gshow ? null : 'x3-sr-only'}, ...(r.gicon ? [icon(r.gicon)] : []), sub ? `${r.group} · ` : r.group); // a result's details: its group (with the group's icon), then the description; the group shows only where a section mixes groups, and stays in the name
    el.replaceChildren(icon(r.icon), h('span', {class: 'txt'}, title, (sub || from) && h('span', {class: 's'}, from, sub)), end);
  }
  const rowEl = key => {
    const el = h('div', {class: 'row', role: 'option', id: `${listId}-${++uid}`, 'aria-selected': 'false'});
    el.k = key;
    return el;
  };

  /**
   * A row's action (a link out) and live control (`ctl: {key, make(signal) -> Element, css?}`, made once per key; css: a sheet function) are
   * siblings BESIDE its option, never inside it: an option holds no interactive content.
   */
  const ctls = new Set();
  function lineOf(r, a, c) {
    if (!a && !c) return r;
    const ln = r.line ??= h('div', {class: 'line', role: 'presentation'}, r);
    if (ln.firstChild !== r) ln.prepend(r);
    ln.classList.toggle('c', !!c);
    if (a) {
      const b = ln.act ??= h('button', {class: 'act x3-quiet', type: 'button', tabindex: '-1'}, icon(a.icon));
      b.k = r.k;
      b.setAttribute('aria-label', a.label);
      b.firstChild.setAttribute('key', a.icon);
      if (!b.parentNode) r.after(b);
    } else ln.act?.remove();
    if (c) {
      const box = ln.ctl ??= h('span', {class: 'ctl'});
      if (c.css && !root.adoptedStyleSheets.includes(c.css(root))) root.adoptedStyleSheets = [...root.adoptedStyleSheets, c.css(root)];
      if (box.key !== c.key) {
        box.ac?.abort();
        ctls.delete(box.ac);
        const ac = box.ac = new ui.win.AbortController();
        ctls.add(ac);
        box.key = c.key;
        box.replaceChildren(...[c.make(ac.signal)].filter(Boolean));
      }
      if (!box.parentNode) ln.append(box);
    } else if (ln.ctl) { ln.ctl.ac?.abort(); ctls.delete(ln.ctl.ac); ln.ctl.remove(); ln.ctl = null; }
    return ln;
  }

  // ---- sections ----
  const defSec = st => {
    const id = st.s.id;
    if (!secs.has(id)) secs.set(id, {id, label: st.s.label, order: st.s.order ?? 0, limit: st.s.limit ?? o.limit, st, rows: new Map()});
    return secs.get(id);
  };
  function onSection(s, part) {
    const st = srcs.get(s.id) ?? srcs.set(s.id, {s}).get(s.id);
    if (part.slow) st.slow = true;
    if (part.final) { st.final = true; st.slow = false; }
    if (part.error) { st.error = part.error; st.detail = part.detail; }
    if (part.note) st.note = part.note;
    if (part.error || part.note || part.slow) defSec(st);
    if (part.replace && !frozen) for (const sec of secs.values()) if (sec.st === st) sec.rows = new Map();
    for (const r of part.rows ?? []) {
      const m = r.section;
      const sec = m ? secs.get(m.id) ?? secs.set(m.id, {id: m.id, label: m.label, order: m.order ?? s.order ?? 0, limit: m.limit ?? s.limit ?? o.limit, st, rows: new Map()}).get(m.id) : defSec(st);
      sec.rows.set(String(r.id), r); // a repeated id updates in place
    }
    paint();
  }

  /** The one painter. Reconciles by key, so unchanged rows are never touched. */
  function paint() {
    // 1. what should be visible
    want = new Map();
    for (const sec of secs.values()) {
      const lim = sec.limit + (expanded.get(sec.id) ?? 0);
      let n = 0;
      for (const [id, row] of sec.rows) {
        if (n++ >= lim) break;
        // a Recent row is its source row: it is disabled when that one is, and says why
        const from = row.recent && [...secs.values()].find(x => x.st.s.id === row.recent.source && x.rows.has(String(row.recent.id)))?.rows.get(String(row.recent.id));
        want.set(`${sec.id}\0${id}`, {sec, row: {...row, ...(from && {disabled: from.disabled, why: from.why}), ...o.live?.(row.recent ? {...row, id: row.recent.id} : row)}});
      }
      if (sec.rows.size > lim) want.set(`${sec.id}\0more`, {sec, row: {more: sec.id, title: C(tr => tr('Show {#} more', {count: Math.min(sec.limit, sec.rows.size - lim)})), icon: 'more'}});
    }
    const gs = new Map();
    for (const {sec, row} of want.values()) if (!row.more) gs.set(sec, gs.has(sec) && gs.get(sec) !== row.group ? 1 : row.group);
    for (const {sec, row} of want.values()) row.gshow = gs.get(sec) === 1;
    // 2. where: before the first interaction or settle everything may sort; after, nothing moves
    if (!frozen) segs = [...secs.values()].sort((a, b) => b.order - a.order).map(sec => ({sec}));
    for (const g of segs) g.keys = frozen ? g.keys.filter(k => want.has(k) && !(growing.has(g.sec.id) && want.get(k).row.more)) : []; // a growing section's "Show more" moves to its new end
    const have = new Set(segs.flatMap(g => g.keys));
    for (const [k, {sec}] of want) {
      if (have.has(k)) continue;
      let g = !frozen || growing.has(sec.id) ? segs.findLast(x => x.sec === sec) : segs.at(-1);
      if (g?.sec !== sec) segs.push(g = {sec, keys: []});
      g.keys.push(k);
    }
    growing.clear();
    const showsState = sec => sec.st.error || sec.st.note || !sec.st.final;
    // a source that failed, ran slow or timed out after the layout settled still shows it: a status-only section, at the end
    if (frozen) for (const sec of secs.values()) if (sec.id === sec.st.s.id && !segs.some(g => g.sec === sec)) segs.push({sec, keys: []});
    segs = segs.filter(g => g.keys.length || (g.sec.id === g.sec.st.s.id && showsState(g.sec)));
    order = segs.flatMap(g => g.keys);

    // 3. the DOM
    const used = new Set();
    const nodes = segs.map(g => {
      let el = g.el;
      if (!el) {
        const u = secEls.get(g.sec.id);
        el = u && !used.has(u) ? u : null;
        if (!el) {
          const hid = `${listId}-${++uid}`;
          el = h('div', {class: 'sec', role: 'group', 'aria-labelledby': hid}, h('div', {class: 'hd', id: hid, role: 'presentation'}, h('span'), h('i', {class: 'spin', 'aria-hidden': 'true'}), h('span', {class: 'slow'})));
          if (!secEls.has(g.sec.id)) secEls.set(g.sec.id, el);
        }
        g.el = el;
      }
      used.add(el);
      const st = g.sec.st, [lab, spin, slow] = el.firstChild.children;
      const label = T(g.sec.label) || '';
      if (lab.textContent !== label) lab.textContent = label;
      spin.hidden = !!st.final;
      const slowText = st.slow ? C(tr => tr('still searching…')) : '';
      if (slow.textContent !== slowText) slow.textContent = slowText;
      const kids = [el.firstChild];
      for (const k of g.keys) {
        let r = els.get(k);
        if (!r) els.set(k, r = rowEl(k));
        fill(r, want.get(k).row);
        r.toggleAttribute('data-more', !!want.get(k).row.more);
        kids.push(lineOf(r, want.get(k).row.act, want.get(k).row.ctl));
      }
      const last = g.sec.id === st.s.id && segs.findLast(x => x.sec === g.sec) === g;
      const msg = st.final && last && (st.error || st.note) && errText(st, g.sec);
      if (msg) {
        const tail = el.tail ??= h('div', {role: 'presentation'});
        tail.className = `err${g.sec.rows.size ? ' note' : ''}`;
        if (tail.textContent !== msg) tail.textContent = msg;
        kids.push(tail);
      }
      sync(el, kids);
      return el;
    });
    const allFinal = done;
    const failed = [...srcs.values()].some(s => s.error);
    if (!order.length && allFinal && !failed) {
      empty ??= h('div', {class: 'empty', role: 'presentation'});
      const text = emptyText();
      if (empty.textContent !== text) empty.textContent = text;
      nodes.push(empty);
    }
    sync(list, nodes);
    for (const k of els.keys()) if (!want.has(k)) els.delete(k);
    for (const [id, el] of secEls) if (!el.isConnected) secEls.delete(id);

    // 4. highlight, settle, queued Enter, announcement
    const first = (!qtext && order.find(k => want.get(k).row.start)) || order.find(k => !want.get(k).row.disabled) || order[0] || null; // an empty field starts on the row marked `start`
    if (restore && want.has(restore)) { active = restore; follow = false; restore = null; } else if (follow || !want.has(active)) active = first;
    if (done) restore = null;
    select(active);
    if (order.length && !settling) { settling = true; settleT = setTimeout(freeze, o.settle); }
    if (queued && active) { queued = false; accept(); }
    else if (queued && allFinal && !order.length) queued = false; // nothing will ever arrive: drop it
    announce();
    o.onPaint?.(api);
  }
  let empty = null;
  // what the panel says when there is nothing to show: the live region says the same
  const emptyText = () => (step?.empty != null ? T(step.empty) : qtext ? C(tr => tr('No results for “{q}”', {q: qtext})) : o.empty != null ? T(o.empty) : C(tr => tr('Type to search')));
  /** Make `parent`'s children exactly `kids`, moving only what is out of place. */
  function sync(parent, kids) {
    const keep = new Set(kids);
    for (const c of [...parent.children]) if (!keep.has(c)) c.remove();
    kids.forEach((k, i) => { if (parent.children[i] !== k) parent.insertBefore(k, parent.children[i] ?? null); });
  }
  const errText = (st, sec) => {
    const label = T(st.s.label);
    if (!st.error) return st.note;
    if (sec.rows.size && st.note) return st.note;
    return st.error === 'timeout' ? `${label}: ${C(tr => tr('timed out'))}` : `${label}: ${C(tr => tr('unavailable'))}${st.detail ? ` (${st.detail})` : ''}`;
  };

  function announce() {
    clearTimeout(annT);
    annT = setTimeout(() => {
      const n = order.filter(k => !want.get(k)?.row.more).length;
      const bad = [...srcs.values()].filter(s => s.final && s.error).map(s => `${T(s.s.label)} ${C(tr => tr(s.error === 'timeout' ? 'timed out' : 'unavailable'))}`);
      const slow = [...srcs.values()].filter(s => s.slow).map(s => `${T(s.s.label)}: ${C(tr => tr('still searching…'))}`);
      const head = n ? C(tr => tr('{#} results', {count: n}).singular('{#} result')) : bad.length ? '' : done ? emptyText() : C(tr => tr('Searching…'));
      const msg = [lead || head, ...bad, ...slow].filter(Boolean).join('. ');
      lead = '';
      if (status.textContent !== msg) status.textContent = msg;
    }, o.announce);
  }

  function select(key) {
    active = key;
    const el = key && els.get(key);
    if (el !== selEl) {
      selEl?.setAttribute('aria-selected', 'false');
      el?.setAttribute('aria-selected', 'true');
      selEl = el || null;
    }
    if (el && shown) input.setAttribute('aria-activedescendant', el.id); else input.removeAttribute('aria-activedescendant');
    return el;
  }
  function freeze() { frozen = true; follow = false; clearTimeout(settleT); }
  /** Arrows wrap; the Page keys clamp at the ends (and never lose the highlight). */
  const move = (d, page) => {
    const n = order.length;
    if (!n) return;
    freeze();
    const i = Math.max(0, order.indexOf(active)) + d;
    select(order[page ? Math.min(n - 1, Math.max(0, i)) : (i + n) % n])?.scrollIntoView({block: 'nearest'});
  };

  // ---- queries ----
  /** Run the sources for the current text. `keep` re-queries after a registry change, keeping the highlight. */
  function query({keep = false} = {}) {
    ac?.abort();
    ac = new AbortController();
    const mine = ++token;
    qtext = input.value;
    if (dlg) qtext ? dlg.style.getPropertyValue('--x3pick-keep') || dlg.style.setProperty('--x3pick-keep', `${dlg.offsetHeight}px`) : dlg.style.removeProperty('--x3pick-keep'); // a sheet fits its rows; with text it keeps the height it had, so the field stays put
    const sticky = keep && want.has(active) ? active : null;
    clearTimeout(settleT);
    frozen = settling = queued = done = false;
    follow = !sticky;
    srcs = new Map(); secs = new Map(); segs = []; growing.clear();
    if (!keep) { list.replaceChildren(); els.clear(); secEls.clear(); selEl = null; want = new Map(); }
    active = sticky;
    const all = [...(step ? step.sources : typeof o.sources === 'function' ? o.sources(qtext) : o.sources)];
    if (recents && !step && !qtext) all.unshift(recentSource());
    if (ui.dev) {
      const ids = all.map(s => s.id);
      if (all.some(s => !s.id || typeof s.run !== 'function')) console.warn('@3sln/x3/pick: every source needs an id and a run()');
      if (new Set(ids).size !== ids.length) console.warn('@3sln/x3/pick: duplicate source ids', ids);
    }
    runSources(all, qtext, {signal: ac.signal, onSection}).then(() => { if (mine === token) { done = true; paint(); } });
    paint();
  }

  // ---- accepting ----
  const everySettled = () => done;
  async function accept() {
    const x = want.get(active);
    if (!x) { if (!everySettled()) queued = true; return; }
    if (x.row.more) return grow(x);
    if (x.row.disabled) return; // an unavailable row does nothing (Enter, click and tap alike); the pick stays open
    freeze();
    let row = x.row, meta = {source: x.sec.st.s.id, section: x.sec.id, pick: api};
    if (row.recent) { meta = {...meta, source: row.recent.source, section: row.recent.source, recent: true}; row = {...row, id: row.recent.id}; }
    return answer(step ? await step.onPick(row, meta) : await o.onAccept?.(row, meta), row, meta);
  }
  /** "Show more": the section shows one more page of its rows. */
  function grow(x) { expanded.set(x.row.more, (expanded.get(x.row.more) ?? 0) + x.sec.limit); growing.add(x.row.more); paint(); }
  /** What a row, a typed value or a form answered: a reason (shown under the field), a next step, stay, or done. */
  function answer(res, row, meta) {
    if (res?.why) { err(res.why); return; }
    if (res && typeof res === 'object' && res.ask) { origin ??= {row, meta, text: qtext, key: active}; return ask(res.ask); }
    if (res === 'stay') { if (step) { if (step.sources?.length) lead = T(step.sources[0].label); query({keep: true}); } else paint(); return; } // switches stay open: repaint in place, nothing moves (a step asks its sources again)
    record(...(step ? [origin?.row, origin?.meta] : [row, meta])); // no origin: a step asked from outside (pick.ask)
    if (inline) { const asked = !!step, from = row ?? origin?.row; reset(); input.value = ''; query(); o.onDone?.(from, {...meta, step: asked}); } else api.close();
  }
  /** A value the field cannot take says why under it (null clears). */
  function err(text) {
    why.textContent = text ?? '';
    why.hidden = !text;
    text ? input.setAttribute('aria-invalid', 'true') : input.removeAttribute('aria-invalid');
    text ? input.setAttribute('aria-errormessage', why.id) : input.removeAttribute('aria-errormessage');
  }
  function record(row, meta) {
    if (!recents || !row || row.more || row.noRecent) return;
    const keepOnly = ({id, title, subtitle, icon}) => ({id, title, subtitle, icon});
    const entry = {source: meta.source, ...keepOnly(row)};
    recents.set([entry, ...recents.get().filter(r => !(r.source === entry.source && r.id === entry.id))].slice(0, o.recents.max ?? 8));
  }
  const recentSource = () => ({
    id: 'recent', label: C(tr => tr('Recent')), order: 1e9, limit: o.recents.max ?? 8,
    run: () => recents.get().map(r => ({...r, id: `${r.source}\0${r.id}`, recent: {source: r.source, id: r.id}})),
  });
  function ask(next) {
    if (step) trail.push({step, text: qtext, key: active});
    show(next, next.value ?? '');
  }
  function show(next, text, key = null) {
    unform();
    step = next;
    restore = key;
    const title = T(next.title), fm = !!next.form;
    crumb.hidden = false;
    ttl.textContent = title;
    for (const c of [next.css ?? []].flat().map(f => f(root))) if (!root.adoptedStyleSheets.includes(c)) root.adoptedStyleSheets = [...root.adoptedStyleSheets, c];
    shell.toggleAttribute('data-form', fm);
    if (fm) { crumb.after(ttl); formBox.append(next.form((formAc = new ui.win.AbortController()).signal, r => answer(r, null))); } // the form's own CSS (`css`) lays it out
    next.inputMode ? input.setAttribute('inputmode', next.inputMode) : input.removeAttribute('inputmode');
    // a direction change under an open step re-runs it (a range's signs and arrows follow the direction)
    dirs ??= new ui.win.MutationObserver(() => query({keep: true}));
    for (const e of [ui.doc.documentElement, ui.doc.body]) dirs.observe(e, {attributes: true, attributeFilter: ['dir']});
    crumb.replaceChildren(icon('back'), h('span', {}, title));
    crumb.setAttribute('aria-label', C(tr => tr('Back from {title}', {title})));
    input.value = text;
    labels();
    expanded.clear();
    query();
    focusTo(fm ? formBox.querySelector('[data-first]') ?? formBox : input);
    if (next.value != null && text === next.value) input.select();
  }
  /** Leave a form step: its controls let go, and the field is back. */
  function unform() {
    formAc?.abort(); formAc = null;
    formBox.replaceChildren();
    ttl.remove();
    shell.removeAttribute('data-form');
    input.removeAttribute('inputmode');
    err(null);
  }
  /** Back out of the current step: to the step before it (and what was typed there), else to the first query. */
  function back() {
    if (!step) return false;
    const t = trail.pop(), fm = !!step.form;
    if (fm) focusTo(input); // the form's controls go: focus stays in the surface
    if (t) show(t.step, t.text, t.key);
    else {
      const text = origin?.text ?? '';
      const key = origin?.key;
      reset();
      restore = key;
      input.value = text;
      expanded.clear();
      query();
    }
    return true;
  }
  function reset() { unform(); step = origin = restore = null; trail = []; crumb.hidden = true; dirs?.disconnect(); labels(); }

  // ---- events ----
  input.addEventListener('compositionstart', () => { composing = true; });
  input.addEventListener('compositionend', () => { composing = false; if (input.value !== qtext) query(); });
  input.addEventListener('input', e => { if (!e.isComposing && !composing && input.value !== qtext) query(); });
  input.addEventListener('keydown', e => {
    if (e.isComposing || e.keyCode === 229 || e.key === 'Tab') return; // IME owns its keys; Tab is never captured (WCAG 2.1.2)
    const k = e.key;
    if (k === 'ArrowDown' || k === 'ArrowUp') { e.preventDefault(); follow = false; move(k === 'ArrowDown' ? 1 : -1); }
    else if (k === 'PageDown' || k === 'PageUp') { e.preventDefault(); follow = false; move(k === 'PageDown' ? 8 : -8, true); }
    else if (k === 'Enter') { e.preventDefault(); if (step?.enter) (async () => answer(await step.enter(input.value), null))(); else accept(); }
    else if (k === 'Backspace' && !input.value && back()) e.preventDefault();
    else if (k === 'Escape') escape(e);
    else if (step?.digits && !input.value && /^[1-9]$/.test(k) && !e.ctrlKey && !e.metaKey && !e.altKey) { // a digit picks that row
      const at = order.filter(x => !want.get(x).row.more)[k - 1];
      if (at) { e.preventDefault(); freeze(); select(at); accept(); }
    }
    e.stopPropagation(); // keys typed in the field never reach app shortcuts
  });
  input.addEventListener('input', () => err(null));
  // Escape closes: a dialog by its own cancel; an inline field leaves its step and its text (then onEscape)
  function escape(e) {
    if (!inline) return;
    e.preventDefault();
    if (step || !input.value) { reset(); input.value = ''; query(); o.onEscape?.(); } else { input.value = ''; query(); }
  }
  // in a form: Escape closes, Backspace outside text goes back a step; keys never reach app shortcuts
  formBox.addEventListener('keydown', e => {
    if (e.isComposing || e.key === 'Tab') return;
    if (e.key === 'Escape' && !e.defaultPrevented) escape(e);
    else if (e.key === 'Backspace' && !String(e.composedPath()[0].value ?? '') && back()) e.preventDefault();
    e.stopPropagation();
  });
  // a step's long list grows a page at a time as it scrolls to its end
  list.addEventListener('scroll', () => {
    const m = step && list.querySelector('.row[data-more]');
    if (m && m.getBoundingClientRect().top < list.getBoundingClientRect().bottom + 120 && want.has(m.k)) grow(want.get(m.k));
  }, {passive: true});
  crumb.addEventListener('mousedown', e => e.preventDefault()); // keep focus (and the on-screen keyboard) in the field
  crumb.addEventListener('click', () => { back(); focusTo(input); });
  // the popup is collapsed (and has no active option) while an inline field is not focused
  if (box && o.collapsible) {
    const sync = on => { shown = on; input.setAttribute('aria-expanded', String(on)); select(active); };
    input.addEventListener('focus', () => sync(true));
    input.addEventListener('blur', () => sync(false));
    shown = false; input.setAttribute('aria-expanded', 'false');
  }
  list.addEventListener('pointermove', e => {
    if (e.pointerType === 'touch') return; // a finger scrolling the list is not a hover
    const r = e.target.closest?.('.row,.act');
    if (r && r.k !== active) { follow = false; freeze(); select(r.k); }
  });
  list.addEventListener('mousedown', e => { if (e.target.closest?.('.row,.act')) e.preventDefault(); }); // keep focus in the field
  list.addEventListener('click', e => {
    const r = e.target.closest?.('.row,.act');
    if (!r) return;
    follow = false; select(r.k);
    if (r.localName === 'button') { const x = want.get(r.k); if (x) o.onAction?.(x.row, {source: x.sec.st.s.id, section: x.sec.id, pick: api}); } else accept();
  });

  /** The field names what it is asking: the step's prompt while a step is open. */
  function labels() {
    const t = step && T(step.placeholder ?? step.title);
    input.placeholder = t ?? T(o.placeholder ?? (tr => tr('Search')));
    input.setAttribute('aria-label', t ?? T(o.label ?? o.placeholder ?? (tr => tr('Search'))));
    // the field's description names a key the surface offers: not inside a step, not where there is no keyboard
    const d = hintF && !step && ui.mq('(any-pointer:fine)') ? T(hintF[0], hintF[1]) : null;
    d ? input.setAttribute('aria-description', d) : input.removeAttribute('aria-description');
  }
  function localize() {
    labels();
    list.setAttribute('aria-label', T(o.label ?? (tr => tr('Results'))));
    dlg?.setAttribute('aria-label', T(o.label ?? (tr => tr('Search'))));
    end.textContent = T(t => t('Close'));
    if (srcs && (inline || dlg.open)) paint();
    if (step) ttl.textContent = T(step.title);
  }
  offs.push(ui.i18n.watch(host, localize));
  if (dlg) {
    dlg.addEventListener('close', () => {
      if (dlg.open) return; // closed and reopened in the same turn: this event belongs to the earlier open
      release?.(); release = null; dlg.style.removeProperty('--x3pick-keep');
      ac?.abort(); token++;
      clearTimeout(settleT); clearTimeout(annT);
      reset();
      o.onClose?.(api);
    });
  }

  const api = {
    host, input, list, status, dialog: dlg,
    get isOpen() { return inline || !!dlg.open; },
    get active() { return active && want.get(active)?.row; },
    /** Open (dialog or sheet) or focus (inline) with `text` in the field; runs the sources. */
    open(text = '') {
      reset(); expanded.clear();
      input.value = text;
      if (dlg && !dlg.open) {
        // The surface is registered and the app's flags (ui.flags) frozen BEFORE focus moves into it, or the
        // flags the palette was opened for would vanish with the focus.
        ui.layers.push(dlg, {modal: true, surface: true});
        release?.(); // a close event still in flight must not leak its hold
        release = ui.flags.freeze();
        ui.dialog(dlg).show({presentation: o.presentation === 'auto' ? 'auto' : o.presentation});
      }
      focusTo(input);
      query();
    },
    close() { dlg?.close(''); },
    /** State changed (a tick): repaint rows in place; no query, nothing moves, the highlight stays. */
    refresh() { if (srcs && api.isOpen) paint(); },
    /** The set of things changed (a registry): run the sources again, keeping the highlighted row if it survives. */
    requery() { if (api.isOpen) query({keep: true}); },
    query,
    ask, back,
    /** The field's description (a key the host offers): dropped inside a step and without a fine pointer. */
    hint(f, scope) { hintF = f && [f, scope]; labels(); },
    get step() { return step; },
    /** Wire a registry: `state` events repaint in place, `registry` events re-query. Only while open. */
    track(target, {state = 'change', registry = 'registry'} = {}) {
      const a = () => api.refresh(), b = () => api.requery();
      target.addEventListener(state, a);
      target.addEventListener(registry, b);
      const off = () => { target.removeEventListener(state, a); target.removeEventListener(registry, b); };
      offs.push(off);
      return off;
    },
    dispose() {
      live.delete(api);
      ac?.abort(); token++;
      dirs?.disconnect(); clearTimeout(settleT); clearTimeout(annT); unform();
      for (const off of offs.splice(0)) off();
      release?.(); release = null;
      for (const c of ctls) c.abort();
      if (dlg) { if (dlg.open) dlg.close(''); ui.dialog(dlg).dispose(); }
      host.remove();
    },
  };
  localize();
  live.add(api);
  return api;
}

/**
 * A choice as a step: type to filter the options; picking one runs `onPick(value, option)`. The current `value` is
 * marked; `start` (default: the current value) is highlighted first. `digits`: 1-9 pick the first nine rows. `search(text,
 * {signal}) -> options | Promise<options>` finds options instead of filtering `options` (a large or remote set). `long`:
 * the current value is listed first until something is typed.
 */
export function choiceStep(ui, {title, placeholder, label = title, options = [], value, start = value, digits = false, long = false, search, onPick}) {
  const cur = ui.i18n.text(ui.doc.body, tr => tr('current'), SCOPE), is = (o, v) => String(o.value) === String(v);
  const rows = (os, q) => {
    const r = os.map((o, i) => ({id: String(o.value), title: o.label, icon: o.icon ?? (is(o, value) ? 'check' : undefined), value: is(o, value) ? cur : null, start: is(o, start), opt: o,
      ...(digits && i < 9 && {kbd: [String(i + 1)], aria: String(i + 1)})}));
    return long && !q ? r.sort((a, b) => !!b.value - !!a.value) : r;
  };
  return {
    title, placeholder, digits,
    sources: [{id: 'options', label, run: search
      ? (text, {signal} = {}) => Promise.resolve(search(text, {signal})).then(os => rows(os ?? [], text.trim()))
      : text => { const q = fold(text); return rows(options.filter(o => !q || fold(o.label).includes(q)), q); }}],
    onPick: row => onPick(row.opt.value, row.opt),
  };
}

/** A range as a step: type a number, or step it by `step` and `bigStep`. `onPick(value)`. */
export function rangeStep(ui, {title, placeholder, label = title, value = 0, min = -Infinity, max = Infinity, step = 1, bigStep = step * 10, format = String, onPick}) {
  const clamp = v => Math.min(max, Math.max(min, v));
  const t = f => ui.i18n.text(ui.doc.body, f, SCOPE);
  return {
    title, placeholder,
    sources: [{id: 'range', label: tr => `${typeof label === 'function' ? label(tr) : label} · ${format(value)}`, run: text => {
      const rows = [];
      const typed = clamp(Number(text));
      if (text.trim() && Number.isFinite(typed)) rows.push({id: 'set', title: t(tr => tr('Set to {v}', {v: format(typed)})), v: typed, icon: 'check'});
      // the signed value is isolated left-to-right ("−4px", never "4px−" in RTL); the arrow points the way the line reads
      const rtl = ui.win.getComputedStyle(ui.doc.body).direction === 'rtl';
      for (const d of [-bigStep, -step, step, bigStep]) {
        const v = clamp(value + d), none = v === value, sign = `${d > 0 ? '+' : '−'}${format(Math.abs(d))}`;
        rows.push({id: `d${d}`, title: rtl ? `\u2066${sign}\u2069` : sign, subtitle: `${rtl ? '←' : '→'} ${format(v)}`, v, icon: d > 0 ? 'add' : 'remove',
          disabled: none || undefined, why: none ? t(tr => tr(d > 0 ? 'At maximum' : 'At minimum')) : undefined});
      }
      return rows;
    }}],
    // a nudge stays open (the rows and the title show the new value); a typed number runs and leaves
    onPick: row => { const r = onPick(row.v); value = row.v; return row.id === 'set' ? r : 'stay'; },
  };
}
