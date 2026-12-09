// Nook argument fast paths (P5.11) with real input: the drag presentation (relative travel, commit, cancel by
// returning to where it began or dragging off), the tap presentations (strip with a range; the menu's form for several
// params, its field for text), the keyboard path to the same form, app-overridden drag
// controls, and the lab's trace events. Chromium: real touch (CDP); Firefox: a real mouse. The hold-Alt hint
// flows are in nook-desktop.test.js; the palette's param steps in palette.test.js.
import {expect} from 'chai';
import {executeServerCommand, sendKeys} from '@web/test-runner-commands';
import {install} from '../../src/core/install.js';
import {install as installNook} from '../../src/compositions/nook/index.js';
import {install as installToast} from '../../src/compositions/toast/index.js';
import attach, {TH} from '../../src/compositions/nook/mobile.js';
import {FAST} from '../../src/compositions/adaptive-fields/schema.js';
import {toJSONSchema} from '../../src/compositions/adaptive-fields/json-schema.js';
import {install as installFields} from '../../src/compositions/adaptive-fields/index.js';
import {cell} from '../../src/internal/cells.js';

const TOUCH = !navigator.userAgent.includes('Firefox');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const frames = (n = 3) => new Promise(r => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); });
const input = async (type, x, y) => {
  await executeServerCommand(TOUCH ? 'touch' : 'mouse', {type, id: 1, x: Math.round(x), y: Math.round(y)});
  await frames(type === 'move' ? 2 : 1);
};
const tap = async el => { const r = el.getBoundingClientRect(); await input('down', r.left + r.width / 2, r.top + r.height / 2); await input('up', r.left + r.width / 2, r.top + r.height / 2); };
const until = async (fn, ms = 2000) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(15); return !!fn(); };

const ui = install(document);
const toaster = installToast(ui);
const fields = installFields(ui);
installNook(ui, {toast: toaster});
const made = [], offs = [], ran = [];
// Speed is a command whose one param is a choice (its default follows the app's cell); Volume is a preference with `quick`
const speed = cell(1), vol = {getValue: () => ui.prefs.cell('f.vol').getValue()};

function mount() {
  const f = document.createElement('x3ui-nook-frame');
  f.setAttribute('app', 'fp');
  f.setAttribute('default', 'on');
  f.innerHTML = '<main style="block-size:100vh"></main>';
  document.body.append(f);
  made.push(f);
  offs.push(ui.commands.register([
    {name: 'f.speed', label: 'Speed', icon: 'speed', quick: 99, run: v => { speed.setValue(v.speed); ran.push(['speed', v.speed]); },
      params: [{id: 'speed', label: 'Speed', type: 'choice', default: speed, options: [0.75, 1, 1.5, 2].map(v => ({value: v, label: `${v}×`}))}]},
    {name: 'f.sleep', label: 'Sleep timer', icon: 'timer', quick: 80, run: v => ran.push(['sleep', v]), params: [
      {id: 'minutes', label: 'Minutes', type: 'range', min: 5, max: 90, step: 5, default: 30},
      {id: 'fade', label: 'Fade out', type: 'toggle', default: true},
      {id: 'then', label: 'Then', type: 'choice', options: [{value: 'stop', label: 'Stop'}, {value: 'pause', label: 'Pause'}], default: 'stop'},
    ]},
    {name: 'f.note', label: 'Bookmark note', icon: 'edit', quick: 70, run: v => ran.push(['note', v]), params: [{id: 'text', label: 'Note', type: 'text'}]},
  ]), ui.prefs.define({id: 'f.vol', label: 'Volume', icon: 'volume', quick: 90, type: 'range', min: 0, max: 100, step: 5, default: 50}));
  return f;
}
async function ready(f) {
  await frames(2);
  const l = f.use(attach);
  offs.push(() => l.dispose());
  await frames(1);
  return f;
}
const centre = f => { const r = f.handle.firstChild.getBoundingClientRect(); return {x: r.left + r.width / 2, y: r.top + r.height / 2}; };
const slotX = (f, i) => { const s = f.root.querySelector('.ml .s')?.children[i]?.getBoundingClientRect(); return s.left + s.width / 2; };
/** Swipe onto slot i and let go there. */
async function release(f, i) {
  const c = centre(f);
  await input('down', c.x, c.y);
  for (const d of [12, 24, 36]) await input('move', c.x - d, c.y);
  await input('move', slotX(f, i), c.y);
  await input('up', slotX(f, i), c.y);
}
/** Swipe onto slot i, then turn up to `lift`: the drag presentation starts there. Resolves {x, y0}. */
async function arm(f, i, lift = TH.turn + 10) {
  const c = centre(f);
  await input('down', c.x, c.y);
  for (const d of [12, 24, 36]) await input('move', c.x - d, c.y);
  const x = slotX(f, i);
  await input('move', x, c.y);
  await input('move', x, c.y - lift);
  return {x, y0: c.y - lift};
}
const pop = f => f.root.querySelector('.nf:popover-open');
const menuPick = f => f.root.querySelector('x3ui-popover.menu .pk > div')?.shadowRoot; // the menu's search field and what it asks
const menuForm = f => menuPick(f)?.querySelector('.form form');

afterEach(async () => {
  if (TOUCH) await executeServerCommand('touch', {type: 'cancel', id: 1, x: 0, y: 0});
  else await executeServerCommand('mouse', {type: 'up', x: 1, y: 1}).catch(() => {});
  for (const f of made) f.root?.querySelectorAll(':popover-open').forEach(p => p.hidePopover());
  for (const p of document.querySelectorAll(':popover-open')) { try { p.hidePopover(); } catch { /* gone */ } }
  offs.splice(0).forEach(f => f());
  for (const el of made.splice(0)) el.remove();
  for (const k of Object.keys(localStorage)) if (k.startsWith('x3ui:v1:')) localStorage.removeItem(k);
  toaster.clear();
  ran.length = 0; speed.setValue(1);
  await sleep(30);
});
before(async () => { await input('down', 5, 5); await input('up', 5, 5); await sleep(300); });

describe('fast paths: the drag presentation (touch)', () => {
  it('picks by travel from where the drag began, not by what is under the finger: two different starts, the same pick', async () => {
    const f = await ready(mount());
    for (const lift of [TH.turn + 10, TH.turn + 60]) {
      speed.setValue(1);
      ran.length = 0;
      const {x, y0} = await arm(f, 0, lift);
      const y = y0 - (FAST.dead + 2); // one row up from the current option (1×, level with the finger)
      await input('move', x, y);
      await input('up', x, y);
      expect(await until(() => ran.length), `start ${lift} px up`).to.equal(true);
      expect(ran).to.deep.equal([['speed', 1.5]]);
    }
  });

  it('back to where it began cancels (the callout says so); so does dragging off sideways', async () => {
    const f = await ready(mount());
    let {x, y0} = await arm(f, 0);
    await input('move', x, y0 - (FAST.dead + FAST.travel * 2 + 6));
    await input('move', x, y0 + 2);
    const call = f.root.querySelector('.ml .x3f-call');
    expect(call.textContent).to.contain('Let go to cancel');
    await input('up', x, y0 + 2);
    await sleep(80);
    ({x, y0} = await arm(f, 0));
    await input('move', x, y0 - (FAST.dead + FAST.travel * 2 + 6));
    await input('move', x - FAST.off - 20, y0 - (FAST.dead + FAST.travel * 2 + 6));
    expect(f.root.querySelector('.ml .x3f-call').textContent).to.contain('Let go to cancel');
    await input('up', x - FAST.off - 20, y0 - (FAST.dead + FAST.travel * 2 + 6));
    await sleep(80);
    expect(ran).to.deep.equal([]);
    expect(speed.getValue()).to.equal(1);
  });

  it('several params have no drag control: letting go on it opens the menu at their form', async () => {
    const f = await ready(mount());
    const c = centre(f);
    await input('down', c.x, c.y);
    for (const d of [12, 24, 36]) await input('move', c.x - d, c.y);
    await input('move', slotX(f, 2), c.y);
    expect(f.root.querySelector('.ml .c').textContent).to.equal('Let go to run Sleep timer');
    await input('up', slotX(f, 2), c.y);
    expect(await until(() => !!menuForm(f))).to.equal(true);
    expect(pop(f), 'no panel at the nook').to.equal(null);
  });

  it('an app override of a type\'s drag control is used, with the finger\'s origin, side and moves', async () => {
    const f = await ready(mount());
    const seen = [];
    offs.push(fields.override('choice', 'drag', (field, {origin, side, set}) => {
      const el = document.createElement('div');
      el.className = 'my-drag';
      seen.push(['make', field.id, side, typeof origin.x]);
      el.move = (mx, my) => seen.push(['move', Math.round(my - origin.y)]);
      el.end = commit => { seen.push(['end', commit]); if (commit) set(2); };
      return el;
    }));
    const {x, y0} = await arm(f, 0);
    expect(f.root.querySelector('.ml .my-drag')).to.not.equal(null);
    await input('move', x, y0 - 40);
    await input('up', x, y0 - 40);
    expect(await until(() => speed.getValue() === 2)).to.equal(true);
    expect(seen[0]).to.deep.equal(['make', 'speed', -1, 'number'], 'the command\'s param is the field');
    expect(seen.some(s => s[0] === 'move' && s[1] <= -38)).to.equal(true);
    expect(seen.at(-1)).to.deep.equal(['end', true]);
  });

  it('with `trace` set, each step fires x3ui-nook-trace: the phase, the slot, and how it ended', async () => {
    const f = await ready(mount());
    const log = [];
    f.trace = true;
    const on = e => log.push(e.detail);
    f.addEventListener('x3ui-nook-trace', on);
    offs.push(() => { f.removeEventListener('x3ui-nook-trace', on); f.trace = false; });
    const {x, y0} = await arm(f, 0);
    await input('move', x, y0 + (FAST.dead + 4)); // a row down from the current option (1×, level with the finger): 0.75×
    await input('up', x, y0 + (FAST.dead + 4));
    expect(await until(() => log.some(d => d.end))).to.equal(true);
    expect(log.some(d => d.phase === 'level' && d.level === 'quick' && d.slot === 0)).to.equal(true);
    expect(log.some(d => d.open === 'control'), 'the control opened').to.equal(true);
    expect(log.some(d => d.target === 0)).to.equal(true);
    expect(log.at(-1)).to.include({end: 'commit', value: 0.75});
  });
});

describe('fast paths: tap presentations', () => {
  it('a range released on: − and + step it (each a change), the wheel too; Back closes and says so with Undo', async () => {
    const f = await ready(mount());
    await release(f, 1);
    expect(await until(() => !!pop(f))).to.equal(true);
    const strip = pop(f).querySelector('.x3f-strip');
    const [less, slider, , more, back] = strip.children; // Back at the thumb's end (right hand: last)
    expect(back.getAttribute('aria-label')).to.equal('Back');
    expect(slider.getAttribute('aria-label')).to.equal('Volume');
    expect(f.root.activeElement, 'focus goes to the slider').to.equal(slider);
    await tap(more);
    expect(await until(() => vol.getValue() === 55)).to.equal(true);
    await tap(less); await tap(less);
    expect(await until(() => vol.getValue() === 45)).to.equal(true);
    strip.dispatchEvent(new WheelEvent('wheel', {deltaY: -100, bubbles: true, cancelable: true}));
    expect(await until(() => vol.getValue() === 50)).to.equal(true);
    await tap(back);
    expect(await until(() => !pop(f))).to.equal(true);
    const toasts = () => document.querySelector('x3ui-toasts')?.shadowRoot;
    expect(await until(() => !!toasts()?.textContent.includes('Volume: 50'))).to.equal(true);
  });

  it('several params released on: the menu asks them as one form (a control per field, last values or defaults), the button is the command', async () => {
    const f = await ready(mount());
    await release(f, 2);
    expect(await until(() => !!menuForm(f))).to.equal(true);
    const form = menuForm(f), root = menuPick(f);
    expect(pop(f), 'no panel at the nook').to.equal(null);
    expect(root.querySelector('.ftl').textContent, 'the title is the command').to.equal('Sleep timer');
    expect([...form.querySelectorAll('label > span:first-child')].map(s => s.textContent)).to.deep.equal(['Minutes', 'Fade out', 'Then']);
    const run = form.querySelector('footer button');
    expect(run.textContent).to.equal('Sleep timer');
    const sel = form.querySelector('x3ui-select');
    await until(() => sel.shadowRoot);
    sel.choose(sel.choices[1].value);
    await tap(form.querySelector('[role=switch]'));
    await tap(run);
    expect(await until(() => ran.length)).to.equal(true);
    expect(ran).to.deep.equal([['sleep', {minutes: 30, fade: false, then: 'pause'}]]);
    expect(await until(() => !menuForm(f))).to.equal(true);
    // again: it starts from what it last ran with
    f.root.querySelector('x3ui-popover.menu')?.hide();
    await sleep(60);
    await release(f, 2);
    expect(await until(() => !!menuForm(f))).to.equal(true);
    expect(menuForm(f).querySelector('[role=switch]').getAttribute('aria-checked')).to.equal('false');
    const sel2 = menuForm(f).querySelector('x3ui-select');
    await until(() => sel2.selectedOption);
    expect(sel2.selectedOption.label).to.equal('Pause');
  });

  it('a text param released on: the menu asks in its field (the field is the input); typing and Enter runs it', async () => {
    const f = await ready(mount());
    await release(f, 3);
    expect(await until(() => menuPick(f)?.querySelector('input')?.placeholder === 'Note')).to.equal(true);
    const field = menuPick(f).querySelector('input');
    field.value = 'Chapter 4 twist';
    field.dispatchEvent(new InputEvent('input', {bubbles: true, composed: true}));
    field.dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter', bubbles: true, composed: true, cancelable: true}));
    expect(await until(() => ran.length)).to.equal(true);
    expect(ran).to.deep.equal([['note', {text: 'Chapter 4 twist'}]]);
  });
});

describe('fast paths: keyboard (accessibility)', () => {
  // core's gesture claim swallows the click that trails a touch for a fixed 350 ms (a timer, not an input round trip):
  // a keyboard Enter or Space right after a touch test would be eaten, so these wait it out first
  const clickGuard = () => sleep(400);
  beforeEach(clickGuard);
  it('several params from the keyboard: the menu\'s form takes focus, Tab moves between fields, Enter in a field runs, Escape closes', async () => {
    const f = await ready(mount());
    expect(await until(() => ui.commands.has('quick.3')), 'the keyboard layer (the frame loads it with a fine pointer)').to.equal(true);
    ui.commands.invoke('quick.3');
    expect(await until(() => !!menuForm(f))).to.equal(true);
    const form = menuForm(f), root = menuPick(f);
    expect(await until(() => root.activeElement === form.querySelector('input[type=range]')), 'the first field has focus').to.equal(true);
    await sendKeys({press: 'ArrowRight'});
    await sendKeys({press: 'Tab'});
    const sw = form.querySelector('[role=switch]'), fade = sw.getAttribute('aria-checked') === 'true'; // the last run's value (this page)
    expect(root.activeElement).to.equal(sw);
    await sendKeys({press: 'Space'});
    await sendKeys({press: 'Shift+Tab'});
    await sendKeys({press: 'Enter'});
    expect(await until(() => ran.length)).to.equal(true);
    expect(ran[0][1]).to.include({minutes: 35, fade: !fade});
    expect(await until(() => !menuForm(f))).to.equal(true);
    f.root.querySelector('x3ui-popover.menu')?.hide();
    await sleep(60);
    ui.commands.invoke('quick.3');
    expect(await until(() => !!menuForm(f))).to.equal(true);
    await until(() => menuPick(f).activeElement);
    await sendKeys({press: 'Escape'});
    expect(await until(() => !f.root.querySelector('x3ui-popover.menu')?.open), 'Escape closes the menu').to.equal(true);
    expect(ran.length).to.equal(1);
  });

  it('a strip from the keyboard: arrows move between the options, Enter picks', async () => {
    const f = await ready(mount());
    await release(f, 0);
    await clickGuard();
    expect(await until(() => !!pop(f))).to.equal(true);
    expect(f.root.activeElement.textContent, 'the current value has focus').to.equal('1×');
    await sendKeys({press: 'ArrowRight'});
    expect(f.root.activeElement.textContent).to.equal('1.5×');
    await sendKeys({press: 'Enter'});
    expect(await until(() => speed.getValue() === 1.5)).to.equal(true);
  });
});

describe('fast paths: tuning is data', () => {
  it('FAST changes the next gesture: a smaller stripMax sends a 4-option choice to the menu', async () => {
    const f = await ready(mount());
    const was = FAST.stripMax;
    FAST.stripMax = 3;
    try {
      await release(f, 0);
      expect(await until(() => !!f.root.querySelector('x3ui-popover.menu')?.open)).to.equal(true);
      expect(pop(f)).to.equal(null);
    } finally { FAST.stripMax = was; }
  });
  it('TH stays the recogniser\'s own', () => {
    expect([TH.band, TH.turn, TH.back, TH.slotW]).to.deep.equal([30, 40, 16, 56]);
  });
});

describe('adaptive fields: params as JSON Schema through the driver', () => {
  it('toJSONSchema(params, fl) maps the built-ins and a type registered with its own jsonSchema; a type without one is reported', () => {
    const off = fields.type('fp.date', {validate: v => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? null : 'not a date'), jsonSchema: () => ({type: 'string', format: 'date'}), controls: {}});
    const off2 = fields.type('fp.blob', {controls: {}});
    offs.push(off, off2);
    const s = toJSONSchema([
      {id: 'speed', label: 'Speed', type: 'choice', options: [{value: 1, label: '1×'}, {value: 2, label: '2×'}], default: 1},
      {id: 'until', label: 'Until', type: 'fp.date'},
    ], fields);
    expect(s).to.deep.equal({type: 'object', additionalProperties: false, required: ['until'], properties: {
      speed: {type: 'number', oneOf: [{const: 1, title: '1×'}, {const: 2, title: '2×'}], title: 'Speed', default: 1},
      until: {type: 'string', format: 'date', title: 'Until'},
    }});
    expect(() => toJSONSchema([{id: 'b', type: 'fp.blob'}], fields)).to.throw(TypeError, /no JSON Schema mapping/);
    expect(toJSONSchema([{id: 'x', type: 'toggle'}], fields).type).to.equal('object');
  });
});
