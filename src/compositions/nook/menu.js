// Nook's full menu (lazy: loaded on first open). An <x3-popover surface> above the handle (a bottom sheet
// on compact screens): a header that is the search field itself (with Back while it holds a query or a step, and nook
// options), the quick items and one section per command group, as a list (a row per item: icon, label,
// description, value or shortcut) or a grid of tiles (`nook.view`): the same elements, laid out by CSS. Search is the app's own
// search embedded (the search driver, else a filter over the commands): while a query is active the grid gives way to its detailed results. Unavailable
// commands stay in the grid, dimmed, with their reason. Back, Backspace (outside a text field with text) and Android Back go
// back one level (a step, the results, a tile's card). Escape clears a typed query first, and otherwise (in a step too) closes.
import {turn} from '../../internal/driver.js';
import {sheet} from '../../core/sheet.js';
import {restoreFocus} from '../../core/popover.js';
import {focusTo} from '../../core/focus.js';
import {fillMenu} from '../../core/menu.js';
import {aria} from '../../core/keys-identity.js';
import {hover} from '../../core/tokens.js';
import {fold, install as picker} from '../pick/index.js';
import {commandRow, runCommand} from '../pick/commands.js';
import {menuGroups, valueText} from './model.js';

export const MENU_CSS = `
.menu:not(:state(sheet)){inline-size:min(28rem,calc(100vw - 16px));--x3-popover-max-inline-size:28rem}
.menu::part(surface){padding:0;display:flex;flex-direction:column;max-block-size:min(36rem,80dvh,var(--x3nk-cap,100dvh));overflow:hidden}
.menu:state(sheet)::part(surface){max-block-size:var(--x3nk-cap,none);padding-block-end:var(--x3-inset-bottom)}
.menu[data-q]::part(surface){block-size:min(36rem,80dvh)}
.menu::part(surface){min-block-size:max(var(--x3nk-q,0px),var(--x3nk-hold,0px))}
.menu::part(head){display:none}
.menu::part(grip){margin-block:0 -1.25rem;padding-block-end:1.25rem}
${hover('.tile:hover{background:var(--x3-surface-3)}')}
.body{flex:1;min-block-size:0;overflow:auto;overscroll-behavior:contain;padding:var(--x3-space-3) var(--x3-space-4) var(--x3-space-5)}
.body,.groups{display:flex;flex-direction:column;gap:var(--x3-space-6)}
.menu[data-q] .body{display:none}
.why{flex:none;padding:0 var(--x3-space-4) var(--x3-space-2);font-size:var(--x3-text-xs);color:var(--x3-fg-muted)}
.why:empty{display:none}
.gh{margin:0 0 var(--x3-space-2);font-size:var(--x3-text-xs);font-weight:var(--x3-weight-strong);color:var(--x3-fg-muted);text-transform:uppercase;letter-spacing:.04em}
.gg{display:grid;grid-template-columns:repeat(auto-fill,minmax(4.25rem,1fr));gap:var(--x3-space-2)}
.menu:state(sheet) .gg{grid-template-columns:repeat(auto-fill,minmax(3.75rem,1fr))}
.tile{position:relative;display:grid;justify-items:center;align-content:center;gap:var(--x3-space-1);min-block-size:max(3.5rem,var(--x3-hit,0px));min-inline-size:0;padding:var(--x3-space-2) var(--x3-space-1);border:0;border-radius:var(--x3-radius-3);background:var(--x3-surface-2);color:var(--x3-fg);font-size:var(--x3-text-xs);cursor:pointer;--x3-icon-size:1.5rem;transition:background-color var(--x3-duration-2) var(--x3-ease-standard)}
.l,.v{max-inline-size:100%;line-height:1.25;text-align:center;unicode-bidi:plaintext}
.l{display:none;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;color:inherit}
.tile[data-bare] .l{display:-webkit-box}
.e{display:contents}.d,.k,.sw{display:none}
.v{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-variant-numeric:tabular-nums;color:var(--x3-fg-muted)}
.tile[aria-pressed=true]{background:var(--x3-accent);color:var(--x3-accent-ink)}
.tile[aria-pressed=true] .v{color:inherit}
.tile[aria-disabled=true]{opacity:.45}
.tile.x3-pressing{background:var(--x3-surface-3)}
.qr[hidden]{display:none}
.pk{display:flex;flex-direction:column;min-block-size:0;flex:none}
.menu[data-q] .pk{flex:1}
.sub::part(head){display:none}
.sub::part(surface){display:grid;grid-template-columns:auto 1fr;align-items:center;column-gap:var(--x3-space-1)}
.sub::part(grip),.sub>*{grid-column:1/-1}
.sub>.bk{grid-column:1;inline-size:2.75rem;min-block-size:2.75rem;padding:0;justify-content:center}
.sub>.bk+[role=presentation]{grid-column:2;padding-inline-start:0}
:dir(rtl) .bk x3-icon{scale:-1 1}
.cm>.ct{padding-block:var(--x3-space-2);font-size:var(--x3-text-md);font-weight:var(--x3-weight-strong);color:var(--x3-fg);letter-spacing:normal;text-transform:none}
.cm>.cd{padding:0 var(--x3-space-3) var(--x3-space-2);font-size:var(--x3-text-sm);font-weight:var(--x3-weight-regular);color:var(--x3-fg-muted);letter-spacing:normal;text-transform:none}
.ls .gg{display:flex;flex-direction:column;gap:var(--x3-space-1);container-type:inline-size}
.ls .tile{grid-template:"i l e" "i d e"/auto 1fr auto;min-block-size:max(2.75rem,var(--x3-hit,0px));justify-items:start;align-items:center;column-gap:var(--x3-space-3);row-gap:0;padding:var(--x3-space-2) var(--x3-space-3);font-size:var(--x3-text-sm);text-align:start}
.ls .tile,.ls .tile[aria-pressed=true]{background:none;color:inherit}
${hover('.ls .tile:hover{background:var(--x3-state-hover)}')}.ls .tile.x3-pressing{background:var(--x3-state-press)}
.ls x3-icon{grid-area:i}
.ls .l{grid-area:l;display:block;overflow-wrap:anywhere;text-align:start}
.ls .d{grid-area:d;display:block;font-size:var(--x3-text-xs);color:var(--x3-fg-muted)}
.ls .e{grid-area:e;display:flex;align-items:center;gap:var(--x3-space-2)}
.ls .k{display:block;font-size:var(--x3-text-xs);color:var(--x3-fg-subtle);font-variant-numeric:tabular-nums;white-space:nowrap}
@container (max-width:360px){.ls .k{display:none}}
.ls [aria-pressed] .sw{display:block;inline-size:2.25rem;block-size:1.25rem;padding:.125rem;box-sizing:border-box;border:1px solid var(--x3-line-strong);border-radius:1rem;background:var(--x3-surface-3)}
.sw::after{content:"";display:block;inline-size:0;border:.4rem solid var(--x3-fg-muted);border-radius:50%}
.ls [aria-pressed=true] .sw{background:var(--x3-accent);border-color:var(--x3-accent)}
[aria-pressed=true] .sw::after{margin-inline-start:auto;border-color:var(--x3-accent-ink)}
@media (prefers-reduced-motion:reduce){.tile{transition:none}}
@media (forced-colors:active){.tile{border:1px solid ButtonText}.tile[aria-pressed=true]{background:Highlight;color:HighlightText;border-color:Highlight}.tile[aria-pressed=true] .v{color:inherit}}
`;
// a list row narrower than 360 px drops its shortcut, so the label keeps its room
// the embedded search is part of this one surface, not a card inside it; the results give way to the grid while the field is empty
// (forced colours: a shortcut chip keeps a light ground in the highlighted row, so it gets its own text colour)
// it is the menu's header: no border, the focus ring only; Back (which also leaves a step: the pick's own crumb
// would be a second one) and nook options sit in its row
const FLAT = `:host([data-e]) .list{display:none}.inline .shell{background:none;border-radius:0;box-shadow:none}
.bar{padding-inline:var(--x3-space-2)}
:host([data-sub]) .bar>x3-icon,.nb[hidden],.crumb{display:none}
.nb{flex:none;display:grid;place-items:center;inline-size:2.75rem;block-size:2.75rem;padding:0;border:0;border-radius:var(--x3-radius-3);background:none;color:var(--x3-fg-muted);cursor:pointer}
${hover('.nb:hover{background:var(--x3-surface-3)}')}:dir(rtl) .bk x3-icon{scale:-1 1}
@media (forced-colors:active){.row[aria-selected=true] kbd{color:CanvasText;background:Canvas}}`;

const menus = new WeakMap(); // frame -> controller


export function open(nook, view, {ui, from, anchor, placement, find}) {
  const m = menus.get(nook) ?? menus.set(nook, build(nook, ui)).get(nook);
  m.show(from, anchor, placement);
  if (find) m.find();
  return m;
}

function build(nook, ui) {
  const doc = ui.doc, root = nook.root, T = s => nook.t(s), cmds = ui.commands, win = ui.win;
  const css = MENU_SHEET(ui.doc);
  if (!root.adoptedStyleSheets.includes(css)) root.adoptedStyleSheets = [...root.adoptedStyleSheets, css];
  const pop = doc.createElement('x3-popover');
  pop.className = 'menu';
  pop.setAttribute('surface', '');
  pop.toggleAttribute('data-x3-menu', true); // a press outside that closes it does nothing else
  pop.innerHTML = '<div class="pk"></div><div class="why" role="status"></div><div class="body"><div class="gs qs" hidden><h3 class="gh"></h3><div class="gg qr" role="group"></div></div><div class="groups"></div></div>';
  root.append(pop);
  const $ = s => pop.querySelector(s), qr = $('.qr'), qs = $('.qs'), why = $('.why'), groupsEl = $('.groups'), pk = $('.pk'), body = $('.body');
  let after = null, offs = [], anchor = null, back = null, pick = null, bk = null, opt = null, finding = false, watcher = null, at = null; // at: the tile that is the grid's one Tab stop; finding: a query or a step is showing

  /* ---- search: the app's own, embedded; else a filter over the commands ---- */
  const source = {
    id: 'nook',
    run(text) {
      const words = fold(text).split(/\s+/).filter(Boolean), rows = [];
      groups(true).forEach((g, i) => {
        for (const s of g.items) {
          if (words.every(w => fold([s.label, s.group, s.description, ...s.aliases].join(' ')).includes(w)))
            rows.push({...commandRow(s), section: {id: `g:${g.label}`, label: g.label, order: -i}});
        }
      });
      return rows;
    },
  };
  const close = () => pop.hide();
  const btn = (cls, icon, fn) => { const b = doc.createElement('button'); b.type = 'button'; b.className = cls; b.innerHTML = `<x3-icon key="${icon}"></x3-icon>`; b.addEventListener('click', fn); return b; };
  // nook's own on/off switch is only offered where the app lets people turn the nook off; without that, a tile for it would be a dead control
  // the lists leave out the nook's own group (the header's options and the long-press hold them); search still finds it
  const groups = all => menuGroups(nook.items(), {only: nook.scopeNames()}).filter(g => all || !g.own);
  const surface = () => pop.shadowRoot?.querySelector('[part=surface]');
  // the results replace the grid: a sheet keeps the height it had, so its top edge (and the grip under the thumb) stays put while typing
  const empty = () => {
    const q = !!pick && (!!pick.input.value || !!pick.step), sf = surface();
    pick?.host.toggleAttribute('data-e', !q);
    pick?.host.toggleAttribute('data-sub', q);
    if (bk) bk.hidden = !q;
    if (sf) { if (q && !pop.hasAttribute('data-q') && pop.presentation === 'sheet') pop.style.setProperty('--x3nk-q', `${sf.offsetHeight}px`); else if (!q) pop.style.removeProperty('--x3nk-q'); }
    pop.toggleAttribute('data-q', q);
    finding = q;
    // Android Back steps back one level (a step, then the results); created per level, on top of the popover's own
    if (q && !watcher && pop.open && win.CloseWatcher) { try { watcher = new win.CloseWatcher(); watcher.onclose = () => { watcher = null; up(); }; } catch { /* needs a user gesture in some engines */ } }
    else if (!q && watcher) { watcher.destroy(); watcher = null; }
  };
  function makePick() {
    const search = nook.drivers.search, shared = {
      presentation: 'inline', container: pk, label: () => T('Search'), placeholder: () => T('Search…'),
      // a plain command runs once the menu is closed (focus and flags back where they were); a step's answer returns to the grid
      onDone: (row, meta) => (meta.step ? leave() : close()),
      onEscape: close,
      onPaint: empty, // a query or a step ended without an input event (Escape, Back): the grid returns
    };
    const p = search
      ? search.pick({...shared, commands: true, defer: n => { after = n; }})
      : picker(ui).create({
        ...shared, sources: [source],
        live: row => { if (p.step) return null; const s = cmds.get(row.id); return s ? commandRow(s) : {disabled: true, why: ''}; }, // a step's rows are not commands
        onAccept: async row => (await runCommand(ui, row.id, {source: 'nook', defer: n => { after = n; }})),
      });
    if (!search) offs.push(p.track(cmds));
    const pr = p.host.shadowRoot;
    pr.adoptedStyleSheets = [...pr.adoptedStyleSheets, FLAT_SHEET(ui.doc)];
    p.input.addEventListener('input', empty);
    // Escape clears a typed query (the grid returns); otherwise, in a step too, it closes the menu
    pk.addEventListener('keydown', e => { if (e.key === 'Escape' && !e.isComposing) { e.preventDefault(); e.stopPropagation(); finding && !pick.step ? up() : close(); } }, true);
    return p;
  }
  /** The field: focused with `text` in it (typing in the grid, Mod+K). Its query or step replaces the grid. */
  function enter(text = '') {
    if (!text && finding) { focusTo(pick.input); return; }
    pick.open(text);
    empty();
  }
  const grid = () => { calm = true; focusTo(at?.isConnected ? at : tiles()[0] ?? pick.input); };
  /** Back to the grid: every step and the query go. */
  function leave() {
    while (pick.step) pick.back();
    pick.input.value = '';
    empty();
    grid();
  }
  /** One level back: a step to what led to it, the results to the grid. */
  function up() {
    if (pick.step) pick.back(); else pick.input.value = '';
    empty();
    if (!finding) grid(); else if (!ui.env().touch) focusTo(pick.input);
  }
  /** Ask `step` (a pick step) in the menu's search field. */
  function ask(step) {
    enter();
    pick.ask(step);
    empty();
  }

  /* ---- the grid ---- */
  const tiles = () => [...pop.querySelectorAll('.tile')];
  const key = s => `${s.name}|${s.icon}|${s.type ?? ''}`;
  let sig = '';
  function tile(s) {
    const b = doc.createElement('button');
    b.type = 'button';
    b.className = 'tile';
    b.dataset.name = s.name;
    // icon, label, description (list), then the end: value, shortcut (list) and switch (list, a toggle)
    const span = c => Object.assign(doc.createElement('span'), {className: c}), e = span('e');
    e.append(span('v'), span('k'), span('sw'));
    b.append(doc.createElement('x3-icon'), span('l'), span('d'), e);
    return b;
  }
  const touch = () => ui.env().touch;
  function fill(b, s) {
    const v = valueText(s, (f, x) => nook.fields.format(f, x));
    const name = v ? `${s.label}: ${v}` : s.label, ic = b.firstChild, [, l, dl, e] = b.children, [val, k] = e.children;
    l.textContent = s.label;
    val.textContent = v ?? '';
    val.hidden = v == null;
    k.textContent = s.display?.[0] ?? '';
    b.toggleAttribute('data-bare', !s.icon);
    if (s.icon) { if (ic.getAttribute('key') !== s.icon) ic.setAttribute('key', s.icon); ic.hidden = false; } else ic.hidden = true;
    b.setAttribute('aria-label', name);
    // desktop grid: the tooltip names it (and its shortcut); the list shows its label, and a dimmed row's reason; a touch long-press opens the tile's menu instead
    const tip = touch() ? '' : !s.enabled ? (listed() || !s.icon ? s.unavailable : `${name}: ${s.unavailable}`) : !listed() && s.icon && name;
    if (tip) b.dataset.tip = tip; else delete b.dataset.tip;
    const ks = s.keys.map(k => { try { return aria(k); } catch { return ''; } }).filter(Boolean).join(' ');
    ks ? b.setAttribute('aria-keyshortcuts', ks) : b.removeAttribute('aria-keyshortcuts');
    // unavailable: exposed as such (aria-disabled="true"), with its reason as the description, on one line (the reason shows on a press or hover)
    if (s.enabled) b.removeAttribute('aria-disabled'); else b.setAttribute('aria-disabled', 'true');
    const d = s.enabled ? s.description : s.unavailable;
    dl.textContent = s.enabled ? d ?? '' : '';
    d ? b.setAttribute('aria-description', d) : b.removeAttribute('aria-description');
    if (s.type === 'toggle') b.setAttribute('aria-pressed', String(!!s.value)); else b.removeAttribute('aria-pressed');
  }
  function paint() {
    const q = nook.mode.getValue() === 'on' ? nook.quick() : [], gs = groups(); // off, the page shows its own actions
    const next = JSON.stringify([q.map(key), gs.map(g => [g.label, g.items.map(key)])]);
    if (next !== sig) {
      const on = root.activeElement, held = on?.classList?.contains('tile') && pop.contains(on) ? [on.dataset.name, qr.contains(on)] : null; // a rebuild keeps keyboard focus on the same tile
      sig = next;
      qr.replaceChildren(...q.map(s => tile(s)));
      groupsEl.replaceChildren(...gs.map((g, gi) => {
        const sec = doc.createElement('section'), h = doc.createElement('h3'), grid = doc.createElement('div'), id = `x3nkg-${gi}`;
        sec.className = 'gs';
        h.className = 'gh';
        h.id = id;
        h.append(g.label);
        grid.className = 'gg';
        grid.setAttribute('role', 'group');
        grid.setAttribute('aria-labelledby', id);
        grid.append(...g.items.map(s => tile(s)));
        sec.append(h, grid);
        return sec;
      }));
      at = null;
      if (held) focusTo(tiles().find(t => t.dataset.name === held[0] && qr.contains(t) === held[1]));
    }
    q.forEach((s, i) => fill(qr.children[i], s));
    for (const t of groupsEl.querySelectorAll('.tile')) { const s = nook.item(t.dataset.name); if (s) fill(t, s); }
    qs.hidden = !q.length;
    qs.firstChild.textContent = T('Quick items');
    qr.setAttribute('aria-label', T('Quick items'));
    layout();
    rove(at?.isConnected ? at : tiles()[0]);
  }
  const listed = () => nook.prefs.view !== 'grid';
  /** List or grid, as `nook.view` says: the same tiles, so focus stays put; the item at the top of the view (or the focused one) keeps its place and the menu its size. */
  function layout() {
    const L = listed();
    if (L === pop.classList.contains('ls')) return;
    const on = root.activeElement, top = body.getBoundingClientRect().top, sf = surface();
    const a = on?.classList?.contains('tile') && pop.contains(on) ? on : tiles().find(t => t.getBoundingClientRect().bottom > top), y = a?.getBoundingClientRect().top;
    if (pop.open && sf) pop.style.setProperty('--x3nk-hold', `${sf.offsetHeight}px`);
    pop.classList.toggle('ls', L);
    if (a) body.scrollTop += a.getBoundingClientRect().top - y;
  }
  const rove = b => { at = b ?? null; tiles().forEach(t => { t.tabIndex = t === b ? 0 : -1; }); };
  pop.addEventListener('focusin', e => { if (e.target.classList?.contains('tile')) rove(e.target); if (calm) ui.tooltips?.hide(); });
  // a tile's tooltip goes below it, or beside it on its section's last row (the next section's heading is there); never above, where the heading is
  const aim = e => { const t = e.target.closest?.('.tile'), r = t?.getBoundingClientRect(); if (t) t.dataset.tipPlacement = [...t.parentNode.children].some(x => x.getBoundingClientRect().top > r.top + 2) ? 'bottom-center' : 'end'; };
  for (const type of ['focusin', 'pointerover']) pop.addEventListener(type, aim);
  // a tile that takes focus on its own (the menu opening, search clearing) names nothing: its tooltip would cover the heading above it; a key or a press ends that
  let calm = false;
  for (const t of ['keydown', 'pointerdown']) pop.addEventListener(t, () => { calm = false; }, true);

  // arrows move through the grid as it is drawn (physical: Left is left in either direction), Up and Down to the nearest row
  body.addEventListener('keydown', e => {
    const r = x => x.getBoundingClientRect(), all = tiles().sort((a, b) => r(a).top - r(b).top || r(a).left - r(b).left), i = all.indexOf(e.target);
    if (i < 0) return;
    const me = r(e.target), cx = me.left + me.width / 2;
    const row = dir => { // the nearest row above or below, then the tile whose centre is closest to ours
      const there = all.filter(t => (dir < 0 ? r(t).bottom <= me.top + 1 : r(t).top >= me.bottom - 1));
      if (!there.length) return null;
      const edge = dir < 0 ? Math.max(...there.map(t => r(t).top)) : Math.min(...there.map(t => r(t).top));
      return there.filter(t => Math.abs(r(t).top - edge) < 2).sort((a, b) => Math.abs(r(a).left + r(a).width / 2 - cx) - Math.abs(r(b).left + r(b).width / 2 - cx))[0];
    };
    const line = all.filter(t => Math.abs(r(t).top - me.top) < 2), whole = e.ctrlKey; // Home and End: this row's ends (the whole grid's with Ctrl)
    // the list: Up and Down step through it, Home and End go to its ends; Left and Right do nothing
    const to = (pop.classList.contains('ls') ? {ArrowUp: all[i - 1], ArrowDown: all[i + 1], Home: all[0], End: all.at(-1)}
      : {ArrowLeft: all[i - 1], ArrowRight: all[i + 1], ArrowUp: row(-1), ArrowDown: row(1), Home: whole ? all[0] : line[0], End: whole ? all.at(-1) : line.at(-1)})[e.key];
    if (e.key in {ArrowLeft: 1, ArrowRight: 1, ArrowUp: 1, ArrowDown: 1, Home: 1, End: 1} && !e.altKey && !e.metaKey && (!e.ctrlKey || e.key === 'Home' || e.key === 'End')) {
      e.preventDefault();
      to?.focus();
      return;
    }
    // typing jumps to the search
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && e.key !== ' ' && !e.isComposing) { e.preventDefault(); enter(e.key); }
  });

  const label = () => {
    bk.setAttribute('aria-label', T('Back'));
    opt.setAttribute('aria-label', T('Nook options'));
    pop.setAttribute('label', T('Menu'));
  };

  async function run(b) {
    const s = nook.item(b.dataset.name);
    if (!s) return;
    why.textContent = '';
    if (!s.enabled) { why.textContent = `${s.label}: ${s.unavailable}`; return; }
    // a plain command runs once the menu has closed (focus is back where it was), as from the search
    if (!s.pref && !s.params?.length) { after = s.name; close(); return; }
    const r = await nook.runState(s, {source: 'menu', say: false});
    if (r.expand && s.pref) { const P = ui.prefs, st = nook.fields.control(s.pref, {presentation: 'step', surface: 'nook', cell: P.cell(s.name), set: v => P.set(s.name, v)}); if (st) ask(st); }
    else if (r.expand) { const a = await runCommand(ui, s.name, {source: 'nook'}); if (a?.ask) ask(a.ask); }
    else if (!r.ok && r.why) why.textContent = `${s.label}: ${r.why}`;
  }
  body.addEventListener('click', e => { const b = e.target.closest?.('.tile'); if (b) run(b); });

  // a long-press (touch), right-click or the menu key on a tile: what it is, and what can be done with it (it never runs the tile)
  const off = ui.contextMenu(body, ctx => {
    const s = nook.item(ctx.item.dataset.name), km = nook.drivers.keymap;
    if (!s) return null;
    const mine = nook.quick().some(x => x.name === s.name);
    const el = doc.createElement('x3-menu');
    el.className = 'sub cm';
    pop.append(el); // inside the nook's popover: opening it does not light-dismiss the menu
    // Back, the item's name (the one heading), its description (quieter), then what can be done with it
    fillMenu(el, [
      s.icon && nook.pinnable && {label: T(mine ? 'Remove from quick items' : 'Add to quick items'), icon: mine ? 'close' : 'star', run: () => nook.pinQuick(s.name, !mine)},
      km?.edit && !s.pref && !(ui.mq('(any-pointer:coarse)') && !ui.mq('(any-pointer:fine)')) && {label: T('Change shortcut'), icon: 'keyboard', run: () => { close(); setTimeout(() => km.edit(s.name), 0); }},
    ].filter(Boolean));
    const div = (cls, text) => { const d = doc.createElement('div'); d.className = cls; d.setAttribute('role', 'presentation'); d.textContent = text; return d; };
    const b = btn('bk', 'back', () => el.hide());
    b.setAttribute('aria-label', T('Back'));
    el.prepend(b, div('ct', s.label), ...(s.description ? [div('cd', s.description)] : []));
    el.noFocus = true; // the first action takes focus, not Back
    el.addEventListener('toggle', ev => { if (ev.newState === 'closed') el.remove(); else focusTo(el.items[1] ?? el.items[0], {preventScroll: true}); });
    el.addEventListener('keydown', e => {
      if (e.key === 'Backspace') { e.preventDefault(); el.hide(); } // back to the grid
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } // closes the whole menu
    }, true);
    return el;
  }, {for: '.tile', placement: 'bottom-start', label: ctx => ctx.item.getAttribute('aria-label')});

  // Tab cycles the field, the header's buttons and the grid (one Tab stop); it never walks out into the page behind the menu
  pop.addEventListener('keydown', e => {
    if (e.key !== 'Tab' || e.defaultPrevented || finding || e.altKey || e.ctrlKey || e.metaKey) return;
    const head = [pick.input, opt], stops = [...head, ...(at?.isConnected ? [at] : [])];
    const i = stops.indexOf(root.activeElement === pick.host ? pick.host.shadowRoot.activeElement : root.activeElement);
    if (i < 0) return;
    const to = stops[(i + (e.shiftKey ? -1 : 1) + stops.length) % stops.length];
    e.preventDefault();
    to.focus();
  });
  // Backspace goes back one level, unless it is editing text
  pop.addEventListener('keydown', e => {
    const t = e.composedPath()[0];
    if (e.key !== 'Backspace' || e.defaultPrevented || !finding || (t.matches?.('input:not([type=range],[type=checkbox],[type=radio]),textarea,[contenteditable]') && (t.value ?? t.textContent))) return;
    e.preventDefault();
    up();
  });
  // focus that goes elsewhere on its own (a click or a script, not Tab) closes it, like any popover
  pop.addEventListener('focusout', e => {
    const to = e.relatedTarget;
    if (pop.open && to && !within(to) && !to.closest?.('[data-x3-keep-open]')) close();
  });
  pop.addEventListener('keydown', e => { if (e.key === 'Escape' && !e.defaultPrevented && !e.isComposing) { e.preventDefault(); e.stopPropagation(); close(); } }); // the pick's own Escape (clear, step back, leave search) never gets here
  // the header: the search field, with Back before it and nook options after it, all in the field's own row
  pick = makePick();
  const bar = pick.host.shadowRoot.querySelector('.bar');
  bk = btn('nb bk', 'back', up); opt = btn('nb opt', 'settings', () => nook.open('options', {back: true}));
  bk.hidden = true;
  bar.prepend(bk);
  bar.append(opt);

  // closing returns focus to where it was (the field inside is in another shadow tree, which the popover's own restore does not see through)
  const within = n => { for (; n; n = n.parentNode ?? n.host) if (n === pop) return true; return false; };
  pop.addEventListener('x3-close', e => {
    if (e.target !== pop) return; // a tile's own menu closing is not this one
    offs.splice(0).forEach(f => f());
    pop.style.removeProperty('--x3nk-hold');
    while (pick.step) pick.back();
    pick.input.value = '';
    empty();
    anchor?.setAttribute('aria-expanded', 'false');
    restoreFocus(doc, back ?? (nook.handle?.contains(anchor) ? null : anchor), within); // never the handle
    const name = after, from = anchor;
    after = null;
    if (name) setTimeout(() => cmds.invoke(name, undefined, {source: 'nook', invoker: from}), 0); // once focus is back; what it opens is placed at the nook (or the app's button)
  });

  return {
    get isOpen() { return pop.open; },
    el: pop,
    get pick() { return pick; },
    ask,
    /** Search mode with the field focused (Mod+K falling back to the menu). */
    find() { enter(); },
    show(from, external, place) {
      if (pop.open) return;
      anchor = nook.handle?.contains(from) ? nook.handle : from; // placed at the dot (the small handle's mark), opened by the handle
      label();
      const r = from.getBoundingClientRect(), right = r.left + r.width / 2 > win.innerWidth / 2; // the handle's physical side
      // inward from the handle's edge; at an app's own control, toward the larger side of the screen
      pop.setAttribute('placement', place ?? (external ? (r.top + r.height / 2 > win.innerHeight / 2 ? 'top' : 'bottom') : nook.placement));
      why.textContent = '';
      sig = '';
      pop.toggleAttribute('data-touch', ui.env().touch);
      paint();
      const on = (type, fn) => offs.push(nook.listen(type, fn));
      on('change', paint);
      on('registry', paint);
      const lab = () => paint();
      nook.addEventListener('x3-nook-change', lab);
      offs.push(() => nook.removeEventListener('x3-nook-change', lab));
      // Mod+K reaches the menu's own search while it is open
      offs.push(turn(ui, {name: 'nook.find', label: T('Search'), icon: 'search', group: undefined, keys: ['Mod+K'], allowInEditable: true, overLayers: true, listed: false, priority: 100, run: () => enter()}));
      const thaw = ui.flags.freeze();
      if (thaw) offs.push(thaw);
      pop.show(from);
      back = pop.invoker; // the focus to come back to: the nook itself when it was clicked, else whatever had it
      anchor.setAttribute('aria-expanded', 'true');
      empty();
      // a keyboard: focus the grid; touch: no keyboard popping up
      if (!ui.env().touch) { calm = true; focusTo(at); }
      else if (pop.presentation !== 'sheet') { pop.tabIndex = -1; focusTo(pop, {preventScroll: true, quiet: true}); }
    },
    close,
    dispose() { offs.splice(0).forEach(f => f()); close(); off(); pick.dispose(); pop.remove(); menus.delete(nook); }, // listeners first: nothing paints into a window that is going away
  };
}

// the sheets (one copy per document)
const MENU_SHEET = /* @__PURE__ */ sheet(MENU_CSS);
const FLAT_SHEET = /* @__PURE__ */ sheet(FLAT);
