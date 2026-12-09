// Nook's tap presentations for a quick item that asks (lazy: the touch and keyboard layers load it when one is
// picked). The fields driver's resolver decides, per (surface 'nook', input, type, option count):
//
//   strip  one field whose options fit: they replace the quick strip, as tap targets, with Back
//   panel  several fields (or one with no strip control): a small form above the nook, Run at the thumb's side
//   step   many options, text, numbers: the menu opens and asks in its field (a pick sheet on a phone)
//
// Each is a plain popover (ui's light dismiss: Escape and a tap outside close it), focus goes into it, and a changed range says so
// with Undo when nook has a toast driver.
import {sheet} from '../../internal/driver.js';
import {cell} from '../../internal/cells.js';
import {paramsOf, read} from '../adaptive-fields/schema.js';
import {provideFast} from '../adaptive-fields/fast.js';
import {focusTo} from '../../core/focus.js';

export const PRESENT_CSS = `
.nf{scroll-padding:var(--x3-inset-top) var(--x3-inset-right) var(--x3-inset-bottom) var(--x3-inset-left);position:fixed;inset:auto;margin:0;padding:0;border:0;background:none;box-shadow:none;border-radius:0;overflow:visible;color:var(--x3-fg);max-inline-size:calc(100vw - 16px - var(--x3-inset-left) - var(--x3-inset-right))}
.nf>.x3f-strip{max-inline-size:100%;flex-wrap:wrap;justify-content:flex-end;direction:ltr;--x3-strip-radius:1.5rem}
.nf>.x3f-strip[data-left]{justify-content:flex-start}
.nf>.x3f-strip>input{flex:1 1 6rem;min-inline-size:6rem;min-block-size:2.75rem}
@media (forced-colors:active){.nf>.x3f-strip{border:1px solid CanvasText;background:Canvas}.nf>.x3f-strip button[aria-pressed=true]{forced-color-adjust:none;background:Highlight;color:HighlightText}}
.nfp{box-sizing:border-box;inline-size:min(22rem,calc(100vw - 16px));padding:var(--x3-space-3);border-radius:var(--x3-radius-float);background:var(--x3-surface-float);
  box-shadow:var(--x3-elevation-float),0 0 0 1px var(--x3-line);display:grid;gap:var(--x3-space-3);font:var(--x3-text-md)/1.3 var(--x3-font-ui)}
.nfp h2{margin:0;font-size:var(--x3-text-md);font-weight:600}
.nfp label{display:flex;align-items:center;justify-content:space-between;gap:var(--x3-space-3);min-block-size:2.75rem}
.nfp label>:last-child{flex:0 1 auto;min-inline-size:0;max-inline-size:60%}
.nfp input[type=range]{min-block-size:2.75rem;inline-size:100%}
.nfp footer{display:flex;justify-content:flex-end;gap:var(--x3-space-2)}
.nfp[data-left] footer{flex-direction:row-reverse}
.nfp footer button{min-block-size:2.75rem;padding:0 var(--x3-space-4)}
`;

const last = new WeakMap(); // nook -> Map(command name -> values it last ran with)

/**
 * Open the tap presentation for quick item `s` (a command's state or a preference item). `input`: 'touch-tap' | 'keyboard' | 'pointer';
 * `at`: {x, y}, the edge of where it goes that touches the nook, and `dir` the way it grows from there: 'u' (above, the
 * default), 'd', 'l' or 'r'. Resolves to the presentation used.
 */
export async function present(nook, s, {ui, input = 'touch-tap', at, dir = 'u'}) {
  const fl = nook.preferences.fields, root = nook.root, cmds = nook.commands;
  const css = [sheet(ui, provideFast(fl, ui)), sheet(ui, PRESENT_CSS), fl.css.fields];
  root.adoptedStyleSheets = [...root.adoptedStyleSheets.filter(x => !css.includes(x)), ...css];
  const fs = paramsOf(s), n = fs.length;
  const p = n ? fl.presentation(fs[0], {surface: 'nook', input, fields: n}) : null;
  // the menu opens and asks in its field
  const step = async () => {
    const m = await nook.open('menu');
    if (!m?.ask) return 'step';
    if (s.pref) { const P = nook.preferences, st = fl.control(s.pref, {presentation: 'step', surface: 'nook', cell: P.cell(s.name), set: v => P.set(s.name, v)}); if (st) m.ask(st); return 'step'; }
    const {runCommand} = await import('../pick/commands.js');
    const a = await runCommand(ui, cmds, s.name, {source: 'nook'});
    if (a?.ask) m.ask(a.ask);
    return 'step';
  };
  if (p !== 'strip' && p !== 'panel' && p !== 'inline') return step();
  const doc = ui.doc, ix = nook.interaction(), ac = new ui.win.AbortController(), signal = ac.signal, T = w => nook.t(w);
  const h = (tag, cls, ...kids) => { const e = doc.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };
  const onLeft = () => { const hr = nook.handle?.getBoundingClientRect(); return hr ? hr.left + hr.width / 2 < ui.win.innerWidth / 2 : false; }; // the nook's side of the screen
  const mine = last.get(nook) ?? last.set(nook, new Map()).get(nook);
  // what each field starts at: a preference's value, else what the command last ran with, else the field's default
  const start = f => (s.pref ? s.value : mine.get(s.name)?.[f.id] ?? read(f.default));
  const pack = vals => (s.pref ? vals[fs[0].id] : vals);
  const pop = h(p === 'strip' ? 'div' : 'form', p === 'strip' ? 'nf' : 'nf nfp');
  pop.setAttribute('popover', 'manual'); // light dismissed by ui (layers), below
  const close = () => pop.matches(':popover-open') && pop.hidePopover();
  const run = vals => { if (!s.pref) mine.set(s.name, vals); return nook.apply(s, pack(vals), {source: 'nook'}); };
  let changed = null;

  if (p === 'strip') {
    const f = fs[0], v0 = start(f);
    const back = h('button', 'x3f-back', h('x3ui-icon'));
    back.type = 'button';
    back.firstChild.setAttribute('key', 'back');
    back.setAttribute('aria-label', T('Back'));
    back.addEventListener('click', close);
    // a list closes on a pick; a range stays to be nudged, and says what changed (with Undo) once closed
    const ctl = fl.control(f, {presentation: 'strip', surface: 'nook', input, cell: v0, signal, set: v => {
      run({[f.id]: v});
      if (f.type === 'range') changed = () => nook.say(`${read(f.label)}: ${fl.format(f, v)}`, {undo: () => run({[f.id]: v0})});
      else close();
    }});
    // Back sits on the thumb's side (the nook's side of the screen), at the end of the options nearest it
    const left = onLeft();
    ctl.toggleAttribute('data-left', left);
    left ? ctl.prepend(back) : ctl.append(back);
    pop.append(ctl);
  } else {
    const cells = fs.map(f => cell(start(f)));
    pop.setAttribute('role', 'dialog');
    pop.setAttribute('aria-label', String(s.label));
    pop.toggleAttribute('data-left', onLeft()); // Run sits on the thumb's side
    pop.append(h('h2', '', String(s.label)));
    fs.forEach((f, i) => {
      const c = fl.control(f, {presentation: 'panel', surface: 'nook', input, cell: cells[i], signal, set: v => cells[i].setValue(v)});
      if (c) pop.append(h('label', '', h('span', '', String(read(f.label) ?? f.id)), c));
    });
    const cancel = h('button', 'x3-secondary', T('Cancel')), go = h('button', 'x3-primary', T('Run'));
    cancel.type = 'button';
    cancel.addEventListener('click', close);
    pop.append(h('footer', '', cancel, go));
    // Enter runs from any field (a switch is a button: Space flips it)
    pop.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.target.closest('footer,textarea')) { e.preventDefault(); pop.requestSubmit(); } });
    pop.addEventListener('submit', e => {
      e.preventDefault();
      run(Object.fromEntries(fs.map((f, i) => [f.id, cells[i].getValue()])));
      close();
    });
  }
  pop.addEventListener('toggle', e => {
    if (e.newState !== 'closed') return;
    ac.abort(); ix.end(); ui.layers.remove(pop); pop.remove();
    changed?.();
  });
  ix.signal.addEventListener('abort', close); // the nook turned off or a dialog opened
  root.append(pop);
  pop.style.left = pop.style.top = '0px'; // measured with the whole width to wrap in
  ui.layers.light(pop); // closes other light surfaces; a press outside (or Escape) closes this one
  ui.layers.push(pop);
  ui.doc.addEventListener('keydown', e => { if (e.key === 'Escape' && !e.defaultPrevented && ui.layers.top === pop) { e.preventDefault(); e.stopPropagation(); close(); } }, {capture: true, signal});
  if (ui.win.CloseWatcher) new ui.win.CloseWatcher({signal}).onclose = close; // Back
  pop.showPopover();
  // options that need more than two rows at 44 px are a menu's job (the resolver's count, at this width)
  if (p === 'strip' && fs[0].type !== 'range' && pop.firstChild.getBoundingClientRect().height > 2 * 44 + 16) { ix.end(); pop.hidePopover(); return step(); }
  const r = pop.getBoundingClientRect(), cs = ui.win.getComputedStyle(pop), vv = ui.win.visualViewport, m = 8, inset = k => parseFloat(cs.getPropertyValue(`scroll-padding-${k}`)) || 0;
  const lo = (vv?.offsetLeft ?? 0) + Math.max(m, inset('left')), hi = (vv?.offsetLeft ?? 0) + (vv?.width ?? ui.win.innerWidth) - Math.max(m, inset('right'));
  const tlo = (vv?.offsetTop ?? 0) + Math.max(m, inset('top')), thi = (vv?.offsetTop ?? 0) + (vv?.height ?? ui.win.innerHeight) - Math.max(m, inset('bottom'));
  const x = dir === 'r' ? at.x : dir === 'l' ? at.x - r.width : at.x - r.width / 2, y = dir === 'd' ? at.y : dir === 'u' ? at.y - r.height : at.y - r.height / 2;
  pop.style.left = `${Math.max(lo, Math.min(hi - r.width, x))}px`;
  pop.style.top = `${Math.max(tlo, Math.min(thi - r.height, y))}px`;
  const first = p === 'strip' ? pop.querySelector('[aria-pressed=true]') ?? pop.querySelector('input') : pop.querySelector('label :is(input,select,x3ui-select,button,textarea)');
  focusTo(first ?? pop.querySelector('button'));
  return p;
}
