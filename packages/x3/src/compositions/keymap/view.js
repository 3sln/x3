// The keymap editor's screen (lazy: loaded when the first <x3-keymap-editor> connects), rendered with dodo.
// Every listed command (and every other binding record), grouped, with its shortcuts and the contexts they apply in
// (chips; the live ones highlighted). A row holds several shortcuts; an unbound command shows an "Add shortcut"
// slot. Record a chord or a two-key sequence with the SAME identity rule the matcher uses (kb.identify), see it
// refused with a reason (reserved, prefix, invalid) or resolve a clash (use here, swap). A shortcut opens a small
// panel: change its keys, remove it, its value for a choice or a range, and (Advanced) the condition it works under.
// Every change is saved at once through the keymap driver. Rows are keyed by command and shortcuts by record and
// index, so focus, scroll, an open panel and a recording in progress survive binding changes from elsewhere.
// Fully keyboard operable: Tab to a row's buttons, Enter or Space to start, press the shortcut, Escape cancels.
// Recording needs a keyboard: without a fine pointer, and until the session has seen a key (km.keyboard), the recorders are
// aria-disabled (still focusable) and say why when pressed.
import {sheet} from '../../core/sheet.js';
import {norm as x3Norm, states as x3States, focus as x3Focus, kbd as x3Kbd, buttons as x3Buttons, fields as x3Fields, details as x3Details, hidden as x3Hidden} from '../../core/sheets.js';
import {chips, toData} from '../../core/flags.js';
import {backStep} from '../../internal/back.js';
import {hover} from '../../core/tokens.js';
import {focusTo} from '../../core/focus.js';

const cellOr = v => (v && typeof v.onDirty === 'function' ? v.getValue() : v);
/** The one field a shortcut may carry a value for: a command whose params are a single choice, toggle, range or number. */
const argOf = s => (s?.params?.length === 1 && ['choice', 'toggle', 'range', 'number'].includes(s.params[0].type) ? s.params[0] : null);

export const EDITOR_CSS = `
:host{display:block;color:var(--x3-fg);container-type:inline-size}
.ff{position:var(--x3km-sticky,relative);inset-block-start:var(--x3km-pin,0px);z-index:1;display:flex;gap:var(--x3-space-2);align-items:center;background:var(--x3km-bg,transparent);padding-block:var(--x3km-pad,0px) var(--x3-space-2);margin-block-end:var(--x3-space-2)}
.fw{position:relative;flex:1;min-inline-size:0}
.f{inline-size:100%;box-sizing:border-box;padding-inline-start:2.1rem;min-block-size:max(2rem,var(--x3-hit))}
:host([flat]) .f{border-color:transparent;background:transparent}
:host([flat]) .ff[data-rows]{border-block-end:1px solid var(--x3-line)}
.si{position:absolute;inset-inline-start:.65rem;inset-block-start:50%;translate:0 -50%;pointer-events:none;color:var(--x3-fg-muted);--x3-icon-size:1.1rem;display:inline-grid}
h3{margin:var(--x3-space-4) 0 var(--x3-space-1);font-size:var(--x3-text-sm);color:var(--x3-fg-muted);font-weight:var(--x3-weight-strong)}
ul{list-style:none;margin:0;padding:0}
li{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:var(--x3-space-1) var(--x3-space-2);align-items:center;min-block-size:2.75rem;padding:var(--x3-space-2) 0}
.keys{grid-column:1;display:flex;flex-wrap:wrap;gap:.25rem;justify-content:flex-start;color:var(--x3-fg-muted);font-size:var(--x3-text-sm)}
@container (min-width:22rem){li{grid-template-columns:minmax(0,1fr) auto auto;padding-block:var(--x3-space-1);border-block-end:1px solid var(--x3-line)}.keys{grid-column:auto;justify-content:flex-end}}
button{border:0}
button kbd{display:inline-flex}
.seq{display:inline-flex;gap:.3rem;align-items:center;direction:ltr;unicode-bidi:isolate}
.k{display:inline-flex;gap:.3rem;align-items:center;min-block-size:max(2rem,var(--x3-hit));padding:0 .35rem;font-size:var(--x3-text-sm)}
.k[aria-expanded=true]{background:var(--x3-surface-2)}
kbd{padding:0 .5em;border:1px solid var(--x3-line-strong);border-block-end-width:2px;background:var(--x3-surface-1);color:var(--x3-fg);font-size:1em;font-weight:var(--x3-weight-strong)}
.arg{color:var(--x3-fg);direction:ltr;unicode-bidi:isolate}
.acts{display:flex;gap:.25rem;grid-column:-2/-1;justify-self:end}
.acts button{min-block-size:max(2rem,var(--x3-hit));min-inline-size:max(2rem,var(--x3-hit));padding:0 .5rem;font-size:var(--x3-text-sm);color:var(--x3-fg-muted)}
.acts button[aria-disabled=true]{opacity:.5}
${hover('li:not(:hover,:focus-within) .add:not([data-slot]){opacity:0}')}
.ctx{display:inline-block;margin-inline-start:.4rem;padding:.05rem .45rem;border-radius:999px;background:var(--x3-surface-2);color:var(--x3-fg-muted);font-size:var(--x3-text-xs)}
.ctx[data-live]{background:var(--x3-accent-soft);color:var(--x3-accent-soft-ink)}
.mine{margin-inline-start:.4rem;color:var(--x3-accent-text);font-size:var(--x3-text-xs)}
.msg,.pan{grid-column:1/-1;display:flex;flex-wrap:wrap;gap:var(--x3-space-2);align-items:center;padding:.4rem .6rem;border-radius:var(--x3-radius-2);font-size:var(--x3-text-sm)}
.pan{padding-inline:0;margin-inline-start:var(--x3-space-4)}
.msg{background:var(--x3-warning-soft);color:var(--x3-warning-text)}
.msg[data-info]{background:var(--x3-surface-2);color:var(--x3-fg-muted)}
.pan label{display:inline-flex;gap:.4rem;align-items:center;min-block-size:max(2rem,var(--x3-hit))}
.pan button,.pan select,.pan input:not([type=radio]){min-block-size:max(2rem,var(--x3-hit))}
summary{display:flex;align-items:center;min-block-size:max(2rem,var(--x3-hit));cursor:pointer}
.pan input[type=number]{inline-size:6rem}
details{flex-basis:100%}
details>div{display:grid;gap:var(--x3-space-2);padding-block:var(--x3-space-2)}
fieldset{display:grid;gap:.35rem;margin:0;padding:0;border:0}
.note,.empty{margin-block:var(--x3-space-2);color:var(--x3-fg-muted);font-size:var(--x3-text-sm)}
.foot{display:flex;flex-wrap:wrap;gap:var(--x3-space-2);align-items:center;justify-content:flex-end}
.undo{margin:0;display:flex;gap:var(--x3-space-2);align-items:center;color:var(--x3-fg-muted);font-size:var(--x3-text-sm)}
@media (forced-colors:active){.si{color:CanvasText}button{border:1px solid ButtonText}.ctx[data-live]{border:1px solid Highlight}.msg{border:1px solid CanvasText}kbd{border-color:CanvasText}}
`;

const MODS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'AltGraph', 'CapsLock', 'OS', 'Fn', 'FnLock']);
const HARD = ['invalid', 'reserved', 'prefix'];
const SEQ_WAIT = 900;
const fold = s => String(s).normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase();
const flat = d => (typeof d === 'string' ? d : d?.not && typeof d.not === 'string' ? `!${d.not}` : null); // a term: 'x' | '!x'
const defined = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v != null && v !== false)); // dodo writes every attr it is given
/** A condition as {mode: 'all'|'any', terms: {id: 'on'|'off'}}, or null when it is not one flat list of flags. */
function picked(d) {
  if (d == null) return null;
  const [mode, xs] = typeof d === 'string' || d.not ? ['all', [d]] : d.all ? ['all', d.all] : ['any', d.any];
  const terms = {};
  for (const x of xs) { const t = flat(x); if (!t) return null; terms[t.replace('!', '')] = t[0] === '!' ? 'off' : 'on'; }
  return {mode, terms};
}
const unpick = ({mode, terms}) => ({[mode]: Object.entries(terms).filter(([, v]) => v).map(([id, v]) => (v === 'off' ? {not: id} : id))});

/**
 * Render the editor into `el` for keymap `km` with dodo (`{dodo}` from internal/dodo.js):
 * returns `{render(), reveal(name), dispose()}`. `el.filter` (a `(row) => boolean`) hides rows.
 */
export function mount(el, ui, km, {dodo: {h, reconcile}}) {
  const doc = el.ownerDocument, win = doc.defaultView, kb = ui.bindings;
  const root = el.shadowRoot ?? el.attachShadow({mode: 'open'});
  const r = root;
  r.adoptedStyleSheets = [x3Norm(r), x3States(r), x3Focus(r), x3Kbd(r), x3Buttons(r), x3Fields(r), x3Details(r), x3Hidden(r), EDITOR_SHEET(r)];
  const main = doc.createElement('div'), status = doc.createElement('p');
  status.className = 'x3-sr-only';
  status.setAttribute('role', 'status');
  root.replaceChildren(main, status);
  const msgs = new Map(), offs = [];
  let rec = null, ended = null, queued = false, q = '', undo = null;
  const bk = backStep(win, () => { // Android Back (or a screen reader's escape) steps back as Escape does: a recording, else the open panel
    if (rec) { const t = rec; endRec(); msgs.delete(t.row); render(); return focus(t.f); }
    const o = open;
    if (o) { open = null; render(); focus(o.rec ? `k:${o.rec.id}:${o.i}` : `add:${o.row}`); }
  });
  let open = null; // the panel: {row, rec?, i?, combos?, args?, when?} (no rec: a draft for a new record)
  const tr = (id, params) => String(ui.i18n.for(el, 'x3.keymap')(id, params));
  // its own region named "Keyboard shortcuts", unless the host names it (region="none": a dialog, a preferences section)
  if (el.getAttribute('region') !== 'none') { main.setAttribute('role', 'region'); main.setAttribute('aria-label', tr('Keyboard shortcuts')); }
  const fmt = combo => kb.format(combo, {t: w => tr(w)});
  const shown = combos => [].concat(combos).map(fmt).join(', ');
  const btn = (cls, f, kids, click, attrs) => h('button', kids).classes(cls.split(' ')).attrs(defined({type: 'button', 'data-f': f, ...attrs})).on({click});
  const msgId = r => `msg:${r.id}`;
  // what describes a recorder: the row's message (a refusal, a clash, why it is off), else the footer's reason
  const aria = r => ({'aria-describedby': msgs.has(r.id) ? msgId(r) : r.recs.some(e => e.keys.length) ? null : `ns:${r.id}`});
  const say = text => { status.textContent = ''; status.textContent = text; };
  const focus = f => focusTo(root.querySelector(`[data-f="${CSS.escape(f)}"]`) ?? root.querySelector('.f'));
  // recording needs a keyboard: a fine pointer (a desktop), or a hardware key seen this session
  const canRecord = () => km.keyboard || ui.mq('(any-pointer: fine)');
  const schedule = () => {
    if (queued) return;
    queued = true;
    queueMicrotask(() => { queued = false; if (el.isConnected) render(); });
  };
  const on = (target, type, fn) => { if (target) { target.addEventListener(type, fn); offs.push(() => target.removeEventListener(type, fn)); } };
  // bindings, the layer, registrations and flags (live chips) all re-render: rows are keyed, so nothing is lost
  on(kb, 'change', schedule); on(ui.commands, 'registry', schedule); on(kb, 'live', schedule);
  on(km, 'change', () => { const u = km.user(); if (undo && (Object.keys(u.change).length || u.add.length)) undo = null; schedule(); }); // the next edit ends Undo
  on(km, 'keyboard', schedule); // a key seen: the recorders appear
  offs.push(ui.i18n.watch(el, () => render()));
  offs.push(km.avoid(prefix => [...root.querySelectorAll(`.k[data-first="${CSS.escape(prefix)}"]`)].map(b => b.getBoundingClientRect())));
  kb.loadReserved().then(() => { if (el.isConnected) render(); });
  render();

  return {
    render,
    /** Scroll command `name`'s row into view and focus its Add button. */
    reveal(name) {
      if (q) { q = ''; render(); }
      const b = root.querySelector(`[data-f="add:${CSS.escape(name)}"]`);
      b?.scrollIntoView?.({block: 'nearest'});
      focusTo(b);
    },
    dispose() {
      endRec(); bk.dispose();
      ended?.offUp(); ended = null;
      offs.splice(0).forEach(f => f());
      reconcile(main, null);
    },
  };

  /** The rows: one per command the user may bind (listed, or with keys), then one per record of no command. */
  function rowsOf() {
    const cmds = ui.commands, all = kb.list(), rows = [];
    for (const s of cmds?.list({all: true}) ?? []) {
      const recs = all.filter(e => e.command === s.name);
      if (s.label && (s.listed || recs.some(e => e.keys.length || e.custom))) rows.push({id: s.name, command: s.name, label: String(s.label), group: s.group, s, recs});
    }
    for (const e of all) if (!e.command || !cmds?.has(e.command)) rows.push({id: e.id, command: null, label: String(e.label ?? e.id), group: e.group, recs: [e]});
    return rows;
  }

  function render() {
    const fq = fold(q), groups = new Map(), list = kb.list();
    let custom = false;
    const live = id => list.find(x => x.id === id)?.live;
    for (const r of rowsOf()) {
      r.keys = r.recs.flatMap(e => e.keys);
      custom ||= r.recs.some(e => e.custom);
      if (el.filter && el.filter(r) === false) continue;
      if (fq && !fold([r.label, r.group, ...r.recs.flatMap(e => e.whenLabels), ...(r.s?.whenLabels ?? [])].join(' ')).includes(fq)) continue;
      (groups.get(r.group) ?? groups.set(r.group, []).get(r.group)).push(r);
    }
    const find = tr('Search keyboard shortcuts'), keyed = canRecord();
    reconcile(main, [
      h('div', h('div', h('x3-icon').classes('si').attrs({key: 'search', 'aria-hidden': 'true'}),
        h('input').classes('f').attrs({type: 'search', placeholder: find, 'aria-label': find}).props({value: q})
          .on({input: e => { q = e.target.value; render(); }, keydown: e => { if (e.key === 'Escape' && q) { e.preventDefault(); e.stopPropagation(); q = ''; render(); } }})).classes('fw'),
        h('slot').attrs({name: 'end'})).classes('ff').attrs(defined({'data-rows': groups.size ? '' : null})).key('ff'),
      keyed ? null : h('p', tr('Recording a shortcut needs a keyboard: connect one to add or change shortcuts.')).classes('note').key('note'),
      [...groups].map(([group, rows]) => h('section', h('h3', group), h('ul', rows.map(r => row(r, live)))).attrs(defined({'aria-label': group})).key(`g:${group}`)),
      groups.size ? null : h('p', tr('No shortcuts found')).classes('empty'),
      // only what the moment needs: why recording is off, or how to finish a recording in progress
      rec ? h('p', tr('Recording. Press the shortcut. Escape cancels and Backspace unassigns.')).classes('note').attrs({id: 'note'}) : null,
      h('div',
        undo ? h('p', tr('All shortcuts reset'), btn('x3-quiet', 'undo', tr('Undo reset'), () => { km.restore(undo.layer); undo = null; say(tr('Shortcuts restored')); render(); focus('all'); })).classes('undo').key('undo') : null,
        custom ? btn('x3-quiet', 'all', tr('Reset all'), resetAll).key('all') : null).classes('foot'),
    ]);
    bk.set(!!(rec || open));
  }

  /** Reset all: ask first, then offer Undo (a toast when the app has one, else inline until the next edit). */
  async function resetAll() {
    const layer = km.user(), n = Object.keys(layer.change).length + layer.add.length;
    const ok = await ui.confirm({title: tr('Reset all shortcuts?'), body: tr('Your {n} saved changes are discarded and every shortcut goes back to the app\'s.', {n}), confirm: tr('Reset all'), danger: true});
    if (!ok || !el.isConnected) return focus('all');
    msgs.clear(); open = null; km.reset();
    say(tr('All shortcuts reset'));
    if (km.toast) { km.toast.show(tr('All shortcuts reset'), {undo: () => km.restore(layer)}); render(); return focus('f'); }
    undo = {layer};
    render();
    focus('undo');
  }

  function chip(label, on) { return h('span', label).classes('ctx').attrs(defined({'data-live': on ? '' : null, title: tr('Only works when')})); }
  // a sequence keeps its left-to-right order in a right-to-left page (.seq isolates it)
  function keysOf(combo) { return h('span', combo.trim().split(/\s+/).flatMap((c, i) => [i ? ` ${tr('then')} ` : null, h('kbd', fmt(c))])).classes('seq'); }

  function row(r, live) {
    const msg = msgs.get(r.id);
    let p = open?.row === r.id ? open : null;
    if (p?.rec) { // follow the record's current state; it may be gone
      p.rec = r.recs.find(x => x.id === p.rec.id);
      if (!p.rec || p.i >= p.rec.keys.length) p = open = null;
    }
    const custom = r.recs.some(e => e.custom), w = r.s?.when;
    const chipsOf = r.s ? [...chips(w).map(c => chip(c.label, c.live)), r.s.whenLabel ? chip(r.s.whenLabel, kb.list({command: r.command})[0]?.live) : null]
      : r.recs[0].whenLabels.map(l => chip(l, live(r.id)));
    const scs = r.recs.flatMap(e => e.keys.map((combo, i) => {
      const here = p?.rec?.id === e.id && p.i === i;
      let label = tr('{keys} for {label}', {keys: shown(combo), label: e.arg != null ? `${r.label}: ${e.arg}` : r.label});
      if (e.whenLabels.length) label += `, ${tr('only when {conditions}', {conditions: e.whenLabels.join(', ')})}${e.live ? '' : `, ${tr('inactive here')}`}`;
      return btn('x3-quiet k', `k:${e.id}:${i}`, [keysOf(combo), e.arg != null ? h('span', e.arg).classes('arg') : null,
        r.command && e.own ? e.whenLabels.map(l => chip(l, live(e.id))) : null],
      () => { msgs.delete(r.id); open = here ? null : {row: r.id, rec: e, i}; render(); focus(here ? `k:${e.id}:${i}` : `rec:${e.id}:${i}`); },
      {id: `k:${e.id}:${i}`, 'aria-expanded': String(here), 'aria-label': label, 'data-first': /\s/.test(combo.trim()) ? kb.normalize(combo).split(' ')[0] : null}).key(`${e.id}:${i}`);
    }));
    const adding = rec?.row === r.id && rec.add;
    return h('li',
      h('span', r.label, chipsOf, custom ? [' ', h('span', tr('Customised')).classes('mine')] : null,
        scs.length ? null : h('span', tr('No shortcut')).classes('x3-sr-only').attrs({id: `ns:${r.id}`}).key('ns')),
      scs.length || adding ? h('span', scs).classes('keys') : null,
      h('span',
        canRecord() ? btn(scs.length ? 'x3-quiet add' : 'x3-plain add', `add:${r.id}`, adding ? recLabel() : scs.length ? '+' : tr('Add shortcut'), ev => record({row: r}, ev.currentTarget),
          {'data-slot': !scs.length && '', 'aria-pressed': String(!!adding), 'aria-label': adding ? null : tr(scs.length ? 'Add a shortcut for {label}' : 'Add shortcut for {label}', {label: r.label}), ...aria(r)}) : null,
        custom ? btn('x3-quiet', `reset:${r.id}`, tr('Reset'), () => {
          msgs.delete(r.id); open = null;
          const also = resetRow(r);
          if (also) msgs.set(r.id, {type: 'info', text: also});
          say(also || tr('Reset {label}', {label: r.label}));
          render(); focus(`add:${r.id}`); // the Reset button is gone: its neighbour takes focus
        }, {'aria-label': tr('Reset {label}', {label: r.label})}) : null,
      ).classes('acts'),
      msg?.type === 'dup' ? message(r, msg) : [msg ? message(r, msg) : null, p ? panel(r, p) : null],
    ).data({id: r.id}).key(r.id);
  }

  /**
   * Reset a row's shortcuts. A restored chord another record now holds would be a clash nobody was asked about (a swap
   * leaves exactly that), so whoever holds it goes back too: an app record is reset, a user's own shortcut loses only
   * the chords that overlap. Returns what was said of those changes, or ''.
   */
  function resetRow(r) {
    const queue = r.recs.filter(e => e.custom).map(e => e.id), seen = new Set(queue), also = [], lost = [];
    const lap = (a, b) => { const x = kb.normalize(a).split(' '), y = kb.normalize(b).split(' '), n = Math.min(x.length, y.length); return x.slice(0, n).join(' ') === y.slice(0, n).join(' '); };
    queue.forEach(id => km.reset(id));
    while (queue.length) {
      const id = queue.shift(), ks = kb.list().find(e => e.id === id)?.keys ?? [];
      for (const o of km.validate(id, ks).problems.filter(x => x.reason === 'duplicate' || x.reason === 'prefix').flatMap(x => x.with)) {
        const e = kb.list().find(x => x.id === o);
        if (!e?.custom || seen.has(o)) continue;
        seen.add(o);
        if (e.user) km.change(o, {keys: e.keys.filter(k => !ks.some(c => lap(c, k)))});
        else { km.reset(o); queue.push(o); }
        also.push(e.label); lost.push(...e.keys.filter(k => ks.some(c => lap(c, k))));
      }
    }
    return also.length ? tr('{others} also changed: it held {keys}', {others: also.join(', '), keys: shown(lost)}) : '';
  }

  // the recorder's face: what it waits for, and the first key of a possible sequence once pressed
  function recLabel() { return rec?.pending ? [h('kbd', fmt(rec.pending)), ' …'] : tr('Press keys…'); }

  /* ---- the panel: one shortcut (change, remove, value, condition) or a draft for a new one ---- */
  function panel(r, p) {
    const e = p.rec, f = argOf(r.s), draft = !e;
    const close = f => { open = null; render(); focus(f); };
    const title = tr('{keys} for {label}', {keys: shown(draft ? p.combos : e.keys[p.i]), label: r.label});
    const recording = !draft && rec?.rec === e.id && rec.i === p.i;
    const save = () => {
      km.add({command: r.command, keys: p.combos, args: p.args, when: p.when});
      say(tr('{keys} is now {label}', {keys: shown(p.combos), label: r.label}));
      close(`add:${r.id}`);
    };
    return h('div',
      // the value its one parameter runs with (only records that carry one, or a draft for such a command); none: asked when pressed
      (draft || e.args !== undefined) && f ? argField(p, f, draft && save) : null,
      condition(r, p),
      draft ? [
        btn('x3-secondary', `save:${r.id}`, tr('Save'), save).key('save'),
        btn('x3-quiet', null, tr('Cancel'), () => close(`add:${r.id}`)).key('cancel'),
      ] : [
        canRecord() ? btn('x3-secondary', `rec:${e.id}:${p.i}`, recording ? recLabel() : tr('Change keys'), ev => record({row: r, rec: e, i: p.i}, ev.currentTarget),
          {'aria-pressed': String(recording), ...aria(r)}).key('rec') : null,
        btn('x3-quiet', `rm:${e.id}:${p.i}`, tr('Remove'), () => {
          const rest = e.keys.filter((_, j) => j !== p.i);
          rest.length ? km.change(e.id, {keys: rest}) : km.remove(e.id);
          say(tr('Removed {keys} from {label}', {keys: shown(e.keys[p.i]), label: r.label}));
          close(`add:${r.id}`);
        }).key('rm'),
      ],
    ).classes('pan').attrs({role: 'group', ...(draft ? {'aria-label': title} : {'aria-labelledby': `k:${e.id}:${p.i}`})}).key('pan')
      .on({keydown: ev => { if (ev.key === 'Escape' && !rec) { ev.preventDefault(); ev.stopPropagation(); close(draft ? `add:${r.id}` : `k:${e.id}:${p.i}`); } }});
  }

  // a shortcut's value for the command's one parameter (`args` = {[field id]: value}); empty asks each time it is pressed
  function argField(p, f, save) {
    const e = p.rec, cur = (e ? e.args : p.args)?.[f.id];
    const set = v => { const a = v === undefined ? undefined : {[f.id]: v}; if (e) km.change(e.id, {args: a}); else p.args = a; };
    const label = cellOr(f.label);
    if (f.type === 'choice' || f.type === 'toggle') {
      const opts = f.type === 'toggle' ? [{value: true, label: tr('On')}, {value: false, label: tr('Off')}] : cellOr(f.options) ?? [];
      return h('label', label ?? tr('Value'), h('select', [h('option', tr('Ask each time')).props({value: '', selected: cur === undefined}),
        ...opts.map(o => h('option', String(cellOr(o.label))).props({value: String(o.value), selected: cur !== undefined && String(o.value) === String(cur)}))])
        .on({change: ev => set(ev.target.value === '' ? undefined : opts.find(o => String(o.value) === ev.target.value)?.value)}));
    }
    const take = input => { const t = input.value.trim(), n = Number(t); if (!t) { set(undefined); return true; } if (Number.isFinite(n)) { set(n); return true; } return false; };
    return h('label', label ?? tr('Value'), h('input').attrs({type: 'number', step: 'any', placeholder: tr('Ask each time'), min: cellOr(f.min), max: cellOr(f.max)}).props({value: cur === undefined ? '' : String(cur)})
      .on({change: ev => take(ev.target), keydown: ev => { if (ev.key === 'Enter') { ev.preventDefault(); if (take(ev.target) && save) save(); } }}));
  }

  /** Advanced: the condition, as data over the app's labelled flags. An app cell (no data) is shown, not edited. */
  function condition(r, p) {
    const ctx = ui.flags, e = p.rec, base = e ? e.base : r.s?.when;
    const stored = e ? (e.user ? km.user().add.find(x => x.id === e.id)?.when : km.user().change[e.id]?.when) : p.when;
    const mine = stored !== undefined;
    // the app's own condition must be data to start from; an app cell is shown, not edited
    const state = mine ? picked(stored) : base == null ? {mode: 'all', terms: {}} : picked(toData(base, ctx));
    let body;
    if (!ctx || !state) body = h('span', tr('Set by the app'));
    else {
      if (!mine && p.mode) state.mode = p.mode;
      const chosen = () => Object.values(state.terms).some(Boolean);
      const mode = p.only || (mine && chosen()) ? 'only' : !mine || base == null ? 'same' : 'always'; // with no condition of its own, "same" already says everywhere
      const save = v => { if (e) km.change(e.id, {when: v}); else { p.when = v; render(); } };
      // "Only when…" with no flag chosen yet stores nothing: an empty condition would silently mean "everywhere"
      const saveOnly = () => save(chosen() ? unpick(state) : undefined);
      const radio = (v, label) => h('label', h('input').attrs({type: 'radio', name: 'w', value: v, 'data-f': `w:${v}`}).props({checked: mode === v})
        .on({change: () => { p.only = v === 'only'; if (v === 'only') saveOnly(); else save(v === 'same' ? undefined : {all: []}); render(); }}), label);
      const opt = (v, l, cur) => h('option', l).props({value: v, selected: cur === v});
      const names = base ? chips(base).map(c => c.label).join(', ') : '';
      // the flag choices exist only under "Only when…"; the all/any choice only once two flags are chosen
      body = [
        h('fieldset', h('legend', tr('When this shortcut works')).classes('x3-sr-only'),
          radio('same', base == null ? tr('Works everywhere the command does') : names ? tr('Same as the app: {when}', {when: names}) : tr('Same as the app')),
          base == null ? null : radio('always', tr('Everywhere')), radio('only', tr('Only when…'))).key('r'),
        mode === 'only' ? h('fieldset', h('legend', tr('Only when these are set')).classes('x3-sr-only'),
          ctx.labelled().map(f => h('label', f.label, h('select', [['', tr('Either')], ['on', tr('yes')], ['off', tr('no')]].map(([v, l]) => opt(v, l, state.terms[f.id] ?? '')))
            .attrs({'data-f': `wf:${f.id}`}).on({change: ev => { state.terms[f.id] = ev.target.value; saveOnly(); }})).key(f.id)),
          Object.values(state.terms).filter(Boolean).length > 1 ? h('label', tr('Match'), h('select', opt('all', tr('All of these'), state.mode), opt('any', tr('Any of these'), state.mode))
            .attrs({'data-f': 'wm'}).on({change: ev => { state.mode = p.mode = ev.target.value; saveOnly(); }})) : null,
        ).key('f') : null,
      ];
    }
    return h('details', h('summary', tr('Advanced: when it works')).attrs({'data-f': 'adv'}), h('div', body))
      .props({open: !!(p.adv || mine)}).on({toggle: ev => { p.adv = ev.target.open; }});
  }

  function message(r, m) {
    const close = () => { msgs.delete(r.id); status.textContent = ''; render(); focus(m.back); };
    if (m.type !== 'dup') return h('div', m.text).classes('msg').attrs(defined({id: msgId(r), 'data-info': m.type === 'info' && ''})).key('msg');
    const all = kb.list(), other = id => all.find(x => x.id === id);
    const names = m.with.map(id => other(id)?.label ?? id).join(', ');
    const same = k => m.combos.some(c => kb.normalize(c) === kb.normalize(k));
    const was = m.target.rec?.keys[m.target.i];
    const apply = swap => {
      for (const id of m.with) {
        const ks = other(id)?.keys ?? [];
        km.change(id, {keys: swap ? ks.map(k => (same(k) ? was : k)) : ks.filter(k => !same(k))});
      }
      msgs.delete(r.id);
      applyKeys(m.target, m.combos);
    };
    const d = {'aria-describedby': msgId(r)};
    return h('div', h('span', tr('{keys} is already used by {other}', {keys: m.shown, other: names})).attrs({id: msgId(r)}),
      btn('x3-secondary', `use:${r.id}`, tr('Use here'), () => apply(false), {...d, 'aria-label': tr('Use here, takes {keys} from {other}', {keys: m.shown, other: names})}),
      was && m.with.length === 1 && km.validate(m.with[0], [was]).ok ? btn('x3-secondary', null, tr('Swap'), () => apply(true), d).key('swap') : null,
      btn('x3-quiet', null, tr('Cancel'), close).key('cancel'),
    ).classes('msg').attrs({role: 'group', 'aria-labelledby': msgId(r)}).key('dup').on({keydown: ev => { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); close(); } }});
  }

  /* ---- recording ---- */
  function endRec() {
    const r = rec;
    if (!r) return;
    rec = null;
    clearTimeout(r.timer);
    r.release(); r.off();
    // the key that finished the recording is still down: swallow its keyup so it cannot click anything
    r.ended = true;
    ended?.offUp();
    ended = r;
    setTimeout(r.offUp, 400);
  }
  /** Record keys for `target`: {row, rec, i} changes that shortcut; {row} adds one. A second press on the recorder cancels. */
  function record(target, b) {
    if (rec && rec.f === b.dataset.f) { endRec(); msgs.delete(target.row.id); return back(target); }
    endRec();
    const chords = [];
    const r = rec = {row: target.row.id, add: !target.rec, rec: target.rec?.id, i: target.i, f: b.dataset.f, pending: null, timer: 0, release: km.pause(), off: () => {}, offUp: () => {}};
    msgs.delete(target.row.id);
    const finish = combos => { endRec(); if (combos === null) msgs.delete(target.row.id); combos === null ? back(target) : commit(target, combos); };
    // a refused chord says why and keeps recording; anything else ends it
    const attempt = combos => {
      const text = refused(target, combos);
      if (!text) return finish(combos);
      chords.length = 0; r.pending = null;
      msgs.set(target.row.id, {type: 'error', text}); say(text);
      render();
    };
    const onKey = ev => {
      if (MODS.has(ev.key)) return;
      ev.preventDefault(); ev.stopImmediatePropagation();
      if (ev.repeat) return;
      const modified = /^(?:.*\+)?(?:Mod|Ctrl|Alt|Meta)\+/.test(kb.identify(ev));
      if (ev.key === 'Escape' && !modified) return finish(null);
      if (ev.key === 'Backspace' && !modified && !chords.length) return finish([]);
      chords.push(kb.identify(ev));
      clearTimeout(r.timer);
      if ((modified && chords.length === 1) || chords.length >= 2) return attempt([chords.join(' ')]);
      r.pending = chords[0]; // a plain key waits for a possible second one: show it, and that it waits
      say(tr('{keys}, waiting for a second key', {keys: fmt(chords[0])}));
      render();
      r.timer = setTimeout(() => attempt([chords.join(' ')]), SEQ_WAIT);
    };
    const onUp = ev => { if (!MODS.has(ev.key)) { ev.preventDefault(); ev.stopImmediatePropagation(); if (r.ended) r.offUp(); } };
    const cancel = ev => { if (ev?.composedPath?.().some(n => n.dataset?.f === r.f)) return; finish(null); }; // a tap on the recorder itself toggles (its click)
    doc.addEventListener('keydown', onKey, true);
    doc.addEventListener('keyup', onUp, true);
    doc.addEventListener('pointerdown', cancel, true);
    win.addEventListener('blur', cancel);
    r.off = () => { doc.removeEventListener('keydown', onKey, true); doc.removeEventListener('pointerdown', cancel, true); win.removeEventListener('blur', cancel); };
    r.offUp = () => doc.removeEventListener('keyup', onUp, true);
    render();
    focusTo(b);
    say(tr('Recording. Press the shortcut. Escape cancels and Backspace unassigns.'));
  }
  // where focus goes after an outcome: `to`, else the button that started it
  function back(target, to) {
    render();
    focus(to ?? (target.rec ? `rec:${target.rec.id}:${target.i}` : `add:${target.row.id}`));
  }

  /** Why `combos` cannot be used (reserved, prefix, invalid), or null. */
  function refused(target, combos) {
    const r = target.row, e = target.rec, v = km.validate(e?.id ?? '\0new', combos, e ? {} : {when: r.s?.when}), text = shown(combos);
    const label = id => kb.list().find(x => x.id === id)?.label ?? id;
    const hard = v.problems.find(x => HARD.includes(x.reason));
    if (!hard) return null;
    return hard.reason === 'reserved' ? tr('{keys} cannot be used: {reason}', {keys: text, reason: hard.note ? tr(hard.note) : tr('the browser or system uses it')})
      : hard.reason === 'prefix' ? tr('{keys} clashes with {others}, which starts with it or is part of it', {keys: text, others: hard.with.map(label).join(', ')})
      : tr('{keys} is not a valid shortcut', {keys: text});
  }

  async function commit(target, combos) {
    const r = target.row, e = target.rec;
    if (!combos.length) { // Backspace: remove the shortcut being changed
      if (e) { const rest = e.keys.filter((_, j) => j !== target.i); rest.length ? km.change(e.id, {keys: rest}) : km.remove(e.id); open = null; say(tr('Unassigned {label}', {label: r.label})); }
      return back({row: r});
    }
    await kb.loadReserved();
    msgs.delete(r.id);
    const text = shown(combos), refusal = refused(target, combos);
    if (refusal) { msgs.set(r.id, {type: 'error', text: refusal}); say(refusal); return back(target); }
    const v = km.validate(e?.id ?? '\0new', combos, e ? {} : {when: r.s?.when});
    const label = id => kb.list().find(x => x.id === id)?.label ?? id;
    const dup = v.problems.find(x => x.reason === 'duplicate');
    if (dup) {
      msgs.set(r.id, {type: 'dup', with: dup.with, combos, shown: text, target, back: e ? `rec:${e.id}:${target.i}` : `add:${r.id}`});
      say(tr('{keys} is already used by {other}', {keys: text, other: dup.with.map(label).join(', ')}));
      return back(target, `use:${r.id}`); // the prompt replaced the panel: its first action takes focus
    }
    const ctx = v.problems.find(x => x.reason === 'context');
    const note = ctx && tr('{keys} also runs {others} in another context; the most specific context wins.', {keys: text, others: ctx.with.map(label).join(', ')});
    if (ctx) msgs.set(r.id, {type: 'info', text: note});
    applyKeys(target, combos, note);
  }

  function applyKeys(target, combos, note) {
    const r = target.row, e = target.rec;
    if (!e && r.command && argOf(r.s)) { // offer the parameter's value first (or none: asked when pressed)
      open = {row: r.id, combos};
      render();
      return focus(`save:${r.id}`);
    }
    if (e) { km.change(e.id, {keys: e.keys.map((k, j) => (j === target.i ? combos[0] : k))}); open = {row: r.id, rec: {...e}, i: target.i}; }
    else if (r.command) km.add({command: r.command, keys: combos});
    else km.change(r.recs[0].id, {keys: [...r.recs[0].keys, ...combos]});
    say(note || tr('{keys} is now {label}', {keys: shown(combos), label: r.label}));
    back(target);
  }
}

// the sheets (one copy per document)
const EDITOR_SHEET = /* @__PURE__ */ sheet(EDITOR_CSS);
