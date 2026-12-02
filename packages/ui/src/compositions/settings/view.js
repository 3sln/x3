// <x3ui-settings [group]> (lazy: loaded when the first one connects): the settings screen, built from the definitions. Narrow (phone): a grouped list, and a
// group opens as a pushed view with Back. Wide (40rem of its own width): two panes, groups beside the open group.
// A filter field finds settings across groups. Each row shows its control, its save state (pending, error) and,
// when configured, a trailing icon button to where the app keeps the setting. A click anywhere else on the row
// operates the control (a switch flips, other controls take focus).
import {sheet} from '../../internal/driver.js';
import {isCell, ready} from '../../cell/index.js';

export const VIEW_CSS = `
:host{display:block;container:x3settings/inline-size}
.filter{inline-size:100%;margin-block-end:var(--x3-space-3)}
.cols{display:grid;gap:var(--x3-space-4);align-items:start}
ul{list-style:none;margin:0;padding:0;display:grid;gap:2px}
.grp{display:flex;align-items:center;gap:var(--x3-space-2);inline-size:100%;min-block-size:max(2.75rem,var(--x3-hit,0px));padding:.5rem var(--x3-space-3);border:0;border-radius:var(--x3-radius-2);background:none;text-align:start}
.grp:hover{background:var(--x3-state-hover)}
.grp[aria-current=true]{background:var(--x3-surface-3);font-weight:var(--x3-weight-strong)}
.grp .lab{flex:1}
.grp>x3ui-icon:last-child,.desc,.where,.empty{color:var(--x3-fg-muted)}
h2{font-size:var(--x3-text-lg);margin:0 0 var(--x3-space-2)}
h2:focus{outline:none}
.back{display:inline-flex;align-items:center;gap:.25rem;border:0;background:none;padding:.5rem 0;color:var(--x3-accent-text)}
.row{display:flex;align-items:center;flex-wrap:wrap;gap:var(--x3-space-2) var(--x3-space-3);padding:var(--x3-space-3) 0;border-block-end:1px solid var(--x3-line)}
.txt{flex:1 1 12rem;min-inline-size:0;display:grid;gap:2px}
.desc,.where,.hint{font-size:var(--x3-text-sm)}
.hint{display:flex;align-items:center;gap:.3rem;color:var(--x3-fg-muted)}
.hint:empty{display:none}
[data-state=error]{color:var(--x3-danger-text)}
.mark{--x3-icon-size:1rem}
.spin{display:inline-block;inline-size:.8rem;block-size:.8rem;border-radius:50%;border:2px solid var(--x3-line-strong);border-block-start-color:var(--x3-fg-muted);animation:x3set-spin .8s linear infinite}
@keyframes x3set-spin{to{rotate:1turn}}
@media (prefers-reduced-motion:reduce){.spin{animation:none}}
.cols[data-view=list] .pane,.cols[data-view=group] nav{display:none}
@container x3settings (min-width:40rem){
  .cols{grid-template-columns:minmax(11rem,15rem) 1fr}
  .cols[data-view] nav,.cols[data-view] .pane{display:block}
  .back{display:none}
}
`;

const read = v => { try { return isCell(v) ? (ready(v) ? v.getValue() : undefined) : v; } catch { return undefined; } };
const text = v => String(read(v) ?? '');
const fold = s => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const WORST = {ready: 0, pending: 1, error: 2};
const OPERABLE = 'button,input,select';

/** Render the settings screen into `el` for prefs `p`: returns `{group, open(group), dispose()}`. */
export function mount(el, ui, p) {
  const offs = [];
  let ac = null, group = null, view = 'list', q = '';
  const root = el.shadowRoot ?? el.attachShadow({mode: 'open'});
  root.adoptedStyleSheets = [ui.css.base, p.fields.css.fields, sheet(ui, VIEW_CSS)];
  const doc = ui.doc, h = (tag, cls, ...kids) => { const x = doc.createElement(tag); if (cls) x.className = cls; x.append(...kids); return x; };
  const T = f => ui.i18n.text(el, f, 'x3ui.settings');
  const els = {
    filter: Object.assign(h('input', 'filter'), {type: 'search'}),
    list: h('ul'), nav: h('nav'), back: Object.assign(h('button', 'back', h('x3ui-icon'), h('span')), {type: 'button'}),
    head: Object.assign(h('h2'), {tabIndex: -1, id: 'x3set-h'}), rows: h('div', 'rows'), cols: h('div', 'cols'),
  };
  els.back.firstChild.setAttribute('key', 'chevron-left');
  els.nav.append(els.list);
  const pane = h('section', 'pane', els.back, els.head, els.rows);
  pane.setAttribute('aria-labelledby', 'x3set-h');
  els.cols.append(els.nav, pane);
  root.replaceChildren(els.filter, els.cols);
  const open = g => { group = g; view = 'group'; render(); };
  els.filter.addEventListener('input', () => { q = els.filter.value.trim(); render(); });
  els.back.addEventListener('click', () => {
    const was = group;
    q = ''; els.filter.value = ''; view = 'list'; render();
    [...els.list.querySelectorAll('.grp')].find(b => b.dataset.g === was)?.focus();
  });
  const on = (type, fn) => { p.addEventListener(type, fn); offs.push(() => p.removeEventListener(type, fn)); };
  on('registry', () => render());
  on('change', () => marks());
  offs.push(ui.i18n.watch(el, () => render()));
  if (el.hasAttribute('group')) open(el.getAttribute('group')); else render();
  return {
    get group() { return group; },
    open,
    dispose() { offs.splice(0).forEach(f => f()); ac?.abort(); ac = null; },
  };

  function render() {
    ac?.abort();
    ac = new ui.win.AbortController();
    const signal = ac.signal;
    const all = p.list(), groups = [...new Set(all.map(d => text(d.group)))];
    if (!groups.includes(group)) group = groups[0] ?? null;
    els.filter.placeholder = T(t => t('Filter settings'));
    els.filter.setAttribute('aria-label', els.filter.placeholder);
    els.nav.setAttribute('aria-label', T(t => t('Settings')));
    els.back.lastChild.textContent = T(t => t('Settings'));
    els.back.setAttribute('aria-label', T(t => t('Back')));
    els.cols.dataset.view = q ? 'group' : view;

    const item = (label, run, g) => {
      const b = Object.assign(h('button', 'grp', h('span', 'lab', label), h('span', 'mark'), h('x3ui-icon')), {type: 'button'});
      b.lastChild.setAttribute('key', 'chevron-right');
      if (g != null) { b.dataset.g = g; b.setAttribute('aria-current', String(g === group && !q)); }
      b.addEventListener('click', run);
      return h('li', '', b);
    };
    els.list.replaceChildren(...groups.map(g => item(g, () => {
      q = ''; els.filter.value = ''; open(g);
      if (els.back.checkVisibility?.()) els.head.focus(); // pushed: focus moves to the group's heading
    }, g)));
    if (p.keymap) els.list.append(item(T(t => t('Keyboard shortcuts')), () => p.keymap.edit()));

    const words = fold(q).split(/\s+/).filter(Boolean);
    const shown = words.length
      ? all.filter(d => { const s = fold([d.label, d.group, d.description, ...d.keywords].map(text).join(' ')); return words.every(w => s.includes(w)); })
      : all.filter(d => text(d.group) === group);
    els.head.textContent = words.length ? T(t => t('Settings')) : group ?? '';
    els.rows.replaceChildren(...shown.map(d => row(d, signal)));
    if (words.length && !shown.length) els.rows.append(h('p', 'empty', T(t => t('No settings match “{q}”', {q}))));
    marks();
  }

  function row(d, signal) {
    const txt = h('div', 'txt', h('span', 'lab', text(d.label)));
    if (d.description) txt.append(h('span', 'desc', text(d.description)));
    txt.append(h('span', 'hint'));
    txt.lastChild.setAttribute('aria-live', 'polite');
    if (p.stores.synced) txt.append(h('span', 'where', T(t => t(d.persist === 'synced' ? 'All your devices' : 'This device'))));
    const cell = p.cell(d.id), control = p.fields.control(d, {cell, set: v => p.set(d.id, v), surface: 'row', signal});
    const r = h('div', 'row', txt, control ?? h('span', 'desc', p.fields.format(d, cell.getValue())));
    r.dataset.id = d.id;
    // the whole row operates the control: a switch flips, anything else takes focus
    const target = control && (control.matches(OPERABLE) ? control : control.querySelector(OPERABLE));
    if (target) r.addEventListener('click', e => {
      if (control.contains(e.target) || e.target.closest('.go')) return;
      target.getAttribute('role') === 'switch' ? target.click() : target.focus();
    }, {signal});
    const l = p.link(d.id);
    if (l) {
      const href = typeof l === 'string', go = h(href ? 'a' : 'button', 'go x3-quiet', h('x3ui-icon'));
      if (href) go.href = l; else Object.assign(go, {type: 'button', onclick: () => p.open(d.id)});
      go.firstChild.setAttribute('key', 'go-to');
      go.setAttribute('aria-label', T(t => t('Open {label} in settings', {label: text(d.label)}))); // also its tooltip
      r.append(go);
    }
    return r;
  }

  // save states: each row's hint, and the worst state of each group on its list entry
  function marks() {
    const worst = new Map();
    for (const d of p.list()) {
      const g = text(d.group), s = p.status(d.id).getValue().state;
      if (WORST[s] > WORST[worst.get(g) ?? 'ready']) worst.set(g, s);
    }
    const mark = (x, s, words) => {
      if (x.dataset.state === s && x.dataset.words === words) return;
      x.dataset.state = s; x.dataset.words = words;
      const icon = s === 'error' ? h('x3ui-icon') : s === 'pending' ? h('span', 'spin') : null;
      icon?.setAttribute(s === 'error' ? 'key' : 'aria-hidden', s === 'error' ? 'error' : 'true');
      x.replaceChildren(...(icon ? [icon] : []), ...(words ? [h('span', '', words)] : []));
    };
    for (const b of els.list.querySelectorAll('.grp[data-g]')) {
      const s = worst.get(b.dataset.g) ?? 'ready';
      mark(b.querySelector('.mark'), s, '');
      const say = s === 'error' ? T(t => t('Not saved')) : s === 'pending' ? T(t => t('Saving…')) : '';
      say ? b.setAttribute('aria-description', say) : b.removeAttribute('aria-description');
    }
    for (const r of els.rows.querySelectorAll('.row')) {
      const st = p.status(r.dataset.id).getValue();
      mark(r.querySelector('.hint'), st.state, st.state === 'pending' ? T(t => t('Saving…')) : st.state === 'error' ? T(t => t('Not saved: {reason}', {reason: st.reason})) : '');
    }
  }
}
