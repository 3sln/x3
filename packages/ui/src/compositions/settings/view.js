// <x3ui-settings [group]> (lazy: loaded when the first one connects): the settings screen, built from the definitions. Narrow (phone): a grouped list, and a
// group opens as a pushed view with Back. Wide (40rem of its own width): two panes, groups beside the open group.
// A filter field finds settings across groups. Each row shows its control, its save state (pending, error) and,
// when configured, a trailing icon button to where the app keeps the setting. A click anywhere else on the row
// operates the control (a switch flips, other controls take focus). Rendered with dodo, keyed by setting id: adding,
// removing or reordering settings, and value changes, keep the rows, their controls, focus and scroll.
import {sheet} from '../../internal/driver.js';
import {isCell, ready} from '../../internal/cells.js';

export const VIEW_CSS = `
:host{display:block;container:x3settings/inline-size}
udom-special{display:contents}
.filter{inline-size:100%;margin-block-end:var(--x3-space-3)}
.cols{display:grid;gap:var(--x3-space-4);align-items:start}
ul{list-style:none;margin:0;padding:0;display:grid;gap:2px}
.grp{display:flex;align-items:center;gap:var(--x3-space-2);inline-size:100%;min-block-size:max(2.75rem,var(--x3-hit,0px));padding:.5rem var(--x3-space-3);border:0;border-radius:var(--x3-radius-2);background:none;text-align:start}
.grp:hover{background:var(--x3-state-hover)}
.grp[aria-current=true]{background:var(--x3-surface-3);font-weight:var(--x3-weight-strong)}
.grp .lab{flex:1}
:dir(rtl) :is(.grp,.back,.go)>x3ui-icon{scale:-1 1}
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
const defined = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v != null)); // dodo writes every attr it is given

/**
 * Render the settings screen into `el` for prefs `p` with dodo (`{dodo, watch}` from internal/dodo.js):
 * returns `{group, open(group), dispose()}`.
 */
export function mount(el, ui, p, {dodo: {h, reconcile, special}, watch}) {
  const offs = [];
  let group = null, view = 'list', q = '', gen = 0;
  const root = el.shadowRoot ?? el.attachShadow({mode: 'open'});
  root.adoptedStyleSheets = [ui.css.base, p.fields.css.fields, sheet(ui, VIEW_CSS)];
  const T = f => ui.i18n.text(el, f, 'x3ui.settings');
  const $ = s => root.querySelector(s);
  const icon = key => h('x3ui-icon').attrs({key});
  // A setting's control: made once per definition (and language), then it follows its cell; aborted on removal.
  const control = special({
    update(host, [d]) {
      host.ac?.abort();
      const ac = host.ac = new ui.win.AbortController(), cell = p.cell(d.id);
      const c = p.fields.control(d, {cell, set: v => p.set(d.id, v), surface: 'row', signal: ac.signal});
      host.target = c && (c.matches(OPERABLE) ? c : c.querySelector(OPERABLE));
      if (c) host.replaceChildren(c); else reconcile(host, [watch(cell, v => h('span', p.fields.format(d, v)).classes('desc'))]);
    },
    detach(host) { host.ac?.abort(); reconcile(host, []); },
  });
  const open = g => { group = g; view = 'group'; render(); };
  const on = (type, fn) => { p.addEventListener(type, fn); offs.push(() => p.removeEventListener(type, fn)); };
  on('registry', () => render());
  on('change', () => render()); // values, save states and `when` (batched per microtask)
  offs.push(ui.i18n.watch(el, () => { gen++; render(); }));
  if (el.hasAttribute('group')) open(el.getAttribute('group')); else render();
  return {
    get group() { return group; },
    open,
    dispose() { offs.splice(0).forEach(f => f()); reconcile(root, null); },
  };

  // a save state: an icon (error) or a spinner (pending), and words
  function mark(cls, s, words) {
    const sign = s === 'error' ? icon('error') : s === 'pending' ? h('span').classes('spin').attrs({'aria-hidden': 'true'}) : null;
    return h('span', sign, words ? h('span', words) : null).classes(cls).data({state: s});
  }

  function render() {
    const all = p.list(), groups = [...new Set(all.map(d => text(d.group)))], worst = new Map();
    if (!groups.includes(group)) group = groups[0] ?? null;
    for (const d of all) {
      const g = text(d.group), s = p.status(d.id).getValue().state;
      if (WORST[s] > WORST[worst.get(g) ?? 'ready']) worst.set(g, s);
    }
    const words = fold(q).split(/\s+/).filter(Boolean);
    const shown = words.length
      ? all.filter(d => { const s = fold([d.label, d.group, d.description, ...d.keywords].map(text).join(' ')); return words.every(w => s.includes(w)); })
      : all.filter(d => text(d.group) === group);
    const title = T(t => t('Settings')), find = T(t => t('Filter settings'));

    const item = (label, run, g) => {
      const s = worst.get(g) ?? 'ready', say = s === 'error' ? T(t => t('Not saved')) : s === 'pending' ? T(t => t('Saving…')) : null;
      return h('li', h('button', h('span', label).classes('lab'), mark('mark', s, ''), icon('chevron-right')).classes('grp').on({click: run})
        .attrs(defined({type: 'button', 'data-g': g, 'aria-current': g == null ? null : String(g === group && !q), 'aria-description': say}))).key(g ?? '');
    };
    const list = groups.map(g => item(g, () => {
      q = ''; $('.filter').value = ''; open(g);
      if ($('.back').checkVisibility?.()) $('h2').focus(); // pushed: focus moves to the group's heading
    }, g));
    if (p.keymap) list.push(item(T(t => t('Keyboard shortcuts')), () => p.keymap.edit()));

    reconcile(root, [
      h('input').classes('filter').attrs({type: 'search', placeholder: find, 'aria-label': find}).on({input: e => { q = e.target.value.trim(); render(); }}),
      h('div',
        h('nav', h('ul', list)).attrs({'aria-label': title}),
        h('section',
          h('button', icon('chevron-left'), h('span', title)).classes('back').attrs({type: 'button', 'aria-label': T(t => t('Back'))}).on({click: back}),
          h('h2', words.length ? title : group ?? '').attrs({id: 'x3set-h', tabindex: '-1'}),
          h('div', shown.map(row), words.length && !shown.length ? h('p', T(t => t('No settings match “{q}”', {q}))).classes('empty') : null).classes('rows'),
        ).classes('pane').attrs({'aria-labelledby': 'x3set-h'}),
      ).classes('cols').data({view: q ? 'group' : view}),
    ]);
  }

  function back() {
    const was = group;
    q = ''; $('.filter').value = ''; view = 'list'; render();
    [...root.querySelectorAll('.grp')].find(b => b.dataset.g === was)?.focus();
  }

  function row(d) {
    const st = p.status(d.id).getValue(), l = p.link(d.id), href = typeof l === 'string', name = text(d.label);
    const say = st.state === 'pending' ? T(t => t('Saving…')) : st.state === 'error' ? T(t => t('Not saved: {reason}', {reason: st.reason})) : '';
    // the whole row operates the control: a switch flips, anything else takes focus
    const click = e => {
      const c = e.currentTarget.querySelector('udom-special'), target = c?.target;
      if (!target || c.contains(e.target) || e.target.closest('.go')) return;
      target.getAttribute('role') === 'switch' ? target.click() : target.focus();
    };
    const go = l && h(href ? 'a' : 'button', icon('go-to')).classes('go', 'x3-quiet') // its label is also its tooltip
      .attrs(href ? {href: l, 'aria-label': T(t => t('Open {label} in Settings', {label: name}))} : {type: 'button', 'aria-label': T(t => t('Open {label} in Settings', {label: name}))})
      .on(href ? {} : {click: () => p.open(d.id)});
    return h('div',
      h('div',
        h('span', name).classes('lab'),
        d.description ? h('span', text(d.description)).classes('desc') : null,
        mark('hint', st.state, say).attrs({'aria-live': 'polite'}),
        p.stores.synced ? h('span', T(t => t(d.persist === 'synced' ? 'All your devices' : 'This device'))).classes('where') : null,
      ).classes('txt'),
      control(d, gen),
      go,
    ).classes('row').data({id: d.id}).key(d.id).on({click});
  }
}
