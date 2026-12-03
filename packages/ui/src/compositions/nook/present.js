// Nook's tap presentations for a quick item that asks (lazy: the touch and keyboard layers load it when one is
// picked). The fields driver's resolver decides, per (surface 'nook', input, type, option count):
//
//   strip  one field whose options fit: they replace the quick strip, as tap targets, with Back
//   panel  several fields (or one with no strip control): a small form above the nook, Run at the thumb's side
//   step   many options, text, numbers: the menu opens and asks in its field (a pick sheet on a phone)
//
// Each is a plain popover (Escape and a tap outside close it), focus goes into it, and a changed range says so
// with Undo when nook has a toast driver.
import {sheet} from '../../internal/driver.js';
import {cell} from '../../internal/cells.js';
import {paramsOf, read} from '../fields/schema.js';
import {provideFast} from '../fields/fast.js';

export const PRESENT_CSS = `
.nf{position:fixed;inset:auto;margin:0;padding:0;border:0;background:none;overflow:visible;color:var(--x3-fg);max-inline-size:calc(100vw - 16px)}
.nf>.x3f-strip{max-inline-size:calc(100vw - 16px);overflow-x:auto}
.nfp{box-sizing:border-box;inline-size:min(22rem,calc(100vw - 16px));padding:var(--x3-space-3);border-radius:var(--x3-radius-float);background:var(--x3-surface-float);
  box-shadow:var(--x3-elevation-float),0 0 0 1px var(--x3-line);display:grid;gap:var(--x3-space-3);font:var(--x3-text-md)/1.3 var(--x3-font-ui)}
.nfp h2{margin:0;font-size:var(--x3-text-md);font-weight:600}
.nfp div{display:flex;align-items:center;justify-content:space-between;gap:var(--x3-space-3)}
.nfp div>:last-child{flex:0 1 auto;min-inline-size:0;max-inline-size:60%}
.nfp footer{display:flex;justify-content:flex-end;gap:var(--x3-space-2)}
.nfp[data-left] footer{flex-direction:row-reverse}
.nfp footer button{min-block-size:2.75rem;padding:0 var(--x3-space-4)}
`;

const last = new WeakMap(); // nook -> Map(command name -> values it last ran with)

/**
 * Open the tap presentation for quick item `s` (its command state). `input`: 'touch-tap' | 'keyboard' | 'pointer';
 * `at`: {x, y}, the bottom centre of where it goes (above the nook). Resolves to the presentation used.
 */
export async function present(nook, s, {ui, input = 'touch-tap', at}) {
  const fl = nook.settings.fields, root = nook.root, cmds = nook.commands;
  const css = [sheet(ui, provideFast(fl, ui)), sheet(ui, PRESENT_CSS), fl.css.fields];
  root.adoptedStyleSheets = [...root.adoptedStyleSheets.filter(x => !css.includes(x)), ...css];
  const fs = paramsOf(s), n = fs.length;
  const p = n ? fl.presentation(fs[0], {surface: 'nook', input, fields: n}) : null;
  if (p !== 'strip' && p !== 'panel' && p !== 'inline') {
    const m = await nook.open('menu');
    const {runCommand} = await import('../pick/commands.js');
    const a = m?.pick && await runCommand(ui, cmds, s.name, {source: 'nook'});
    if (a?.ask) { m.pick.input.focus(); m.pick.ask(a.ask); }
    return 'step';
  }
  const doc = ui.doc, ix = nook.interaction(), ac = new ui.win.AbortController(), signal = ac.signal, T = w => nook.t(w);
  const h = (tag, cls, ...kids) => { const e = doc.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };
  const mine = last.get(nook) ?? last.set(nook, new Map()).get(nook);
  // what each field starts at: the command's own value, else what it last ran with, else the field's default
  const start = f => (s.params ? mine.get(s.name)?.[f.id] ?? read(f.default) : s.value);
  const pack = vals => (s.params ? vals : vals[fs[0].id]);
  const pop = h(p === 'strip' ? 'div' : 'form', p === 'strip' ? 'nf' : 'nf nfp');
  pop.setAttribute('popover', 'auto');
  const close = () => pop.matches(':popover-open') && pop.hidePopover();
  const run = vals => { if (s.params) mine.set(s.name, vals); return cmds.invoke(s.name, pack(vals), {source: 'nook'}); };
  let changed = null;

  if (p === 'strip') {
    const f = fs[0], v0 = start(f);
    const back = h('button', '', h('x3ui-icon'));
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
    ctl.prepend(back);
    pop.append(ctl);
  } else {
    const cells = fs.map(f => cell(start(f)));
    pop.setAttribute('role', 'dialog');
    pop.setAttribute('aria-label', String(s.label));
    pop.toggleAttribute('data-left', nook.prefs.hand === 'left'); // Run sits on the thumb's side
    pop.append(h('h2', '', String(s.label)));
    fs.forEach((f, i) => {
      const c = fl.control(f, {presentation: 'panel', surface: 'nook', input, cell: cells[i], signal, set: v => cells[i].setValue(v)});
      if (c) pop.append(h('div', '', h('span', '', String(read(f.label) ?? f.id)), c));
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
    ac.abort(); ix.end(); pop.remove();
    changed?.();
  });
  ix.signal.addEventListener('abort', close); // the nook turned off or a dialog opened
  root.append(pop);
  pop.showPopover();
  const r = pop.getBoundingClientRect(), w = ui.win.innerWidth;
  pop.style.left = `${Math.max(8, Math.min(w - r.width - 8, at.x - r.width / 2))}px`;
  pop.style.top = `${Math.max(8, at.y - r.height)}px`;
  const first = p === 'strip' ? pop.querySelector('[aria-pressed=true]') ?? pop.querySelector('input') : pop.querySelector('div :is(input,select,button,textarea)');
  (first ?? pop.querySelector('button'))?.focus();
  return p;
}
