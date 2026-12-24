// <x3-preferences [group]> (lazy: loaded when the first one connects): the preferences screen, built from the definitions. Narrow (phone): a grouped list, and a
// group opens as a pushed view with Back. Wide (40rem of its own width): two panes, groups beside the open group, each its own
// scroll area when the element is given a block size; in a page that scrolls, the groups stick under the viewport's top.
// A filter field finds preferences across groups. Each row shows its control and its save state (pending, error); Reset
// shows once the preference changed. A click anywhere else on the row
// operates the control (a switch flips, other controls take focus). Rendered with dodo, keyed by preference id: adding,
// removing or reordering preferences, and value changes, keep the rows, their controls, focus and scroll.
// Core loads this module, with dodo and the adaptive fields, when the first <x3-preferences> connects; it shows
// `ui.prefs`. With the keymap installed it has a "Keyboard shortcuts" section, the shortcuts editor inline in the pane (its own
// search; the screen's filter finds preferences only), and it offers Undo in a toast when toasts are.
import {driverOf} from '../internal/driver.js';
import {sheet} from './sheet.js';
import {norm as x3Norm, states as x3States, focus as x3Focus, buttons as x3Buttons, switches as x3Switches, fields as x3Fields, hidden as x3Hidden} from './sheets.js';
import {isCell, ready} from '../internal/cells.js';
import {backStep} from '../internal/back.js';
import {dodoFor} from '../internal/dodo.js';
import {install as installFields, adaptiveFields} from '../compositions/adaptive-fields/index.js';
import {hover} from './tokens.js';
import {focusTo} from './focus.js';

// Wide, two scroll areas (CSS only). Given a block size (a dialog, a flex item of a shell's main), the host is a flex column: the
// filter and the foot stay and the list and the pane each scroll inside (grid row minmax(0,1fr), min-block-size 0). In a page
// that scrolls, nothing bounds the row, so the pane is as tall as its content and scrolls with the page, and the list is
// sticky under the viewport's top, as tall as its groups up to its row and the viewport (dvh, the safe area and the reserved
// bottom), scrolling itself past that. Each area keeps its overscroll (contain) only while its scroll timeline is active, that
// is while it has something to scroll: overscroll-behavior on a scroller that fits stops the wheel reaching the page (Chromium
// and Firefox); without scroll timelines scrolls chain as usual. The list's focus ring is inset and the pane has room for its
// controls' rings (grown toward the list and the filter only), so the scrollports clip neither; the pane is positioned so
// what its rows place (hidden text) stays inside its scroll area.
export const VIEW_CSS = `
:host{display:flex;flex-direction:column;container:x3prefs/inline-size}
udom-special{display:contents}
.flab{position:relative;display:block;margin-block-end:var(--x3-space-3)}
.filter{inline-size:100%;box-sizing:border-box;padding-inline-start:2.1rem}
.si{position:absolute;inset-inline-start:.65rem;inset-block-start:50%;translate:0 -50%;pointer-events:none;color:var(--x3-fg-muted);--x3-icon-size:1.1rem;display:inline-grid}
.cols{display:grid;gap:var(--x3-space-4);align-items:start}
ul{list-style:none;margin:0;padding:0;display:grid;gap:2px}
.grp{font:inherit;color:inherit;display:flex;align-items:center;gap:var(--x3-space-2);inline-size:100%;min-block-size:max(2.75rem,var(--x3-hit,0px));padding:.5rem var(--x3-space-3);border:0;border-radius:var(--x3-radius-2);background:none;text-align:start}
${hover('.grp:hover{background:var(--x3-state-hover)}')}
.grp[aria-current=true]{background:var(--x3-surface-3);font-weight:var(--x3-weight-strong)}
.grp .lab{flex:1}
:dir(rtl) :is(.grp,.back)>x3-icon{scale:-1 1}
.grp>x3-icon:last-child,.desc,.where,.empty{color:var(--x3-fg-muted)}
h2{font-size:var(--x3-text-lg);margin:0 0 var(--x3-space-2)}
h2:focus{outline:none}
.back{align-self:start;min-block-size:max(var(--x3-control-h),var(--x3-hit,0px));margin-block-end:var(--x3-space-2)}
.rows{display:grid;grid-template-columns:minmax(0,1fr) auto auto;column-gap:var(--x3-space-3);--x3-field-inline-size:12rem}
.row{grid-column:1/-1;display:grid;grid-template-columns:subgrid;align-items:center;padding:calc(var(--x3-space-3) + var(--x3-space-2)) var(--x3-space-2);border-radius:var(--x3-radius-2);cursor:pointer}
${hover('.row:hover{background:var(--x3-state-hover)}')}
.row x3-select,.row button{cursor:pointer}
.row input:not([type=range],[type=color]){cursor:text}
.row udom-special{display:grid!important;justify-items:end;grid-column:2} /* dodo writes an inline display:contents */
.empty{grid-column:1/-1}
.txt{min-inline-size:0;display:grid;gap:2px;justify-items:start;overflow-wrap:break-word}
.top{justify-self:stretch;display:flex;align-items:center;justify-content:space-between;gap:var(--x3-space-2)}
.desc,.where,.hint,.err,.crumb,.meta{font-size:var(--x3-text-sm)}
.hint,.err,.meta{display:flex;align-items:center;flex-wrap:wrap;gap:.3rem}
.hint,.crumb{color:var(--x3-fg-muted)}
.meta{min-block-size:1.75rem;display:flex;align-items:center} /* Reset is always laid out (hidden until the preference changes), so a commit never moves the rows below, wrapped or not */
.meta:not(.on){visibility:hidden}
.reset{position:relative;block-size:1.75rem;min-block-size:0;padding-inline:var(--x3-space-2)}
.reset::after{content:"";position:absolute;inset:min(0px,calc((1.75rem - var(--x3-hit,0px))/2)) 0}
.foot{display:flex;flex-wrap:wrap;gap:var(--x3-space-2);align-items:center;justify-content:flex-end;margin-block-start:var(--x3-space-3)}
.foot:empty{display:none}
.undo{margin:0;display:flex;gap:var(--x3-space-2);align-items:center;color:var(--x3-fg-muted);font-size:var(--x3-text-sm)}
[data-state=error]{color:var(--x3-danger-text)}
.mark{--x3-icon-size:1rem}
.spin{display:inline-block;inline-size:.8rem;block-size:.8rem;border-radius:50%;border:2px solid var(--x3-line-strong);border-block-start-color:var(--x3-fg-muted);animation:x3set-spin .8s linear infinite}
@media (forced-colors:active){
  .si,.grp>x3-icon:last-child{color:CanvasText}
  .grp[aria-current=true]{background:Highlight;color:HighlightText}
  .grp[aria-current=true]>x3-icon:last-child{color:HighlightText}
  .grp[aria-current=true]:focus-visible{outline-color:HighlightText}
}
@keyframes x3set-spin{to{rotate:1turn}}
@keyframes x3set-contain{from,to{overscroll-behavior:contain}}
@supports (animation-timeline:scroll()){@container x3prefs (min-width:40rem){.cols[data-view] :is(nav,.pane){animation:x3set-contain auto linear both;animation-timeline:scroll(self)}}}
@media (prefers-reduced-motion:reduce){.spin{animation:none}}
.cols[data-view=list] .pane,.cols[data-view=group] nav{display:none}
@container x3prefs (max-width:30rem){
  .rows{grid-template-columns:minmax(0,1fr) auto}
  .txt{grid-column:1}
  .row:not([data-i]) .txt{grid-column:1/-1}
  .row:not([data-i]) udom-special{grid-column:1/-1;grid-row:2;justify-items:start;min-inline-size:0} /* a switch or swatch stays trailing on the label row */
  .row:not([data-i]) udom-special>*{inline-size:100%;box-sizing:border-box}
  .row udom-special>[type=color]{inline-size:3rem}
  .x3f-range input{flex:1;min-inline-size:0}
}
@container x3prefs (min-width:40rem){
  .cols{grid-template-columns:minmax(11rem,15rem) 1fr;grid-template-rows:minmax(0,1fr);align-items:stretch;flex:1 1 auto;min-block-size:0}
  .cols[data-view] :is(nav,.pane){display:block;min-block-size:0;overflow:auto}
  .grp:focus-visible{outline-offset:calc(-1 * var(--x3-focus-width))}
  .pane{position:relative;--r:calc(var(--x3-focus-width) + var(--x3-focus-offset));padding:var(--r);margin-block-start:calc(-1 * var(--r));margin-inline-start:calc(-1 * var(--r))}
  nav{align-self:start;position:sticky;inset-block-start:calc(var(--x3-inset-top) + var(--x3-space-3));max-block-size:min(100%,100dvh - var(--x3-inset-top) - var(--x3-reserve-bottom) - 2 * var(--x3-space-3))}
  .back,.chev{display:none}
}
`;


const read = v => { try { return isCell(v) ? (ready(v) ? v.getValue() : undefined) : v; } catch { return undefined; } };
const text = v => String(read(v) ?? '');
const fold = s => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const WORST = {ready: 0, pending: 1, error: 2};
const OPERABLE = 'button,input,x3-select';
const defined = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v != null)); // dodo writes every attr it is given
const KEYS = {}; // the shortcuts section as the open group: never equal to a group label (the API names it by its label)

/** Render the preferences screen into `el` with dodo (the app's `install(document, {dodo})`, else the shared one): resolves `{group, open(group), dispose()}`, or null once `live()` says the element left. */
export const connect = (el, ui, live) => dodoFor(ui.options.dodo).then(kit => (live() ? mount(el, ui, kit) : null));

function mount(el, ui, {dodo: {h, reconcile, special}, watch}) {
  const offs = [], win = ui.win, p = ui.prefs, fl = installFields(ui), km = driverOf('keymap', el), toast = driverOf('toast', el);
  let group = null, view = 'list', q = '', gen = 0, paneKey, narrow = false, undo = null, countT = 0, resetting = null, showing; // showing: the group on screen (null: the list), as `x3-preferences-group` last said
  const ac = new win.AbortController();
  const last = new Map(), saved = new Set(), savedIds = new Set(), nums = new Map();
  const root = el.shadowRoot ?? el.attachShadow({mode: 'open'});
  const r = root; // the group list, the filter, the adaptive controls (switches, fields), Reset, the live lines
  r.adoptedStyleSheets = [x3Norm(r), x3States(r), x3Focus(r), x3Buttons(r), x3Switches(r), x3Fields(r), x3Hidden(r), adaptiveFields(r), VIEW_SHEET(r)];
  const T = f => String(ui.i18n.text(el, f, 'x3.preferences'));
  // where a value lives, in its store's words (`store.where`, text or a cell), shown when it differs from the default scope's
  const where = d => { const st = p.storeOf(d.id); return st && st !== p.stores[p.scope] && st.where != null ? text(st.where) : ''; };
  const $ = s => root.querySelector(s);
  const icon = key => h('x3-icon').attrs({key});
  const num = id => nums.get(id) ?? nums.set(id, nums.size).get(id);
  // one polite region and one alert for the whole screen (a region per row would be dozens of empty ones)
  const say = (text, c = '.live') => { const s = $(c); if (s) { s.textContent = ''; s.textContent = text; } };
  const targetOf = id => [...root.querySelectorAll('.row')].find(r => r.dataset.id === id)?.querySelector('udom-special')?.target;
  const firstTarget = () => root.querySelector('.row udom-special')?.target;
  // A preference's control: made once per definition (and language), then it follows its cell; aborted on removal.
  const control = special({
    update(host, [d]) {
      host.ac?.abort();
      const ac = host.ac = new ui.win.AbortController(), cell = p.cell(d.id);
      const c = fl.control(d, {cell, set: v => { edit(); return p.set(d.id, v); }, surface: 'row', signal: ac.signal});
      host.target = c && (c.matches(OPERABLE) ? c : c.querySelector(OPERABLE));
      // its description, where it is kept, the save state and the error
      host.target?.setAttribute('aria-describedby', ['v', 'd', 'w', 's', 'e'].map(k => `x3set-${k}${num(d.id)}`).join(' '));
      if (c) host.replaceChildren(c); else reconcile(host, [watch(cell, v => h('span', fl.format(d, v)).classes('desc'))]);
    },
    detach(host) { host.ac?.abort(); reconcile(host, []); },
  });
  // the shortcuts editor records keys: offered with a fine pointer, or once a key has been used (the keymap's own rule)
  const fine = () => ui.mq('(any-pointer: fine)');
  const keysOn = () => !!km && (km.keyboard || fine());
  const keysLabel = () => T(t => t('Keyboard shortcuts'));
  const named = g => (g === KEYS ? keysLabel() : g); // the open group as the API says it
  const groupOf = g => (g != null && keysOn() && g === keysLabel() && !p.list().some(d => text(d.group) === g) ? KEYS : g);
  const bk = backStep(win, () => back()); // Android Back leaves a pushed group like the Back button, before it leaves the screen
  offs.push(() => bk.dispose());
  const edit = () => { if (resetting) resetting.edited = true; }; // an edit while Reset all is still saving: no Undo once it settles
  const open = g => { if (g == null) view = 'list'; else { group = groupOf(g); view = 'group'; } render(); }; // null: back to the list of groups (narrow)
  const on = (type, fn) => { p.addEventListener(type, fn); offs.push(() => p.removeEventListener(type, fn)); };
  on('registry', () => render());
  const kb = () => render();
  if (km?.addEventListener) { km.addEventListener('keyboard', kb); offs.push(() => km.removeEventListener('keyboard', kb)); }
  const snap = () => JSON.stringify(p.list().map(d => p.cell(d.id).getValue()));
  on('change', () => { // values, save states and `when` (batched per microtask); the next edit ends an inline Undo
    if (undo?.snap && snap() !== undo.snap) undo = null;
    render();
  });
  offs.push(ui.i18n.watch(el, () => { gen++; render(); }));
  // narrow = the container query's own width (40rem): in the list view nothing is current until a group opens
  const isNarrow = () => el.getBoundingClientRect().width < 40 * (parseFloat(win.getComputedStyle(el.ownerDocument.documentElement)?.fontSize) || 16);
  if (win.ResizeObserver) {
    let raf = 0; // render after the observer's turn: its own layout change must not loop it
    const ro = new win.ResizeObserver(() => { raf ||= win.requestAnimationFrame(() => { raf = 0; const n = isNarrow(); if (n !== narrow) { narrow = n; render(); } }); });
    ro.observe(el);
    offs.push(() => { ro.disconnect(); win.cancelAnimationFrame(raf); });
  }
  offs.push(() => { clearTimeout(countT); saved.forEach(clearTimeout); ac.abort(); });
  narrow = isNarrow();
  if (el.hasAttribute('group')) open(el.getAttribute('group')); else render();
  if ($('.filter')) fl.reveal($('.filter'), ac.signal);
  return {
    get group() { return named(group); },
    open,
    resetAll,
    dispose() { offs.splice(0).forEach(f => f()); reconcile(root, null); },
  };

  // a save state: an icon (error) or a spinner (pending), and words
  function mark(cls, s, words) {
    const sign = s === 'error' ? icon('error') : s === 'pending' ? h('span').classes('spin').attrs({'aria-hidden': 'true'}) : null;
    return h('span', sign, words ? h('span', words) : null).classes(cls).data({state: s});
  }
  function btn(cls, f, kids, click, attrs) { return h('button', kids).classes(...cls.split(' ')).attrs(defined({type: 'button', 'data-f': f, ...attrs})).on({click}); }

  function render() {
    if (ui.disposed) return; // the registries went with the ui (a demo frame torn down): its document may be gone
    const all = p.list(), groups = [...new Set(all.map(d => text(d.group)))], worst = new Map(), news = [];
    const keys = keysOn();
    if (!groups.includes(group) && !(keys && group === KEYS)) group = groups[0] ?? (keys ? KEYS : null);
    const inKeys = group === KEYS && !q;
    for (const d of all) {
      const g = text(d.group), s = p.status(d.id).getValue().state;
      if (WORST[s] > WORST[worst.get(g) ?? 'ready']) worst.set(g, s);
      if (s === 'error' && last.get(d.id) !== 'error') news.push([`${text(d.label)}: ${T(t => t('Not saved: {reason}', {reason: p.status(d.id).getValue().reason}))}`, '.alert']);
      if (last.get(d.id) === 'pending' && s === 'ready') { // "Saved": shown for a moment, announced once
        savedIds.add(d.id);
        news.push([`${text(d.label)}: ${T(t => t('Saved'))}`]);
        const t = setTimeout(() => { savedIds.delete(d.id); saved.delete(t); if (el.isConnected) render(); }, 2500);
        saved.add(t);
      }
      last.set(d.id, s);
    }
    const words = fold(q).split(/\s+/).filter(Boolean);
    const shown = words.length
      ? all.filter(d => { const s = fold([d.label, d.group, d.description, ...d.keywords].map(text).join(' ')); return words.every(w => s.includes(w)); })
      : all.filter(d => text(d.group) === group);
    const finder = !driverOf('app-search', el); // app search is the screen's one finder when the app has it
    const title = T(t => t('Preferences')), find = T(t => t('Filter preferences'));
    const changed = all.filter(d => p.changed(d.id));

    const item = (label, g) => {
      const s = worst.get(g) ?? 'ready', say = s === 'error' ? T(t => t('Not saved')) : s === 'pending' ? T(t => t('Saving…')) : null;
      const current = g === group && !q && !(narrow && view === 'list');
      const run = () => {
        q = ''; clear(); view = 'group'; group = g; render();
        if ($('.back').checkVisibility?.()) focusTo($('h2'), {quiet: true}); // pushed: focus moves to the group's heading
        else $('h2').scrollIntoView?.({block: 'nearest'}); // beside a sticky list in a page scrolled down: the group's top comes into view
      };
      return h('li', h('button', h('span', label).classes('lab'), mark('mark', s, ''), icon('chevron-right').classes('chev')).classes('grp').on({click: run})
        .attrs(defined({type: 'button', 'data-g': g === KEYS ? null : g, 'data-keys': g === KEYS ? '' : null, 'aria-current': current ? 'true' : null, 'aria-description': say}))).key(g === KEYS ? '\0keys' : g);
    };
    const list = groups.map(g => item(g, g));
    if (keys) list.push(item(keysLabel(), KEYS));

    reconcile(root, [
      finder ? h('div', h('x3-icon').classes('si').attrs({key: 'search', 'aria-hidden': 'true'}),
        h('input').classes('filter').attrs({type: 'search', placeholder: find, 'aria-label': find}).on({input: e => { q = e.target.value.trim(); render(); announce(); }})).classes('flab').key('flab') : null,
      h('div',
        h('nav', h('ul', list)).attrs({'aria-label': title}),
        h('section',
          h('button', icon('chevron-left'), h('span', title)).classes('back', 'x3-quiet').attrs({type: 'button', 'aria-label': T(t => t('Back to Preferences'))}).on({click: back}),
          h('h2', words.length ? title : named(group) ?? '').attrs({id: 'x3set-h', tabindex: '-1'}),
          inKeys ? h('x3-keymap-editor').attrs({region: 'none'}).key('keys') // the pane's section, named by its heading, is the region
            : h('div', shown.map(d => row(d, words.length > 0)), words.length && !shown.length ? h('p', T(t => t('No preferences match “{q}”', {q}))).classes('empty') : null).classes('rows').key('rows'),
        ).classes('pane').attrs({'aria-labelledby': 'x3set-h'}),
      ).classes('cols').data({view: q ? 'group' : view}),
      h('div',
        undo ? h('p', undo.msg, undo.run ? btn('x3-quiet', 'undo', T(t => t('Undo reset')), restore) : null).classes('undo').key('undo') : null,
        changed.length && !inKeys && el.getAttribute('reset-all') !== 'none' ? btn('x3-quiet', 'all', T(t => t('Reset all')), resetAll).key('all') : null).classes('foot'),
      h('p').classes('x3-sr-only', 'live').attrs({role: 'status'}),
      h('p').classes('x3-sr-only', 'alert').attrs({role: 'alert'}),
    ]);
    for (const [t, c] of news) say(t, c);
    const pk = q ? '\0q' : group; // another group, or the filter's results: the pane (its own scroll area when wide) starts at its top
    if (pk !== paneKey) { paneKey = pk; const pn = $('.pane'); if (pn) pn.scrollTop = 0; }
    // the group showing changed (null: the list of groups): an app that keeps its own history or Back follows it
    const now = narrow && view === 'list' && !q ? null : named(group);
    if (now !== showing) {
      const first = showing === undefined;
      showing = now;
      if (!first) el.dispatchEvent(new win.CustomEvent('x3-preferences-group', {bubbles: true, composed: true, detail: {group: now}}));
    }
    bk.set(narrow && view === 'group' && !q);
    // a failed save marks the control invalid (once per failure: a control's own invalid mark is left alone)
    for (const r of root.querySelectorAll('.row')) {
      const c = r.querySelector('udom-special'), bad = p.status(r.dataset.id).getValue().state === 'error';
      if (c && bad !== !!c.bad) { c.bad = bad; if (bad) c.target?.setAttribute('aria-invalid', 'true'); else c.target?.removeAttribute('aria-invalid'); }
    }
  }

  // the filter's result count, said once typing pauses
  function announce() {
    clearTimeout(countT);
    countT = setTimeout(() => {
      if (!q) return say('');
      const n = root.querySelectorAll('.rows .row').length;
      say(n ? T(t => t('Preferences found: {n}', {n})) : T(t => t('No preferences match “{q}”', {q})));
    }, 400);
  }

  function clear() { const f = $('.filter'); if (f) f.value = ''; }

  function back() {
    const was = group;
    q = ''; clear(); view = 'list'; render();
    focusTo([...root.querySelectorAll('.grp')].find(b => (was === KEYS ? 'keys' in b.dataset : b.dataset.g === was)));
  }

  /**
   * Reset all, at once (no question: Undo is the way back): the cells show their defaults, focus goes to Undo (a toast when
   * the app has one, else an inline line until the next edit) without waiting for the stores, and the outcome is said
   * once every write has settled: what did not reset keeps its Reset, and only what did reset can be undone.
   */
  async function resetAll() {
    const ids = p.list().filter(d => p.changed(d.id)).map(d => d.id);
    if (!ids.length) return;
    const old = ids.map(id => [id, p.cell(id).getValue()]);
    const writes = Promise.all(ids.map(id => p.set(id, undefined)));
    const back = list => Promise.all(old.filter(([id]) => list.includes(id)).map(([id, v]) => p.set(id, v))).then(() => say(T(t => t('Preferences restored'))));
    const u = undo = toast ? null : {msg: T(t => t('Saving…')), run: () => back(ids)}, r = resetting = {edited: false};
    render();
    focusTo(toast ? firstTarget() ?? $('.grp') : $('[data-f=undo]'));
    const res = await writes, bad = ids.filter((_, i) => !res[i].ok);
    resetting = null;
    if (!el.isConnected) return;
    const msg = bad.length ? T(t => t('Preferences not reset: {n} ({reason})', {n: bad.length, reason: p.status(bad[0]).getValue().reason})) : T(t => t('All preferences reset'));
    say(msg);
    if (toast && !bad.length) return toast.show(msg, r.edited ? {} : {undo: () => back(ids)});
    if (!toast && undo !== u) return;
    const good = ids.filter(id => !bad.includes(id)), lost = root.activeElement?.dataset.f === 'undo';
    undo = {msg, run: good.length && !r.edited ? () => back(good) : null, snap: snap()};
    render();
    if (lost && !good.length) focusTo(targetOf(bad[0]) ?? $('.grp'));
  }
  function restore() {
    const u = undo;
    undo = null;
    u.run();
    render();
    focusTo(firstTarget() ?? $('.grp'));
  }

  function row(d, filtering) {
    const st = p.status(d.id).getValue(), name = text(d.label), n = num(d.id), id = k => `x3set-${k}${n}`;
    const err = st.state === 'error' ? T(t => t('Not saved: {reason}', {reason: st.reason})) : '';
    const hint = st.state === 'pending' ? T(t => t('Saving…')) : savedIds.has(d.id) && st.state === 'ready' ? T(t => t('Saved')) : '';
    // the whole row operates the control: a switch flips, anything else takes focus
    const click = e => {
      const c = e.currentTarget.querySelector('udom-special'), target = c?.target;
      if (!target || c.contains(e.target) || e.target.closest('.reset')) return;
      if (target.getAttribute('role') === 'switch') target.click();
      focusTo(target);
    };
    const reset = e => { e.stopPropagation(); edit(); focusTo(targetOf(d.id)); p.set(d.id, undefined); };
    return h('div',
      h('div',
        h('span', h('span', name).classes('lab'),
          h('span', btn('reset x3-plain', null, T(t => t('Reset')), reset, {'aria-label': T(t => t('Reset {label}', {label: name}))})).classes(...(p.changed(d.id) ? ['meta', 'on'] : ['meta']))).classes('top'),
        d.type === 'color' ? h('span', fl.format(d, p.cell(d.id).getValue())).classes('x3-sr-only').attrs({id: id('v')}) : null, // the value, said by the swatch (its description)
        d.description ? h('span', text(d.description)).classes('desc').attrs({id: id('d')}) : null,
        filtering ? h('span', text(d.group)).classes('crumb') : null,
        where(d) ? h('span', where(d)).classes('where').attrs({id: id('w')}) : null, // the store's own word (`where`), only when it is not the default scope's store
        mark('hint', st.state === 'pending' ? 'pending' : 'ready', hint).attrs({id: id('s')}),
        h('span', st.state === 'error' ? icon('error') : null, err ? h('span', err) : null).classes('err').data({state: err ? 'error' : 'ready'}).attrs({id: id('e')}),
      ).classes('txt'),
      control(d, gen),
    ).classes('row').data({id: d.id}).attrs(defined({'data-i': d.type === 'toggle' || d.type === 'color' ? '' : null})).key(d.id).on({click});
  }
}

// the sheets (one copy per document)
const VIEW_SHEET = /* @__PURE__ */ sheet(VIEW_CSS);
