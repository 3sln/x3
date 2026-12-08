// Nook's full menu (lazy: loaded on first open). An <x3ui-popover surface> above the handle (a bottom
// sheet on compact screens) holding a header, the quick row (the strip as buttons, same order and
// count) and a pick inline over every listed command, grouped. Unavailable commands stay listed,
// dimmed, with their reason: the menu is the annotated "everything", unlike the palette.
import {sheet} from '../../internal/driver.js';
import {restoreFocus} from '../../core/popover.js';
import {fold, install as picker} from '../pick/index.js';
import {commandRow, runCommand} from '../pick/commands.js';
import {menuGroups} from './model.js';

export const MENU_CSS = `
.menu:not(:state(sheet)){inline-size:min(26rem,calc(100vw - 16px));--x3ui-popover-max-inline-size:26rem}
.menu::part(surface){padding:0;display:flex;flex-direction:column;max-block-size:min(34rem,80dvh);overflow:hidden}
.menu:state(sheet)::part(surface){max-block-size:none;padding-block-end:var(--x3-inset-bottom)}
.menu::part(head){display:none}
.mhd,.qr{flex:none}
.mhd{display:flex;align-items:center;gap:var(--x3-space-2);padding:var(--x3-space-1) var(--x3-space-1) var(--x3-space-1) var(--x3-space-4);font-size:var(--x3-text-sm);color:var(--x3-fg-muted)}
.mhd span{flex:1}
.mhd button{display:grid;place-items:center;inline-size:2.75rem;block-size:2.75rem;padding:0;border:0;border-radius:var(--x3-radius-3);background:none;color:var(--x3-fg-muted);cursor:pointer}
.qr{display:flex;flex-wrap:wrap;justify-content:center;gap:var(--x3-space-1);padding:0 var(--x3-space-2) var(--x3-space-2)}
.qr button{flex:1 1 2.75rem;min-inline-size:2.75rem;max-inline-size:4.5rem;display:grid;justify-items:center;align-content:start;gap:.2rem;padding:var(--x3-space-2) 2px;border:0;border-radius:var(--x3-radius-3);background:none;color:var(--x3-fg);font-size:var(--x3-text-xs);cursor:pointer;--x3-icon-size:1.35rem}
.qr span{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;line-height:1.25;text-align:center;color:var(--x3-fg-muted)}
.menu:not(:state(sheet),[data-touch]) .cl{display:none}
.why{flex:none;padding:0 var(--x3-space-4) var(--x3-space-2);font-size:var(--x3-text-xs);color:var(--x3-fg-muted)}
.why:empty{display:none}
.mhd button:hover,.qr button:hover{background:var(--x3-state-hover)}
.qr button[aria-disabled=true]{opacity:.4}
.qr button[aria-pressed=true]{background:var(--x3-surface-3)}
.qr[hidden]{display:none}
.qr[data-rev]{flex-direction:row-reverse}
.pk{display:flex;flex-direction:column;min-block-size:0;flex:1;border-block-start:1px solid var(--x3-line)}
`;
// the embedded pick is part of this one surface, not a card inside it
// (forced colours: a shortcut chip keeps a light ground in the highlighted row, so it gets its own text colour)
const FLAT = '.inline .shell{background:none;border-radius:0;box-shadow:none}@media (forced-colors:active){.row[aria-selected=true] kbd{color:CanvasText;background:Canvas}}';

const menus = new WeakMap(); // frame -> controller

export function open(nook, view, {ui, from, anchor, placement}) {
  const m = menus.get(nook) ?? menus.set(nook, build(nook, ui)).get(nook);
  m.show(from, anchor, placement);
  return m;
}

function build(nook, ui) {
  const doc = ui.doc, root = nook.root, T = s => nook.t(s), cmds = nook.commands;
  const css = sheet(ui, MENU_CSS);
  if (!root.adoptedStyleSheets.includes(css)) root.adoptedStyleSheets = [...root.adoptedStyleSheets, css];
  const pop = doc.createElement('x3ui-popover');
  pop.className = 'menu';
  pop.setAttribute('surface', '');
  pop.innerHTML = '<div class="mhd"><x3ui-icon key="nook"></x3ui-icon><span></span><button type="button" class="find" hidden><x3ui-icon key="search"></x3ui-icon></button><button type="button" class="opt"><x3ui-icon key="settings"></x3ui-icon></button><button type="button" class="cl"><x3ui-icon key="close"></x3ui-icon></button></div><div class="qr" role="toolbar"></div><div class="why" role="status"></div><div class="pk"></div>';
  root.append(pop);
  const $ = s => pop.querySelector(s), qr = $('.qr'), find = $('.find'), why = $('.why');
  let after = null, offs = [], anchor = null, back = null;

  const source = {
    id: 'nook',
    run(text) {
      const words = fold(text).split(/\s+/).filter(Boolean), rows = [];
      menuGroups(cmds.list(), {only: nook.scopeNames()}).forEach((g, i) => {
        for (const s of g.items) {
          if (words.every(w => fold([s.label, s.group, s.description, ...s.aliases].join(' ')).includes(w)))
            rows.push({...commandRow(cmds, s), section: {id: `g:${g.label}`, label: g.label, order: -i}});
        }
      });
      return rows;
    },
  };
  const close = () => pop.hide();
  const pick = picker(ui).create({
    sources: [source], presentation: 'inline', container: $('.pk'),
    label: () => T('Nook'), placeholder: () => T('Find an action'),
    live: row => { if (pick.step) return null; const s = cmds.get(row.id); return s ? commandRow(cmds, s) : {disabled: true, why: ''}; }, // a step's rows are not commands
    onAccept: async row => {
      const r = await runCommand(ui, cmds, row.id, {source: 'nook', defer: n => { after = n; }});
      if (r === 'close') close();
      return r === 'close' ? 'stay' : r;
    },
    onEscape: close,
  });
  const pr = pick.host.shadowRoot;
  pr.adoptedStyleSheets = [...pr.adoptedStyleSheets, sheet(ui, FLAT)];

  /* the quick row: diff-painted, so keyboard focus survives state ticks (review bug 7) */
  async function quick(i) {
    const s = nook.quick()[i], r = await nook.runQuick(i, {source: 'menu', say: false});
    why.textContent = s && !s.enabled ? `${s.label}: ${s.unavailable}` : ''; // the reason sits in the menu, not over it
    if (r.expand) {
      const a = await runCommand(ui, cmds, s.name, {source: 'nook'});
      if (a?.ask) { pick.input.focus(); pick.ask(a.ask); }
    } else if (r.ok && s.kind === 'do') close();
  }
  let at = 0;
  const rove = b => { [...qr.children].forEach((x, i) => { x.tabIndex = x === b ? 0 : -1; if (x === b) at = i; }); };
  qr.addEventListener('focusin', e => e.target.parentNode === qr && rove(e.target));
  function paint() {
    const q = nook.quick(), bs = [...qr.children];
    if (bs.length !== q.length || bs.some((b, i) => b.dataset.name !== q[i].name)) {
      qr.replaceChildren(...q.map((s, i) => {
        const b = doc.createElement('button');
        b.type = 'button';
        b.dataset.name = s.name;
        b.append(doc.createElement('x3ui-icon'), doc.createElement('span'));
        b.addEventListener('click', () => quick(i));
        return b;
      }));
    }
    q.forEach((s, i) => {
      const b = qr.children[i];
      b.lastChild.textContent = s.label;
      b.title = s.enabled ? '' : `${s.label}: ${s.unavailable}`;
      // unavailable: exposed as such (aria-disabled="true", not an empty attribute), with its reason as the description
      if (s.enabled) { b.removeAttribute('aria-disabled'); b.removeAttribute('aria-description'); } else { b.setAttribute('aria-disabled', 'true'); b.setAttribute('aria-description', s.unavailable); }
      if (s.kind === 'toggle') b.setAttribute('aria-pressed', String(!!s.checked)); else b.removeAttribute('aria-pressed');
      if (b.firstChild.getAttribute('key') !== s.icon) b.firstChild.setAttribute('key', s.icon);
    });
    qr.hidden = !q.length;
    rove(qr.children[Math.min(at, q.length - 1)]); // one Tab stop for the row
  }
  const label = () => {
    $('.mhd span').textContent = T('Everything here');
    $('.opt').setAttribute('aria-label', T('Nook options'));
    $('.cl').setAttribute('aria-label', ui.i18n.text(pop, tr => tr('Close'), 'x3ui'));
    find.setAttribute('aria-label', T('Search'));
    qr.setAttribute('aria-label', T('Quick items'));
    pop.setAttribute('label', T('Nook'));
  };
  // arrows move along the row as it is drawn (1 nearest the thumb on touch, 1 leftmost with a keyboard)
  qr.dir = 'ltr';
  qr.addEventListener('keydown', e => {
    const at = b => b.getBoundingClientRect(), bs = [...qr.children].sort((a, b) => at(a).top - at(b).top || at(a).left - at(b).left), i = bs.indexOf(e.target);
    const to = {ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: bs.length - 1}[e.key];
    if (i < 0 || to == null || !bs[to]) return;
    e.preventDefault();
    bs[to].focus();
  });
  $('.opt').addEventListener('click', () => nook.open('options'));
  $('.cl').addEventListener('click', close);
  find.addEventListener('click', () => { const text = pick.input.value; close(); nook.drivers.search?.open(text); });

  // closing returns focus to where it was (the field inside is in another shadow tree, which the popover's own restore does not see through)
  const within = n => { for (; n; n = n.parentNode ?? n.host) if (n === pop) return true; return false; };
  pop.addEventListener('x3ui-close', () => {
    offs.splice(0).forEach(f => f());
    anchor?.setAttribute('aria-expanded', 'false');
    restoreFocus(doc, back ?? anchor, within);
    const name = after;
    after = null;
    if (name) setTimeout(() => cmds.invoke(name, undefined, {source: 'nook'}), 0); // once focus is back
  });

  return {
    get isOpen() { return pop.open; },
    el: pop, pick,
    show(from, external, place) {
      if (pop.open) return;
      anchor = from;
      label();
      find.hidden = !nook.drivers.search;
      const r = from.getBoundingClientRect(), right = r.left + r.width / 2 > ui.win.innerWidth / 2; // the handle's physical side
      // inward from the handle's edge; at an app's own control, toward the larger side of the screen
      pop.setAttribute('placement', place ?? (external ? (r.top + r.height / 2 > ui.win.innerHeight / 2 ? 'top' : 'bottom') : nook.placement));
      qr.toggleAttribute('data-rev', right && ui.env().touch); // mirrors the strip: slot 1 nearest the thumb
      why.textContent = '';
      pop.toggleAttribute('data-touch', ui.env().touch); // a touch popover has a Close, as the sheet does
      paint();
      const on = (type, fn) => { cmds.addEventListener(type, fn); offs.push(() => cmds.removeEventListener(type, fn)); };
      on('change', paint);
      on('registry', paint);
      offs.push(pick.track(cmds));
      const thaw = cmds.flags?.freeze();
      if (thaw) offs.push(thaw);
      pop.show(from);
      back = pop.invoker; // the focus to come back to: the nook itself when it was clicked, else whatever had it
      from.setAttribute('aria-expanded', 'true');
      pick.input.value = '';
      // touch: list first, no keyboard popping up; with a keyboard, focus the field
      if (ui.env().touch) { pick.query(); if (pop.presentation !== 'sheet') { pop.tabIndex = -1; pop.focus({preventScroll: true}); } } else pick.open('');
    },
    close,
    dispose() { close(); pick.dispose(); pop.remove(); menus.delete(nook); },
  };
}
