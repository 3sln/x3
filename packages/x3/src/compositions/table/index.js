// @3sln/x3/table: <x3-table>, a data table for consoles. A `role=grid` <table> in a shadow root with sortable headers,
// single or multi row selection (a select-all with a mixed state), a row menu (a button, right-click, long-press,
// Shift+F10), bulk actions over the selection, a sticky header, loading and empty states, and pages. Below 40rem of its
// own width (64rem with list="medium") the same rows lay out as a list: the first column, then the other columns on a second
// line, and the menu.
//
// It renders and dispatches only: `rows`, `sort` and `selection` are Cells (or plain values) the app owns, and every
// change is an event the app answers: x3-sort {column, direction}, x3-selection {ids}, x3-action {action, ids},
// x3-open {id}. `install(ui)` defines the element and returns {dispose()}.
import {single, uiOf, driverOf} from '../../internal/driver.js';
import {sheet} from '../../core/sheet.js';
import {norm as x3Norm, density as x3Density, states as x3States, focus as x3Focus, buttons as x3Buttons, fields as x3Fields, hidden as x3Hidden, menu as x3Menu} from '../../core/sheets.js';
import {isCell, ready} from '../../internal/cells.js';
import {i18n, localeOf} from '../../core/i18n.js';
import {hover} from '../../core/tokens.js';
import {rovingGrid} from '../../core/roving-grid.js';
import {rowMenu} from '../../core/row-menu.js';
import {nextSort, selectState, rangeOf, pageOf} from './logic.js';

export {sortRows, nextSort} from './logic.js';

const SCOPE = 'x3.table';
// the list layout, for one host selector (the default 40rem query, and list="medium" at 64rem)
const list = h => `${h} thead{display:none}${h} table,${h} tbody{display:block}
${h} tr{display:flex;align-items:center;gap:var(--x3-space-1);min-block-size:var(--x3-hit);border-block-end:1px solid var(--x3-line)}
${h} tbody>tr>*{display:none;border:0;block-size:auto;background:none!important}
${hover(`${h} tbody tr:hover{background:var(--x3-state-hover)}`)}${h} .x3-pressing{background:var(--x3-state-hover)}
${h} tr[aria-selected=true]{background:var(--x3-accent-soft);color:var(--x3-accent-soft-ink)}
${h} .acts x3-icon+span{position:absolute;inline-size:1px;block-size:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
${h} .title,${h} .menu,${h} .selecting .check,${h} .solo{display:block}
${h} .title{flex:1;min-inline-size:0;padding-block:var(--x3-space-2);white-space:normal}
${h} .meta,${h} .bar .all,${h} tbody .lend{display:block}${h} .lend{flex:none;padding-inline:var(--x3-space-1)}${h} table{--x3-table-list:1}`;

export const TABLE_CSS = `
:host{display:block;container-type:inline-size;min-inline-size:0;font-size:var(--x3-text-sm);font-variant-numeric:tabular-nums}
:host([hidden]){display:none}
table{inline-size:100%;border-collapse:separate;border-spacing:0}
th,td{padding:0 var(--x3-space-2);border-block-end:1px solid var(--x3-line);text-align:start;white-space:nowrap;box-sizing:border-box;block-size:var(--x3-row-h);vertical-align:middle;font-weight:inherit}
thead th{position:sticky;inset-block-start:var(--x3-table-top,0);z-index:1;background:var(--x3-table-head-bg,var(--x3-bg));color:var(--x3-fg-muted);
  font-size:var(--x3-text-xs);border-block-end-color:var(--x3-line-strong)}
tbody tr:last-child>*{border-block-end:0}
.title{font-weight:var(--x3-weight-strong);color:var(--x3-fg)}
.title a{color:inherit;text-decoration:none}.title a:hover{text-decoration:underline}
.sub,.meta{display:block;color:var(--x3-fg-muted);font-weight:var(--x3-weight-regular);font-size:var(--x3-text-xs)}
.meta{display:none;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.v,.sub{unicode-bidi:plaintext} /* a Latin or numeric value keeps its order in right-to-left text */
.end{text-align:end}
.muted{color:var(--x3-fg-subtle)}.warning{color:var(--x3-warning-text)}.danger{color:var(--x3-danger-text)}
td x3-icon{--x3-icon-size:1rem;margin-inline-end:var(--x3-space-1)}
.check{inline-size:2.25rem;padding-inline-end:0}.check input,.bar input{margin:0}
.menu{inline-size:2.5rem;padding:0 var(--x3-space-1);text-align:end}
${hover('tbody tr:hover>*{background:var(--x3-state-hover)}')}
.x3-pressing>*{background:var(--x3-state-hover)}
tr[aria-selected=true]>*{background:var(--x3-accent-soft);color:var(--x3-accent-soft-ink)}
:focus-visible{outline:var(--x3-focus-width) solid var(--x3-focus);outline-offset:calc(-1 * var(--x3-focus-width))}
.sort{display:inline-flex;align-items:center;gap:var(--x3-space-1);margin-inline:calc(-1 * var(--x3-space-1));padding:var(--x3-space-1);border:0;
  border-radius:var(--x3-radius-control);background:none;color:inherit;font:inherit;cursor:pointer}
.sort::after{content:'';inline-size:0;block-size:0;border-inline:.3em solid transparent;border-block-end:.35em solid;opacity:0}
[aria-sort] .sort:hover,[aria-sort=ascending] .sort,[aria-sort=descending] .sort{color:var(--x3-fg)}
${hover('.sort:hover::after{opacity:.4}')}
[aria-sort=ascending] .sort::after,[aria-sort=descending] .sort::after{opacity:1}
[aria-sort=descending] .sort::after{border-block:.35em solid;border-block-start-color:currentColor;border-block-end:0}
.end .sort{flex-direction:row-reverse}
.solo{block-size:auto;padding:var(--x3-space-6,2rem) var(--x3-space-3);text-align:center;color:var(--x3-fg-muted);white-space:normal}
.bar,.pager{--x3-density:-1;display:flex;align-items:center;gap:var(--x3-space-2);min-block-size:var(--x3-control-h)}
.bar{padding:var(--x3-space-1) var(--x3-space-1) var(--x3-space-1) var(--x3-space-3);margin-block-end:var(--x3-space-2);border-radius:var(--x3-radius-control);
  background:var(--x3-accent-soft);color:var(--x3-accent-soft-ink)}
.bar .all{display:none}
.count{flex:1;white-space:nowrap}.acts{display:flex;flex-wrap:wrap;gap:var(--x3-space-1)}
.pager{justify-content:flex-end;color:var(--x3-fg-muted);margin-block-start:var(--x3-space-2)}
.pager button::before{content:'';display:inline-block;inline-size:.5em;block-size:.5em;border:solid;border-width:0 0 2px 2px;rotate:45deg;translate:15% 0}
.pager .next::before{rotate:-135deg;translate:-15% 0}
:host(:dir(rtl)) .pager button::before{scale:-1 1}
[hidden]{display:none!important}
@container (width < 40rem){${list(':host(:not([list]))')}}
@container (width < 64rem){${list(':host([list=medium])')}}
@media (forced-colors:active){tr[aria-selected=true],tr[aria-selected=true]>*{forced-color-adjust:none;background:Highlight;color:HighlightText}tr[aria-selected=true] :is(.sub,.meta){color:inherit}
  .bar{border:1px solid CanvasText}.sort::after,.pager button::before{forced-color-adjust:none}}
`;

export function install(ui, options = {}) {
  return single('table', ui, options, () => ({dispose() {}}), define);
}

const val = v => (isCell(v) ? (ready(v) ? v.getValue() : undefined) : v);
const textOf = v => (v != null && typeof v === 'object' ? v.text ?? '' : v ?? '');

function define(win) {
  if (win.customElements.get('x3-table')) return;
  const doc = win.document;
  const el = (tag, props, ...kids) => { const e = doc.createElement(tag); for (const k in props) k in e && !k.includes('-') ? e[k] = props[k] : e.setAttribute(k, props[k]); e.append(...kids.filter(k => k != null)); return e; };

  win.customElements.define('x3-table', class X3Table extends win.HTMLElement {
    #root; #table; #head; #body; #bar; #pager; #grid; #offs = []; #page = 0; #anchor = null; #queued = false; #shown = []; #rm;
    #cols = []; #rows = []; #sort = null; #sel = []; #actions = []; #dirty = 0; #sorted = 'null';

    constructor() {
      super();
      this.#root = this.attachShadow({mode: 'open'});
      this.#root.innerHTML = `<div class="bar" part="bar" hidden><span class="all"><input type="checkbox"></span><span class="count" role="status"></span><span class="acts"></span><button type="button" class="x3-quiet clear"></button></div>
<table role="grid" part="table"><thead role="rowgroup"><tr role="row" aria-rowindex="1"></tr></thead><tbody role="rowgroup"></tbody></table>
<div class="pager" part="pager" hidden><span class="range"></span><button type="button" class="x3-quiet x3-round prev"></button><button type="button" class="x3-quiet x3-round next"></button></div>`;
      const $ = s => this.#root.querySelector(s);
      this.#table = $('table'); this.#head = $('thead tr'); this.#body = $('tbody'); this.#bar = $('.bar'); this.#pager = $('.pager');
      this.#grid = rovingGrid(this.#table);
      this.#table.addEventListener('click', e => this.#click(e));
      this.#table.addEventListener('dblclick', e => { const tr = this.#rowOf(e); if (tr && !this.#control(e)) this.#open(tr); });
      this.#table.addEventListener('keydown', e => this.#key(e));
      $('.clear').addEventListener('click', () => this.#select([]));
      this.#bar.querySelector('input').addEventListener('click', () => this.#all()); // painted from the app's cell again right after
      $('.prev').addEventListener('click', () => this.#go(this.#page - 1));
      $('.next').addEventListener('click', () => this.#go(this.#page + 1));
    }

    static observedAttributes = ['label', 'selectable', 'page-size'];
    attributeChangedCallback() { this.#queue(); }

    /** [{id, label, sort: true | 'descending', align: 'end', list: 'line' | 'end' | 'hide'}] */
    get columns() { return this.#cols; }
    set columns(v) { this.#cols = v ?? []; this.#queue(); }
    /** A Cell of row objects ({id, href?, label?, actions?, [column id]: text | {text, sub, tone, icon, value}}), or an array. */
    get rows() { return this.#rows; }
    set rows(v) { this.#rows = v ?? []; this.#watch(); }
    /** A Cell of {column, direction} or null. */
    get sort() { return this.#sort; }
    set sort(v) { this.#sort = v; this.#watch(); }
    /** A Cell of the selected ids (an array or a Set). */
    get selection() { return this.#sel; }
    set selection(v) { this.#sel = v ?? []; this.#watch(); }
    /** [{id, label, icon, description, danger, bulk}] and '-' separators: the row menu, and the bulk bar (`bulk: true`). */
    get actions() { return this.#actions; }
    set actions(v) { this.#actions = v ?? []; this.#queue(); }
    get page() { return this.#page; }
    set page(v) { this.#go(v); }

    connectedCallback() {
      const ui = uiOf(this);
      const r = this.#root; // the compact bar (density), selection, the role buttons and checkboxes, a row's press and long-press (menu)
      r.adoptedStyleSheets = [x3Norm(r), x3Density(r), x3States(r), x3Focus(r), x3Buttons(r), x3Fields(r), x3Hidden(r), x3Menu(r), TABLE_SHEET(r)];
      this.#rm = ui && rowMenu(ui, this.#body, tr => this.#items(tr), {rows: 'tr[data-key]', label: tr => this.#labelOf(tr)}); // "⋯", right-click, long-press, Shift+F10
      this.#unwatch = i18n.watch(this, () => this.#queue());
      this.#watch();
    }
    #unwatch;
    disconnectedCallback() {
      this.#offs.splice(0).forEach(off => off());
      this.#rm?.dispose(); this.#unwatch?.();
    }

    #watch() {
      this.#offs.splice(0).forEach(off => off());
      if (this.isConnected) for (const c of [this.#rows, this.#sort, this.#sel]) if (isCell(c)) this.#offs.push(c.onDirty(() => this.#queue(c === this.#sel ? 2 : 1)));
      this.#queue();
    }
    // 1: render everything; 2: only the selection's state
    #queue(what = 1) {
      this.#dirty |= what;
      if (this.#queued) return;
      this.#queued = true;
      queueMicrotask(() => {
        const d = this.#dirty;
        this.#queued = false; this.#dirty = 0;
        if (this.isConnected) d & 1 ? this.#render() : this.#paint();
      });
    }

    #t(f) { return i18n.text(this, f, SCOPE); }
    get #multi() { return this.getAttribute('selectable') === 'multi'; }
    get #selectable() { return this.hasAttribute('selectable'); }
    #selected() { return new Set(val(this.#sel) ?? []); }
    #ids() { return this.#shown.map(r => r.id); }
    #menuOn() { return this.#actions.some(a => a !== '-') || this.#multi; }

    #render() {
      const t = f => this.#t(f), all = val(this.#rows), loading = isCell(this.#rows) && !ready(this.#rows);
      const sort = val(this.#sort), size = Math.max(1, +this.getAttribute('page-size') || 50);
      const rows = loading ? [] : all ?? [];
      if (JSON.stringify(sort ?? null) !== this.#sorted) { this.#sorted = JSON.stringify(sort ?? null); this.#page = 0; } // a new order starts at the first page
      const p = pageOf(rows.length, size, this.#page);
      this.#page = p.page;
      this.#shown = rows.slice(p.start, p.end);
      const focused = this.#grid.position(); // focus in the grid comes back to the same row (by key) and column
      const multi = this.#multi, menu = this.#menuOn();
      const label = this.getAttribute('label');
      label ? this.#table.setAttribute('aria-label', label) : this.#table.removeAttribute('aria-label');
      multi ? this.#table.setAttribute('aria-multiselectable', 'true') : this.#table.removeAttribute('aria-multiselectable');
      this.#table.setAttribute('aria-rowcount', String(rows.length + 1));
      this.#table.setAttribute('aria-busy', String(loading));

      // the header row
      const head = [];
      if (multi) {
        const box = el('input', {type: 'checkbox', 'aria-label': t(tr => tr('Select all'))});
        box.addEventListener('click', () => this.#all());
        head.push(el('th', {role: 'columnheader', class: 'check'}, box));
      }
      for (const c of this.#cols) {
        const th = el('th', {role: 'columnheader', class: c.align === 'end' ? 'end' : ''});
        if (c.sort) {
          th.setAttribute('aria-sort', sort?.column === c.id ? sort.direction : 'none');
          const b = el('button', {type: 'button', class: 'sort'}, c.label);
          b.addEventListener('click', () => this.#fire('x3-sort', nextSort(val(this.#sort), c)));
          th.append(b);
        } else th.append(c.label ?? '');
        head.push(th);
      }
      if (menu) head.push(el('th', {role: 'columnheader', class: 'menu'}, el('span', {class: 'x3-sr-only'}, t(tr => tr('More actions')))));
      this.#head.replaceChildren(...head);

      // the body
      const span = head.length, metas = this.#cols.slice(1).filter(c => (c.list ?? 'line') === 'line'); // the list's second line: every column not placed elsewhere
      const solo = kids => el('tr', {role: 'row'}, el('td', {role: 'gridcell', class: 'solo', colSpan: span}, ...kids));
      this.#body.replaceChildren(...(loading ? [solo([t(tr => tr('Loading…'))])]
        : !rows.length ? [solo([el('slot', {name: 'empty'}, t(tr => tr('No results')))])]
          : this.#shown.map((row, i) => {
            const tr = el('tr', {role: 'row', class: 'x3-row', 'aria-rowindex': String(p.start + i + 2)});
            tr.dataset.key = row.id;
            if (multi) tr.append(el('td', {role: 'gridcell', class: 'check'}, el('input', {type: 'checkbox', 'aria-labelledby': `r${i}`})));
            this.#cols.forEach((c, n) => {
              const v = row[c.id], o = v != null && typeof v === 'object' ? v : {text: v};
              const kids = [o.icon ? el('x3-icon', {key: o.icon, 'aria-hidden': 'true'}) : '', el('span', {class: 'v'}, String(o.text ?? ''))];
              const cell = el(n ? 'td' : 'th', {role: n ? 'gridcell' : 'rowheader', class: [n ? '' : 'title', c.align === 'end' ? 'end' : '', n && c.list === 'end' ? 'lend' : '', o.tone ?? ''].join(' ').trim()});
              if (!n) {
                cell.id = `r${i}`;
                cell.append(row.href ? el('a', {href: row.href}, ...kids) : el('span', {}, ...kids));
                if (o.sub) cell.append(el('span', {class: 'sub'}, o.sub));
                const meta = metas.map(m => String(textOf(row[m.id]))).filter(Boolean).flatMap((x, k) => [k ? ' · ' : '', el('span', {class: 'v'}, x)]);
                if (meta.length) cell.append(el('span', {class: 'meta'}, ...meta)); // each value isolated, so the line reads in the page's direction
              } else {
                cell.append(...kids);
                if (o.sub) cell.append(el('span', {class: 'sub'}, o.sub));
              }
              tr.append(cell);
            });
            if (menu) {
              const b = el('button', {type: 'button', class: 'x3-quiet x3-round x3-row-more'}, el('x3-icon', {key: 'more'})); // named by rowMenu
              tr.append(el('td', {role: 'gridcell', class: 'menu'}, b));
            }
            return tr;
          })));
      this.#paint();

      // the pager
      const nf = new Intl.NumberFormat(localeOf(this));
      this.#pager.hidden = p.pages < 2;
      this.#pager.querySelector('.range').textContent = t(tr => tr('{from}–{to} of {total}', {from: nf.format(p.start + 1), to: nf.format(p.end), total: nf.format(rows.length)}));
      const [prev, next] = this.#pager.querySelectorAll('button');
      prev.setAttribute('aria-label', t(tr => tr('Previous page'))); prev.disabled = p.page === 0;
      next.setAttribute('aria-label', t(tr => tr('Next page'))); next.disabled = p.page >= p.pages - 1;
      this.#bar.querySelector('.clear').textContent = t(tr => tr('Clear selection'));
      this.#bar.querySelector('.all input').setAttribute('aria-label', t(tr => tr('Select all')));
      const acts = this.#actions.filter(a => a !== '-' && a.bulk).map(a => {
        const b = el('button', {type: 'button', class: 'x3-secondary'}, a.icon ? el('x3-icon', {key: a.icon}) : null, el('span', {}, a.label));
        b.addEventListener('click', () => this.#fire('x3-action', {action: a.id, ids: [...this.#selected()]}));
        return b;
      });
      this.#bar.querySelector('.acts').replaceChildren(...acts);

      this.#rm?.refresh();
      this.#grid.refresh();
      if (focused && !this.#table.contains(this.#root.activeElement)) this.#grid.focus();
    }

    // selection state only: the checkboxes, aria-selected, the bulk bar and its count
    #paint() {
      const sel = this.#selected(), ids = this.#ids(), multi = this.#multi;
      for (const tr of this.#body.querySelectorAll('tr[data-key]')) {
        const on = sel.has(this.#idOf(tr));
        if (this.#selectable) tr.setAttribute('aria-selected', String(on));
        const box = tr.querySelector('.check input');
        if (box) box.checked = on;
      }
      const state = selectState(ids, sel);
      for (const box of [this.#head.querySelector('.check input'), this.#bar.querySelector('.all input')]) {
        if (!box) continue;
        box.checked = state === 'all';
        box.indeterminate = state === 'some';
      }
      this.#table.classList.toggle('selecting', multi && sel.size > 0);
      this.#bar.hidden = !multi || !sel.size;
      const count = this.#bar.querySelector('.count');
      const text = sel.size ? this.#t(tr => tr('{#} selected', {count: sel.size})) : '';
      if (count.textContent !== text) count.textContent = text;
    }

    #idOf(tr) { const k = tr.dataset.key; return this.#shown.find(r => String(r.id) === k)?.id ?? k; }
    #rowOf(e) { return e.composedPath().find(n => n.matches?.('tr[data-key]') && this.#body.contains(n)); }
    #control(e) { return e.composedPath().find(n => n.matches?.('a,button,input') && this.#table.contains(n)); }
    #labelOf(tr) { const r = this.#shown.find(x => String(x.id) === tr.dataset.key); return r?.label ?? textOf(r?.[this.#cols[0]?.id]); }
    #fire(type, detail) { this.dispatchEvent(new win.CustomEvent(type, {bubbles: true, composed: true, detail})); }
    #select(ids) { this.#fire('x3-selection', {ids}); this.#paint(); } // painted from the app's cell again, so an ignored event changes nothing
    #toggle(id, range = false) {
      const sel = this.#selected(), on = !sel.has(id);
      if (!this.#multi) return this.#select(on ? [id] : []);
      for (const x of range && this.#anchor != null ? rangeOf(this.#ids(), this.#anchor, id) : [id]) on ? sel.add(x) : sel.delete(x);
      this.#anchor = id;
      this.#select([...sel]);
    }
    #all() {
      const sel = this.#selected(), ids = this.#ids(), on = selectState(ids, sel) !== 'all';
      for (const id of ids) on ? sel.add(id) : sel.delete(id);
      this.#select([...sel]);
    }
    #open(tr) {
      const link = tr.querySelector('.title a');
      link ? link.click() : this.#fire('x3-open', {id: this.#idOf(tr)});
    }
    #go(n) { this.#page = n | 0; this.#render(); }
    #list() { return win.getComputedStyle(this.#table).getPropertyValue('--x3-table-list').trim() === '1'; }

    #items(tr) {
      const id = this.#idOf(tr), row = this.#shown.find(r => r.id === id);
      if (!row) return null;
      const allow = row.actions ? new Set(row.actions) : null;
      const items = this.#actions.filter(a => a === '-' || !allow || allow.has(a.id)).map(a => (a === '-' ? a
        : {label: a.label, icon: a.icon, description: a.description, danger: a.danger, run: () => this.#fire('x3-action', {action: a.id, ids: [id]})}));
      if (this.#multi) items.unshift({label: this.#t(tr => tr('Select')), checked: this.#selected().has(id), run: () => this.#toggle(id)}, '-');
      while (items[0] === '-') items.shift();
      while (items.at(-1) === '-') items.pop();
      return items;
    }

    #click(e) {
      const tr = this.#rowOf(e), ctl = this.#control(e);
      if (!tr) return;
      const id = this.#idOf(tr);
      if (ctl?.matches('.check input')) return this.#toggle(id, e.shiftKey);
      if (ctl) return;
      if (!this.#multi && this.#selectable) return this.#toggle(id);
      if (this.#list()) this.#table.classList.contains('selecting') ? this.#toggle(id) : this.#open(tr);
    }

    #key(e) {
      if (e.defaultPrevented || e.isComposing) return;
      const t = e.composedPath()[0], tr = t.closest?.('tr[data-key]');
      const onCell = t.matches?.('[role=gridcell],[role=rowheader]');
      const mod = e.ctrlKey || e.metaKey;
      if (e.key === 'Escape' && this.#multi && this.#selected().size) { e.preventDefault(); return this.#select([]); }
      if (this.#multi && mod && e.key.toLowerCase() === 'a') { e.preventDefault(); const sel = this.#selected(); for (const id of this.#ids()) sel.add(id); return this.#select([...sel]); }
      if (!tr || !onCell) return;
      if (e.key === ' ' && this.#selectable) { e.preventDefault(); this.#toggle(this.#idOf(tr), e.shiftKey); }
      else if (e.key === 'Enter') { e.preventDefault(); this.#open(tr); }
    }
  });
}

// the sheets (one copy per document)
const TABLE_SHEET = /* @__PURE__ */ sheet(TABLE_CSS);
