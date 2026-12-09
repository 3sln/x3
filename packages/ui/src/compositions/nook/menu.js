// Nook's full menu (lazy: loaded on first open). An <x3ui-popover surface> above the handle (a bottom sheet
// on compact screens): a header (search, nook options, close), the quick items and one grid of tiles per command
// group. Search is the app's own search embedded (the search driver, else a filter over the commands): while a
// query is active the grid gives way to its detailed results. Unavailable commands stay in the grid, dimmed, with their reason.
import {sheet} from '../../internal/driver.js';
import {restoreFocus} from '../../core/popover.js';
import {focusTo} from '../../core/focus.js';
import {fillMenu} from '../../core/menu.js';
import {aria} from '../../core/keys-identity.js';
import {hover} from '../../core/tokens.js';
import {fold, install as picker} from '../pick/index.js';
import {commandRow, runCommand} from '../pick/commands.js';
import {menuGroups, valueText} from './model.js';

export const MENU_CSS = `
.menu:not(:state(sheet)){inline-size:min(28rem,calc(100vw - 16px));--x3ui-popover-max-inline-size:28rem}
.menu::part(surface){padding:0;display:flex;flex-direction:column;max-block-size:min(36rem,80dvh,var(--x3nk-cap,100dvh));overflow:hidden}
.menu:state(sheet)::part(surface){max-block-size:var(--x3nk-cap,none);padding-block-end:var(--x3-inset-bottom)}
.menu[data-q]::part(surface){block-size:min(36rem,80dvh)}
.menu::part(head){display:none}
.menu::part(grip){margin-block:0 -1.25rem;padding-block-end:1.25rem}
.mhd{flex:none;display:flex;align-items:center;gap:var(--x3-space-1);padding:0 var(--x3-space-2) 0 var(--x3-space-4);font-size:var(--x3-text-sm);color:var(--x3-fg-muted)}
.mhd span{flex:1}
.mhd button{display:grid;place-items:center;inline-size:2.75rem;block-size:2.75rem;padding:0;border:0;border-radius:var(--x3-radius-3);background:none;color:var(--x3-fg-muted);cursor:pointer}
${hover('.mhd button:hover,.tile:hover{background:var(--x3-surface-3)}')}
.mhd button[aria-pressed=true]{background:var(--x3-surface-3);color:var(--x3-fg)}
.menu:state(sheet) .cl{display:none}
.body{flex:1;min-block-size:0;overflow:auto;overscroll-behavior:contain;padding:var(--x3-space-3) var(--x3-space-4) var(--x3-space-5)}
.body,.groups{display:flex;flex-direction:column;gap:var(--x3-space-6)}
.menu[data-q] .body,.pk[hidden]{display:none}
.why{flex:none;padding:0 var(--x3-space-4) var(--x3-space-2);font-size:var(--x3-text-xs);color:var(--x3-fg-muted)}
.why:empty{display:none}
.gh{display:flex;align-items:center;gap:var(--x3-space-2);margin:0 0 var(--x3-space-2);padding:0;font-size:var(--x3-text-xs);font-weight:var(--x3-weight-strong);color:var(--x3-fg-muted);text-transform:uppercase;letter-spacing:.04em;--x3-icon-size:1rem}
.gg{display:grid;grid-template-columns:repeat(auto-fill,minmax(4.25rem,1fr));gap:var(--x3-space-2)}
.menu:state(sheet) .gg{grid-template-columns:repeat(auto-fill,minmax(3.75rem,1fr))}
.menu[data-labels] .gg{grid-template-columns:repeat(auto-fill,minmax(5.25rem,1fr))}
.tile{position:relative;display:grid;justify-items:center;align-content:center;gap:var(--x3-space-1);min-block-size:max(3.5rem,var(--x3-hit,0px));min-inline-size:0;padding:var(--x3-space-2) var(--x3-space-1);border:0;border-radius:var(--x3-radius-3);background:var(--x3-surface-2);color:var(--x3-fg);font-size:var(--x3-text-xs);cursor:pointer;--x3-icon-size:1.5rem;transition:background-color var(--x3-duration-2) var(--x3-ease-standard)}
.l,.v{max-inline-size:100%;line-height:1.25;text-align:center;unicode-bidi:plaintext}
.l{display:none;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;color:inherit}
.menu[data-labels] .l,.tile[data-bare] .l{display:-webkit-box}
.v{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-variant-numeric:tabular-nums;color:var(--x3-fg-muted)}
.tile[aria-pressed=true]{background:var(--x3-accent);color:var(--x3-accent-ink)}
.tile[aria-pressed=true] .v{color:inherit}
.tile[aria-disabled=true]{opacity:.45}
.tile.x3-pressing{background:var(--x3-surface-3)}
.qr[hidden]{display:none}
.pk{display:flex;flex-direction:column;min-block-size:0;flex:1;border-block-start:1px solid var(--x3-line)}
.menu:not([data-q]) .pk{flex:none}
@media (prefers-reduced-motion:reduce){.tile{transition:none}}
@media (forced-colors:active){.tile{border:1px solid ButtonText}.tile[aria-pressed=true]{background:Highlight;color:HighlightText;border-color:Highlight}.tile[aria-pressed=true] .v{color:inherit}.mhd button[aria-pressed=true]{outline:1px solid Highlight}}
`;
// the embedded search is part of this one surface, not a card inside it; the results give way to the grid while the field is empty
// (forced colours: a shortcut chip keeps a light ground in the highlighted row, so it gets its own text colour)
const FLAT = ':host([data-e]) .list{display:none}.inline .shell{background:none;border-radius:0;box-shadow:none}@media (forced-colors:active){.row[aria-selected=true] kbd{color:CanvasText;background:Canvas}}';

const menus = new WeakMap(); // frame -> controller

export function open(nook, view, {ui, from, anchor, placement, find}) {
  const m = menus.get(nook) ?? menus.set(nook, build(nook, ui)).get(nook);
  m.show(from, anchor, placement);
  if (find) m.find();
  return m;
}

function build(nook, ui) {
  const doc = ui.doc, root = nook.root, T = s => nook.t(s), cmds = nook.commands, win = ui.win;
  const css = sheet(ui, MENU_CSS);
  if (!root.adoptedStyleSheets.includes(css)) root.adoptedStyleSheets = [...root.adoptedStyleSheets, css];
  const pop = doc.createElement('x3ui-popover');
  pop.className = 'menu';
  pop.setAttribute('surface', '');
  pop.innerHTML = '<div class="mhd"><span></span><button type="button" class="find" aria-pressed="false"><x3ui-icon key="search"></x3ui-icon></button><button type="button" class="opt"><x3ui-icon key="settings"></x3ui-icon></button><button type="button" class="cl"><x3ui-icon key="close"></x3ui-icon></button></div><div class="why" role="status"></div><div class="pk" hidden></div><div class="body"><div class="gs qs" hidden><h3 class="gh"></h3><div class="gg qr" role="group"></div></div><div class="groups"></div></div>';
  root.append(pop);
  const $ = s => pop.querySelector(s), qr = $('.qr'), qs = $('.qs'), find = $('.find'), why = $('.why'), groupsEl = $('.groups'), pk = $('.pk'), body = $('.body');
  let after = null, offs = [], anchor = null, back = null, pick = null, finding = false, watcher = null, at = null; // at: the tile that is the grid's one Tab stop

  /* ---- search: the app's own, embedded; else a filter over the commands ---- */
  const source = {
    id: 'nook',
    run(text) {
      const words = fold(text).split(/\s+/).filter(Boolean), rows = [];
      groups(true).forEach((g, i) => {
        for (const s of g.items) {
          if (words.every(w => fold([s.label, s.group, s.description, ...s.aliases].join(' ')).includes(w)))
            rows.push({...commandRow(cmds, s), section: {id: `g:${g.label}`, label: g.label, order: -i}});
        }
      });
      return rows;
    },
  };
  const close = () => pop.hide();
  // nook's own on/off switch is only offered where the app lets people turn the nook off; without that, a tile for it would be a dead control
  // the grid leaves out Nook options (the header has its button); search still finds it
  const groups = all => menuGroups(nook.items(), {only: nook.scopeNames()}).map(g => ({...g, items: all ? g.items : g.items.filter(s => s.name !== 'nook.options')})).filter(g => g.items.length);
  const surface = () => pop.shadowRoot?.querySelector('[part=surface]');
  // the results replace the grid: a sheet keeps the height it had, so its top edge (and the grip under the thumb) stays put while typing
  const empty = () => {
    pick?.host.toggleAttribute('data-e', !pick.input.value && !pick.step);
    const q = !!pick && finding && (!!pick.input.value || !!pick.step), sf = surface();
    if (sf) { if (q && !pop.hasAttribute('data-q') && pop.presentation === 'sheet') sf.style.minBlockSize = `${sf.offsetHeight}px`; else if (!q) sf.style.removeProperty('min-block-size'); }
    pop.toggleAttribute('data-q', q);
  };
  function makePick() {
    const search = nook.drivers.search, shared = {
      presentation: 'inline', container: pk, label: () => T('Search'), placeholder: () => T('Search'),
      // a plain command runs once the menu is closed (focus and flags back where they were); a step's answer returns to the grid
      onDone: (row, meta) => (meta.step ? leave() : close()),
      onEscape: () => leave(),
      onPaint: empty, // a query or a step ended without an input event (Escape, Back): the grid returns
    };
    const p = search
      ? search.pick({...shared, commands: true, defer: n => { after = n; }})
      : picker(ui).create({
        ...shared, sources: [source],
        live: row => { if (p.step) return null; const s = cmds.get(row.id); return s ? commandRow(cmds, s) : {disabled: true, why: ''}; }, // a step's rows are not commands
        onAccept: async row => (await runCommand(ui, cmds, row.id, {source: 'nook', defer: n => { after = n; }})),
      });
    if (!search) offs.push(p.track(cmds));
    const pr = p.host.shadowRoot;
    pr.adoptedStyleSheets = [...pr.adoptedStyleSheets, sheet(ui, FLAT)];
    p.input.addEventListener('input', empty);
    return p;
  }
  /** Search mode: the field above the grid; the grid gives way while it holds a query (or a step). */
  function enter(text = '') {
    if (finding && !text) { focusTo(pick.input); return; }
    pick ??= makePick();
    finding = true;
    pk.hidden = false;
    find.setAttribute('aria-pressed', 'true');
    pick.open(text);
    empty();
    // one Back (Android) or Escape step: search -> grid -> closed
    if (!watcher && win.CloseWatcher) { try { watcher = new win.CloseWatcher(); watcher.onclose = () => { watcher = null; leave(); }; } catch { /* needs a user gesture in some engines */ } }
  }
  function leave() {
    if (!finding) return;
    finding = false;
    watcher?.destroy();
    watcher = null;
    pk.hidden = true;
    find.setAttribute('aria-pressed', 'false');
    pick.input.value = '';
    pop.removeAttribute('data-q');
    surface()?.style.removeProperty('min-block-size');
    calm = true;
    focusTo(at?.isConnected ? at : tiles()[0] ?? find);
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
    b.append(doc.createElement('x3ui-icon'), doc.createElement('span'), doc.createElement('span'));
    b.children[1].className = 'l';
    b.children[2].className = 'v';
    return b;
  }
  const touch = () => ui.env().touch;
  function fill(b, s) {
    const v = valueText(s, (f, x) => nook.preferences.fields.format(f, x));
    const name = v ? `${s.label}: ${v}` : s.label, ic = b.firstChild;
    b.children[1].textContent = s.label;
    b.children[2].textContent = v ?? '';
    b.children[2].hidden = v == null;
    b.toggleAttribute('data-bare', !s.icon);
    if (s.icon) { if (ic.getAttribute('key') !== s.icon) ic.setAttribute('key', s.icon); ic.hidden = false; } else ic.hidden = true;
    b.setAttribute('aria-label', name);
    // desktop: the tooltip names it (and its shortcut) while labels are off; a touch long-press opens the tile's menu instead
    if (s.icon && !touch() && !nook.prefs.labels) b.dataset.tip = name; else delete b.dataset.tip;
    const ks = s.keys.map(k => { try { return aria(k); } catch { return ''; } }).filter(Boolean).join(' ');
    ks ? b.setAttribute('aria-keyshortcuts', ks) : b.removeAttribute('aria-keyshortcuts');
    // unavailable: exposed as such (aria-disabled="true"), with its reason as the description
    if (s.enabled) b.removeAttribute('aria-disabled'); else b.setAttribute('aria-disabled', 'true');
    const d = s.enabled ? s.description : s.unavailable;
    d ? b.setAttribute('aria-description', d) : b.removeAttribute('aria-description');
    if (s.type === 'toggle') b.setAttribute('aria-pressed', String(!!s.value)); else b.removeAttribute('aria-pressed');
  }
  function paint() {
    const q = nook.quick(), gs = groups();
    const next = JSON.stringify([q.map(key), gs.map(g => [g.label, g.icon, g.items.map(key)])]);
    if (next !== sig) {
      const on = root.activeElement, held = on?.classList?.contains('tile') && pop.contains(on) ? [on.dataset.name, qr.contains(on)] : null; // a rebuild keeps keyboard focus on the same tile
      sig = next;
      qr.replaceChildren(...q.map(s => tile(s)));
      groupsEl.replaceChildren(...gs.map((g, gi) => {
        const sec = doc.createElement('section'), h = doc.createElement('h3'), grid = doc.createElement('div'), id = `x3nkg-${gi}`;
        sec.className = 'gs';
        h.className = 'gh';
        h.id = id;
        if (g.icon) { const i = doc.createElement('x3ui-icon'); i.setAttribute('key', g.icon); h.append(i); }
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
    pop.toggleAttribute('data-labels', !!nook.prefs.labels);
    rove(at?.isConnected ? at : tiles()[0]);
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
    const to = {ArrowLeft: all[i - 1], ArrowRight: all[i + 1], ArrowUp: row(-1), ArrowDown: row(1), Home: whole ? all[0] : line[0], End: whole ? all.at(-1) : line.at(-1)}[e.key];
    if (e.key in {ArrowLeft: 1, ArrowRight: 1, ArrowUp: 1, ArrowDown: 1, Home: 1, End: 1} && !e.altKey && !e.metaKey && (!e.ctrlKey || e.key === 'Home' || e.key === 'End')) {
      e.preventDefault();
      to?.focus();
      return;
    }
    // typing jumps to the search
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && e.key !== ' ' && !e.isComposing) { e.preventDefault(); enter(e.key); }
  });

  const label = () => {
    $('.mhd span').textContent = T('Menu');
    $('.opt').setAttribute('aria-label', T('Nook options'));
    $('.cl').setAttribute('aria-label', ui.i18n.text(pop, tr => tr('Close'), 'x3ui'));
    find.setAttribute('aria-label', T('Search'));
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
    if (r.expand && s.pref) { const P = nook.preferences, st = P.fields.control(s.pref, {presentation: 'step', surface: 'nook', cell: P.cell(s.name), set: v => P.set(s.name, v)}); if (st) ask(st); }
    else if (r.expand) { const a = await runCommand(ui, cmds, s.name, {source: 'nook'}); if (a?.ask) ask(a.ask); }
    else if (!r.ok && r.why) why.textContent = `${s.label}: ${r.why}`;
  }
  body.addEventListener('click', e => { const b = e.target.closest?.('.tile'); if (b) run(b); });

  // a long-press (touch), right-click or the menu key on a tile: what it is, and what can be done with it (it never runs the tile)
  const off = ui.contextMenu(body, ctx => {
    const s = nook.item(ctx.item.dataset.name), km = nook.drivers.keymap;
    if (!s) return null;
    const mine = nook.quick().some(x => x.name === s.name);
    const el = doc.createElement('x3ui-menu');
    pop.append(el); // inside the nook's popover: opening it does not light-dismiss the menu
    fillMenu(el, [
      {group: s.label},
      s.description && {group: s.description},
      s.icon && nook.pinnable && {label: T(mine ? 'Remove from quick items' : 'Add to quick items'), icon: mine ? 'close' : 'star', run: () => nook.pinQuick(s.name, !mine)},
      km?.edit && !s.pref && {label: T('Change shortcut'), icon: 'keyboard', run: () => { close(); setTimeout(() => km.edit(s.name), 0); }},
    ].filter(Boolean));
    el.addEventListener('toggle', ev => { if (ev.newState === 'closed') el.remove(); });
    return el;
  }, {for: '.tile', placement: 'bottom-start', label: ctx => ctx.item.getAttribute('aria-label')});

  // Tab cycles the header's buttons and the grid (one Tab stop); it never walks out into the page behind the menu
  pop.addEventListener('keydown', e => {
    if (e.key !== 'Tab' || e.defaultPrevented || finding || e.altKey || e.ctrlKey || e.metaKey) return;
    const head = [find, $('.opt'), $('.cl')].filter(b => b.checkVisibility?.() !== false), stops = [...head, ...(at?.isConnected ? [at] : [])];
    const i = stops.indexOf(root.activeElement);
    if (i < 0) return;
    const to = stops[(i + (e.shiftKey ? -1 : 1) + stops.length) % stops.length];
    e.preventDefault();
    to.focus();
  });
  // focus that goes elsewhere on its own (a click or a script, not Tab) closes it, like any popover
  pop.addEventListener('focusout', e => {
    const to = e.relatedTarget;
    if (pop.open && to && !within(to) && !to.closest?.('[data-x3-keep-open]')) close();
  });
  pop.addEventListener('keydown', e => { if (e.key === 'Escape' && !e.defaultPrevented && !e.isComposing) { e.preventDefault(); e.stopPropagation(); close(); } }); // the pick's own Escape (clear, step back, leave search) never gets here
  $('.opt').addEventListener('click', () => nook.open('options'));
  $('.cl').addEventListener('click', close);
  find.addEventListener('click', () => (finding ? leave() : enter()));

  // closing returns focus to where it was (the field inside is in another shadow tree, which the popover's own restore does not see through)
  const within = n => { for (; n; n = n.parentNode ?? n.host) if (n === pop) return true; return false; };
  pop.addEventListener('x3ui-close', e => {
    if (e.target !== pop) return; // a tile's own menu closing is not this one
    offs.splice(0).forEach(f => f());
    watcher?.destroy();
    watcher = finding = null;
    pk.hidden = true;
    find.setAttribute('aria-pressed', 'false');
    pop.removeAttribute('data-q');
    surface()?.style.removeProperty('min-block-size');
    anchor?.setAttribute('aria-expanded', 'false');
    restoreFocus(doc, back ?? (anchor === nook.handle ? null : anchor), within); // never the handle
    const name = after;
    after = null;
    if (name) setTimeout(() => cmds.invoke(name, undefined, {source: 'nook'}), 0); // once focus is back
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
      anchor = from;
      label();
      const r = from.getBoundingClientRect(), right = r.left + r.width / 2 > win.innerWidth / 2; // the handle's physical side
      // inward from the handle's edge; at an app's own control, toward the larger side of the screen
      pop.setAttribute('placement', place ?? (external ? (r.top + r.height / 2 > win.innerHeight / 2 ? 'top' : 'bottom') : nook.placement));
      why.textContent = '';
      sig = '';
      finding = false;
      pop.toggleAttribute('data-touch', ui.env().touch);
      paint();
      const on = (type, fn) => offs.push(nook.listen(type, fn));
      on('change', paint);
      on('registry', paint);
      const lab = () => paint();
      nook.addEventListener('x3ui-nook-change', lab);
      offs.push(() => nook.removeEventListener('x3ui-nook-change', lab));
      // Mod+K reaches the menu's own search while it is open
      offs.push(cmds.register({name: 'nook.find', label: T('Search'), icon: 'search', group: undefined, keys: ['Mod+K'], allowInEditable: true, overLayers: true, listed: false, priority: 100, run: () => enter()}));
      const thaw = cmds.flags?.freeze();
      if (thaw) offs.push(thaw);
      pop.show(from);
      back = pop.invoker; // the focus to come back to: the nook itself when it was clicked, else whatever had it
      from.setAttribute('aria-expanded', 'true');
      if (pick) { pick.input.value = ''; pick.host.setAttribute('data-e', ''); }
      // a keyboard: focus the grid; touch: no keyboard popping up
      if (!ui.env().touch) { calm = true; focusTo(at); }
      else if (pop.presentation !== 'sheet') { pop.tabIndex = -1; focusTo(pop, {preventScroll: true, quiet: true}); }
    },
    close,
    dispose() { offs.splice(0).forEach(f => f()); close(); off(); pick?.dispose(); pop.remove(); menus.delete(nook); }, // listeners first: nothing paints into a window that is going away
  };
}
