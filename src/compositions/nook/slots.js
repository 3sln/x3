// The quick-items editor (lazy: loaded when the `nook.slots` control is first shown, in the nook's Quick items
// dialog or the app's preferences screen). A list of rows (a drag handle, the icon, the label and a trailing ✕), an
// Add select at its end, and "Reset to the app's choice" while the person has their own order.
// Reorder: drag a row by its handle (mouse, pen or touch), Alt+Up and Alt+Down in a row, or Move up / Move down in the
// row's menu (right-click, long-press, Shift+F10 or the menu key).
import {quickSlots, isOwn, quickContext, orderFor} from './model.js';
import {focusTo} from '../../core/focus.js';
import {sheet} from '../../core/sheet.js';

const CSS = `
.x3nk-slots{display:grid;gap:var(--x3-space-2);min-inline-size:min(18rem,100%)}
.x3nk-slots ol{display:grid;margin:0;padding:0;list-style:none}
.x3nk-slots li{display:flex;align-items:center;gap:var(--x3-space-3);min-block-size:var(--x3-hit,2.75rem);padding-inline:0 var(--x3-space-1);border-radius:var(--x3-radius-2);background:var(--x3-surface-float,var(--x3-bg))}
.x3nk-slots li.x3-pressing,.x3nk-slots li[data-drag]{background:var(--x3-surface-3)}
.x3nk-slots li[data-drag]{position:relative;z-index:1;box-shadow:var(--x3-elevation-float)}
.x3nk-slots li>span{flex:1;min-inline-size:0;overflow-wrap:anywhere}
.x3nk-slots .dr{flex:none;display:grid;place-items:center;inline-size:2.75rem;align-self:stretch;color:var(--x3-fg-subtle);cursor:grab;touch-action:none}
.x3nk-slots .x3-quiet{inline-size:2.75rem;padding:0}
.x3nk-slots x3-select{inline-size:100%}
.x3nk-slots .x3-plain{justify-self:start}
@media (forced-colors:active){.x3nk-slots li[data-drag]{outline:1px solid CanvasText}}`;

/** Paint the editor into `box` (made by the field's control) and keep it current; returns the clean-up. */
export function slots(ui, box, {cell, set, items, sources, T}) {
  const doc = ui.doc, win = ui.win;
  const h = (tag, props = {}, ...kids) => { const el = Object.assign(doc.createElement(tag), props); el.append(...kids); return el; };
  let again = null, names = []; // again: [name, what] to focus after the repaint
  const save = (next, focus) => {
    again = focus;
    const cur = cell.getValue(), o = {...(Array.isArray(cur) ? {'*': cur} : cur)}, ctx = quickContext(items());
    if (next) o[ctx] = next; else delete o[ctx];
    set(Object.keys(o).length ? o : null);
  };
  const move = (n, d) => { const i = names.indexOf(n), x = [...names]; if (i + d < 0 || i + d >= x.length) return; x.splice(i, 1); x.splice(i + d, 0, n); save(x, [n, 'x']); };
  const remove = n => { const i = names.indexOf(n); save(names.filter(x => x !== n), [names[i + 1] ?? names[i - 1] ?? '', names.length > 1 ? 'x' : 'add']); };
  // a row's menu: what can be done with it (Move up, Move down, Remove), for the keyboard, a switch and a long-press
  const offMenu = ui.contextMenu(box, ({item}) => {
    const n = item.dataset.name, i = names.indexOf(n);
    return [
      i > 0 && {label: T('Move up'), icon: 'chevron-up', keys: 'Alt+ArrowUp', run: () => move(n, -1)},
      i < names.length - 1 && {label: T('Move down'), icon: 'chevron-down', keys: 'Alt+ArrowDown', run: () => move(n, 1)},
      {label: T('Remove'), icon: 'close', run: () => remove(n)},
    ].filter(Boolean);
  }, {for: 'li', label: ({item}) => item.querySelector('span').textContent});
  box.addEventListener('keydown', e => {
    const li = e.target.closest?.('li');
    if (!li || !e.altKey || e.ctrlKey || e.metaKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
    e.preventDefault();
    move(li.dataset.name, e.key === 'ArrowUp' ? -1 : 1);
  });
  // a drag by the handle: the rows it passes step aside (the dragged row stays in the DOM, so the pointer stays captured)
  const drag = handle => ui.gesture.drag(handle, {axis: 'y', threshold: 4,
    onStart: (e, g) => { g.li = handle.parentNode; g.li.dataset.drag = ''; g.shift = 0; },
    onMove: (e, g) => {
      const li = g.li, dy = e.clientY - g.y - g.shift, r = li.getBoundingClientRect(), mid = r.top + r.height / 2 + dy;
      const nb = dy > 0 ? li.nextElementSibling : li.previousElementSibling, b = nb?.getBoundingClientRect();
      if (b && (dy > 0 ? mid > b.top + b.height / 2 : mid < b.top + b.height / 2)) { dy > 0 ? li.before(nb) : li.after(nb); g.shift += dy > 0 ? b.height : -b.height; }
      li.style.translate = `0 ${e.clientY - g.y - g.shift}px`;
    },
    onEnd: (e, g) => { const x = [...box.querySelectorAll('li')].map(l => l.dataset.name); end(g); if (x.join() !== names.join()) save(x, [g.li.dataset.name, 'x']); },
    onCancel: (e, g) => { end(g); paint(true); },
  });
  const end = g => { if (!g.li) return; g.li.style.translate = ''; delete g.li.dataset.drag; };
  let offs = [];
  let sig = '';
  function paint(force) {
    const r = box.getRootNode(), css = OWN_SHEET(ui.doc);
    if (r.adoptedStyleSheets && !r.adoptedStyleSheets.includes(css)) r.adoptedStyleSheets = [...r.adoptedStyleSheets, css];
    const all = items(), by = new Map(all.map(s => [s.name, s])), mine = orderFor(cell.getValue(), quickContext(all));
    names = (mine ?? quickSlots(all).map(s => s.name)).filter(n => by.has(n));
    const free = all.filter(s => s.listed && s.label && s.icon && !isOwn(s) && !names.includes(s.name));
    const next = JSON.stringify([names.map(n => [n, by.get(n).label, by.get(n).icon]), free.map(s => [s.name, s.label]), !!mine]);
    if (next === sig && !force) return;
    sig = next;
    const at = r.activeElement, held = box.contains(at) ? [at.closest('li')?.dataset.name ?? '', at.closest('li') ? 'x' : at.localName === 'x3-select' ? 'add' : 'reset'] : null;
    offs.splice(0).forEach(f => f());
    const lis = names.map(n => {
      const s = by.get(n), hd = h('span', {className: 'dr', ariaHidden: 'true'}, h('x3-icon')), ic = h('x3-icon'), x = h('button', {type: 'button', className: 'x3-quiet'}, h('x3-icon'));
      hd.firstChild.setAttribute('key', 'drag');
      ic.setAttribute('key', s.icon);
      x.firstChild.setAttribute('key', 'close');
      x.setAttribute('aria-label', T('Remove {name}', {name: s.label}));
      x.setAttribute('aria-keyshortcuts', 'Alt+ArrowUp Alt+ArrowDown');
      x.addEventListener('click', () => remove(n));
      offs.push(drag(hd));
      const li = h('li', {}, hd, ic, h('span', {}, s.label), x);
      li.dataset.name = n;
      return li;
    });
    const add = free.length ? h('x3-select') : '';
    if (add) {
      if (!win.customElements.get('x3-select')) import('../select/index.js').then(m => m.install(ui)).catch(() => {});
      add.setAttribute('placeholder', T('Add a quick item…'));
      add.setAttribute('aria-label', T('Add a quick item…'));
      add.options = free.map(s => ({value: s.name, label: s.label, icon: s.icon}));
      add.addEventListener('change', () => add.value && save([...names, add.value], ['', 'add']));
    }
    const reset = mine ? h('button', {type: 'button', className: 'x3-plain', textContent: T('Reset to the app’s choice')}) : '';
    if (reset) reset.addEventListener('click', () => save(null, ['', 'reset']));
    box.replaceChildren(h('ol', {}, ...lis), add, reset);
    const [n, what] = again ?? held ?? [];
    again = null;
    if (what) focusTo((what === 'x' && box.querySelector(`li[data-name="${win.CSS.escape(n)}"] button`)) || box.querySelector(what === 'reset' ? '.x3-plain' : 'x3-select') || box.querySelector('button,x3-select'));
  }
  paint();
  const off = cell.onDirty(() => paint());
  for (const t of sources) t.addEventListener('registry', paint);
  return () => { off(); offMenu(); offs.splice(0).forEach(f => f()); for (const t of sources) t.removeEventListener('registry', paint); };
}

// the sheets (one copy per document)
const OWN_SHEET = /* @__PURE__ */ sheet(CSS);
