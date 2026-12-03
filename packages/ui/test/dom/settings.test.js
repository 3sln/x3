// Fields and settings in the browser: the built-in controls (accessible, cell-driven, released on abort), custom
// types, overrides and the resolver; the <x3ui-settings> screen (narrow push, wide panes, filter, save states,
// links, the shortcuts entry); settings as a search source (change in place, the link action). Chromium, Firefox.
import {expect} from 'chai';
import {install} from '../../src/core/install.js';
import * as fieldsDrv from '../../src/compositions/fields/index.js';
import * as settingsDrv from '../../src/compositions/settings/index.js';
import {install as installSearch} from '../../src/compositions/search/index.js';
import {spine} from './spine.js';
import {cell} from '../../src/internal/cells.js';
import {executeServerCommand, sendKeys} from '@web/test-runner-commands';
import {dodoFor, defaultLoads} from '../../src/internal/dodo.js';
import {dodo as makeDodo} from '@3sln/dodo';

const sleep = ms => new Promise(r => setTimeout(r, ms));
// real input: a touch tap in Chromium (CDP), a real mouse click in Firefox (Playwright has no touch injection there)
const TOUCH = !navigator.userAgent.includes('Firefox');
const frame = () => new Promise(r => requestAnimationFrame(() => r()));
const tap = async el => {
  const b = el.getBoundingClientRect(), x = Math.round(b.left + Math.min(b.width / 2, 12)), y = Math.round(b.top + b.height / 2);
  for (const type of ['down', 'up']) { await executeServerCommand(TOUCH ? 'touch' : 'mouse', {type, id: 1, x, y}); await frame(); }
};
const until = async (fn, ms = 2000) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(10); return !!fn(); };
const ui = install(document);
const sp = spine(ui), fl = sp.fields, prefs = sp.settings;
const offs = [], els = [];
afterEach(() => {
  offs.splice(0).forEach(f => f());
  els.splice(0).forEach(e => e.remove());
  for (const d of document.querySelectorAll('dialog[open]')) d.close();
  for (const k of Object.keys(localStorage)) if (k.startsWith('x3ui:v1:')) localStorage.removeItem(k);
});
const SIZES = [{value: 's', label: 'Small'}, {value: 'm', label: 'Medium'}, {value: 'l', label: 'Large'}];
const counted = initial => { // a cell that counts its listeners
  const c = cell(initial), n = {v: 0};
  return Object.assign(Object.create(c), {n, onDirty(fn) { n.v++; const off = c.onDirty(fn); return () => { n.v--; off(); }; }, getValue: () => c.getValue(), setValue: v => c.setValue(v)});
};
const put = el => { document.body.append(el); els.push(el); return el; };
const define = list => { offs.push(prefs.define(list)); };

describe('fields: built-in controls', () => {
  it('toggle: a labelled switch that follows its cell, writes through set, and lets go on abort', () => {
    const v = counted(false), seen = [], ac = new AbortController();
    const b = put(fl.control({id: 'a', type: 'toggle', label: 'Wi-Fi', description: 'Join networks'}, {cell: v, set: x => { seen.push(x); v.setValue(x); }, surface: 'row', signal: ac.signal}));
    expect(b.getAttribute('role')).to.equal('switch');
    expect(b.getAttribute('aria-label')).to.equal('Wi-Fi');
    expect(b.getAttribute('aria-description')).to.equal('Join networks');
    expect(b.getAttribute('aria-checked')).to.equal('false');
    b.click();
    expect(seen).to.deep.equal([true]);
    expect(b.getAttribute('aria-checked')).to.equal('true');
    expect(v.n.v).to.equal(1);
    ac.abort();
    expect(v.n.v).to.equal(0, 'released');
  });

  it('choice: a select over options (a cell); range: a slider whose readout uses the field\'s format; number marks a bad value', () => {
    const opts = cell(SIZES), size = cell('m'), set = [];
    const sel = put(fl.control({id: 's', type: 'choice', label: 'Size', options: opts}, {cell: size, set: x => set.push(x), surface: 'row'}));
    expect([...sel.options].map(o => o.textContent)).to.deep.equal(['Small', 'Medium', 'Large']);
    expect(sel.options[sel.selectedIndex].textContent).to.equal('Medium');
    opts.setValue([...SIZES, {value: 'xl', label: 'Huge'}]);
    expect(sel.options.length).to.equal(4, 'options follow their cell');
    sel.selectedIndex = 3;
    sel.dispatchEvent(new Event('change'));
    expect(set).to.deep.equal(['xl'], 'the option\'s own value, not its text');
    const speed = cell(1.5), out = [];
    const r = put(fl.control({id: 'r', type: 'range', label: 'Speed', min: 0.5, max: 3, step: 0.25, format: v => `${v}×`}, {cell: speed, set: x => out.push(x), surface: 'row'}));
    const input = r.querySelector('input');
    expect(input.getAttribute('aria-valuetext')).to.equal('1.5×');
    expect(r.querySelector('output').textContent).to.equal('1.5×');
    input.value = '2';
    input.dispatchEvent(new Event('change'));
    expect(out).to.deep.equal([2]);
    const n = put(fl.control({id: 'n', type: 'number', label: 'Port', min: 1, max: 9}, {cell: cell(3), set: x => out.push(x), surface: 'row'}));
    n.value = '12';
    n.dispatchEvent(new Event('change'));
    expect(n.getAttribute('aria-invalid')).to.equal('true');
    expect(out).to.deep.equal([2], 'an out-of-range number is not written');
  });

  it('custom types, overrides, a field\'s own control, tags and resolver rules', () => {
    const made = [];
    offs.push(fl.type('duration', {
      validate: v => (Number.isInteger(v) && v >= 0 ? null : 'not whole seconds'),
      format: v => `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}`,
      parse: t => { const [m, s] = t.split(':').map(Number); return m * 60 + s; },
      controls: {panel: f => { made.push(f.id); return document.createElement('div'); }},
    }));
    const d = {id: 'nap', type: 'duration', label: 'Nap'};
    expect(fl.presentation(d, {surface: 'row'})).to.equal('panel', 'no inline control: falls back to panel');
    expect(fl.presentation(d, {surface: 'search'})).to.equal(null, 'no step and none to fall back to');
    fl.control(d, {cell: cell(90), set() {}, surface: 'row'});
    expect(made).to.deep.equal(['nap']);
    expect(fl.format(d, 90)).to.equal('1:30');
    expect(fl.parse(d, '2:05')).to.equal(125);
    expect(fl.validate(d, 1.5)).to.equal('not whole seconds');
    expect(() => fl.check({id: 'x', type: 'duration', default: -1})).to.throw(/not whole seconds/);

    offs.push(fl.override('toggle', 'inline', () => Object.assign(document.createElement('span'), {className: 'mine'})));
    expect(fl.control({id: 't', type: 'toggle', label: 'T'}, {cell: cell(true), set() {}, surface: 'row'}).className).to.equal('mine');
    const own = fl.control({id: 't', type: 'toggle', label: 'T', control: () => document.createElement('i')}, {cell: cell(true), set() {}, surface: 'row'});
    expect(own.tagName).to.equal('I', 'a field\'s own control wins over the override');
    const tagged = fl.control({id: 't', type: 'toggle', label: 'T', control: 'x-switch'}, {cell: cell(true), set() {}, surface: 'row'});
    expect(tagged.localName).to.equal('x-switch');
    expect(tagged.field.id).to.equal('t');
    expect(tagged.presentation).to.equal('inline');

    offs.push(fl.resolve(({type, surface}) => (type === 'choice' && surface === 'row' ? 'panel' : undefined)));
    expect(fl.presentation({id: 'c', type: 'choice', options: SIZES}, {surface: 'row'})).to.equal('panel');
    expect(fl.presentation({id: 't', type: 'toggle'}, {surface: 'row'})).to.equal('inline', 'other fields keep the default rule');
    const step = fl.control({id: 'c', type: 'choice', label: 'Size', options: SIZES}, {cell: cell('m'), set() {}, presentation: 'step'});
    expect(step.title).to.equal('Size');
    expect(step.sources[0].run('').map(r => r.title)).to.deep.equal(['Small', 'Medium', 'Large']);
  });
});

describe('<x3ui-settings>', () => {
  const reading = () => define([
    {id: 'reader.size', label: 'Text size', group: 'Reading', type: 'choice', options: SIZES, default: 'm', keywords: ['font']},
    {id: 'reader.justify', label: 'Justify text', group: 'Reading', type: 'toggle', default: false, link: {command: 'app.settings', args: {id: 'reader.justify'}}},
    {id: 'look.accent', label: 'Accent', group: 'Appearance', type: 'color', default: '#3366cc', link: '/settings#accent'},
  ]);
  const view = async (width, attrs = '') => {
    const host = put(document.createElement('div'));
    host.style.inlineSize = `${width}px`;
    host.innerHTML = `<x3ui-settings ${attrs}></x3ui-settings>`;
    const el = host.firstChild;
    await el.ready;
    return {el, $: s => el.shadowRoot.querySelector(s), $$: s => [...el.shadowRoot.querySelectorAll(s)]};
  };
  const shown = x => x.checkVisibility();

  it('installing settings loads no dodo: it loads when the first screen renders', async () => {
    expect(defaultLoads()).to.equal(0);
    reading();
    await view(320);
    expect(defaultLoads()).to.equal(1);
  });

  it('real input: focus and scroll stay on a control while settings are added, removed and reordered, and values change', async () => {
    const offSkip = prefs.define({id: 'play.skip', label: 'Skip silence', group: 'Playback', type: 'toggle', default: false});
    define([
      {id: 'play.speed', label: 'Speed', group: 'Playback', type: 'range', min: 0.5, max: 3, step: 0.25, default: 1},
      {id: 'play.gap', label: 'Gap', group: 'Playback', type: 'choice', options: SIZES, default: 'm'},
    ]);
    const v = await view(700, 'group="Playback"');
    const scroller = v.el.parentNode;
    scroller.style.blockSize = '120px';
    scroller.style.overflow = 'auto';
    v.$('.row[data-id="play.speed"]').scrollIntoView({block: 'start'});
    await tap(v.$('.row[data-id="play.speed"] .lab'));
    const slider = v.$('.row[data-id="play.speed"] input[type=range]');
    await until(() => v.el.shadowRoot.activeElement === slider);
    expect(v.el.shadowRoot.activeElement).to.equal(slider, 'the label focused the slider');
    const at = () => slider.getBoundingClientRect().top - scroller.getBoundingClientRect().top, top = at();
    const ids = () => v.$$('.row').map(r => r.dataset.id);
    const boost = prefs.define({id: 'play.boost', label: 'Boost', group: 'Playback', type: 'toggle', default: false}); // add
    await sleep(0);
    expect(ids()).to.deep.equal(['play.skip', 'play.speed', 'play.gap', 'play.boost']);
    offSkip(); // reorder: the setting above the slider moves below it
    offs.push(prefs.define({id: 'play.skip', label: 'Skip silence', group: 'Playback', type: 'toggle', default: true}));
    await sleep(0);
    expect(ids()).to.deep.equal(['play.speed', 'play.gap', 'play.boost', 'play.skip']);
    boost(); // and one goes
    await prefs.set('play.gap', 'l'); // a value elsewhere changes
    await sleep(0);
    expect(ids()).to.deep.equal(['play.speed', 'play.gap', 'play.skip']);
    expect(v.$('.row[data-id="play.speed"] input[type=range]')).to.equal(slider, 'the same control element');
    expect(v.el.shadowRoot.activeElement).to.equal(slider, 'focus stayed on the slider');
    expect(Math.abs(at() - top)).to.be.below(2, 'the slider stayed where it was in the scrolled view');
    await sendKeys({press: 'ArrowRight'}); // the keyboard still drives the slider
    await until(() => prefs.cell('play.speed').getValue() !== 1);
    expect(prefs.cell('play.speed').getValue()).to.equal(1.25);
  });

  it('renders with the dodo instance the app passes; the default instance is loaded once and shared', async () => {
    const f = document.body.appendChild(document.createElement('iframe'));
    els.push(f);
    await new Promise(r => { if (f.contentDocument.readyState === 'complete') r(); else f.addEventListener('load', r, {once: true}); });
    const mine = makeDodo(), seen = {n: 0};
    const passed = {...mine, reconcile: (...a) => (seen.n++, mine.reconcile(...a))};
    const u = install(f.contentDocument), fields = fieldsDrv.install(u);
    const p = settingsDrv.install(u, {fields, dodo: passed});
    offs.push(() => p.dispose());
    p.define({id: 'x.one', label: 'One', group: 'X', type: 'toggle', default: false});
    f.contentDocument.body.innerHTML = '<x3ui-settings></x3ui-settings>';
    const el = f.contentDocument.querySelector('x3ui-settings');
    await el.ready;
    expect(seen.n).to.be.above(0, 'the passed instance rendered the screen');
    expect(!!el.shadowRoot.querySelector('.row[data-id="x.one"] [role=switch]')).to.equal(true);
    const loads = defaultLoads();
    expect((await dodoFor(passed)).watch === (await dodoFor(passed)).watch).to.equal(true, 'one watch per instance');
    expect((await dodoFor()).watch === (await dodoFor(passed)).watch).to.equal(false);
    reading();
    await view(320);
    await view(700); // two more screens on the default instance
    expect(defaultLoads()).to.equal(loads, 'the default instance is not loaded again');
    expect(await dodoFor() === await dodoFor(null)).to.equal(true, 'one shared default kit');
  });

  it('narrow: the grouped list, then a group pushed with Back; focus moves to its heading and back to the group', async () => {
    reading();
    const v = await view(320);
    const groups = v.$$('.grp[data-g]').map(b => b.querySelector('.lab').textContent);
    expect(groups.slice(-2)).to.deep.equal(['Reading', 'Appearance']);
    expect(shown(v.$('.pane'))).to.equal(false);
    v.$$('.grp').find(b => b.dataset.g === 'Reading').click();
    expect(shown(v.$('.pane'))).to.equal(true);
    expect(shown(v.$('nav'))).to.equal(false);
    expect(v.el.shadowRoot.activeElement).to.equal(v.$('h2'));
    expect(v.$('h2').textContent).to.equal('Reading');
    expect(v.$$('.row .lab').map(l => l.textContent)).to.deep.equal(['Text size', 'Justify text']);
    v.$('.back').click();
    expect(shown(v.$('nav'))).to.equal(true);
    expect(v.el.shadowRoot.activeElement?.dataset.g).to.equal('Reading');
  });

  it('wide: two panes, the open group beside the list; controls change the setting; the filter finds across groups', async () => {
    reading();
    const v = await view(900, 'group="Reading"');
    expect(shown(v.$('nav')) && shown(v.$('.pane'))).to.equal(true);
    expect(shown(v.$('.back'))).to.equal(false);
    const sel = v.$('.row[data-id="reader.size"] select');
    sel.selectedIndex = 2;
    sel.dispatchEvent(new Event('change'));
    expect(prefs.cell('reader.size').getValue()).to.equal('l');
    expect(localStorage.getItem('x3ui:v1:app:app:settings:reader.size')).to.equal('"l"');
    await prefs.set('reader.justify', true);
    expect(v.$('.row[data-id="reader.justify"] [role=switch]').getAttribute('aria-checked')).to.equal('true', 'a control follows its cell');
    const f = v.$('.filter');
    f.value = 'font';
    f.dispatchEvent(new Event('input'));
    expect(v.$$('.row .lab').map(l => l.textContent)).to.deep.equal(['Text size'], 'keywords count');
    f.value = 'zzz';
    f.dispatchEvent(new Event('input'));
    expect(v.$('.empty').textContent).to.contain('zzz');
  });

  it('links back to where the app keeps a setting: an href, or a command with args', async () => {
    reading();
    const ran = [];
    offs.push(sp.commands.register({name: 'app.settings', label: 'Settings', listed: false, run: a => ran.push(a)}));
    const v = await view(700, 'group="Reading"'); // inside the 800px test viewport: real input
    expect(v.$('.row[data-id="reader.size"] .go')).to.equal(null, 'no link configured: no affordance');
    const go = v.$('.row[data-id="reader.justify"] .go');
    expect(go.getAttribute('aria-label')).to.equal('Open Justify text in Settings');
    expect(go.querySelector('x3ui-icon').getAttribute('key')).to.equal('go-to');
    expect(!!go.previousElementSibling.querySelector('[role=switch]')).to.equal(true, 'the icon trails the control');
    await tap(go);
    await until(() => ran.length);
    expect(ran).to.deep.equal([{id: 'reader.justify'}]);
    expect(prefs.cell('reader.justify').getValue()).to.equal(false, 'the icon did not change the value');
    v.el.group = 'Appearance';
    expect(v.$('.row[data-id="look.accent"] a.go').getAttribute('href')).to.equal('/settings#accent');
  });

  it('the whole row operates the setting (real input): a tap on the label flips a toggle, a choice takes focus; only the icon navigates', async () => {
    reading();
    const ran = [];
    offs.push(sp.commands.register({name: 'app.settings', label: 'Settings', listed: false, run: a => ran.push(a)}));
    for (const width of [320, 700]) {
      const v = await view(width, 'group="Reading"');
      const before = prefs.cell('reader.justify').getValue();
      await tap(v.$('.row[data-id="reader.justify"] .lab'));
      await until(() => prefs.cell('reader.justify').getValue() !== before);
      expect(prefs.cell('reader.justify').getValue()).to.equal(!before, `${width}px: the label flips the toggle`);
      await tap(v.$('.row[data-id="reader.size"] .lab'));
      await until(() => v.el.shadowRoot.activeElement?.localName === 'select');
      expect(v.el.shadowRoot.activeElement).to.equal(v.$('.row[data-id="reader.size"] select'), `${width}px: the label focuses the select`);
      v.el.shadowRoot.activeElement.blur();
      expect(ran, 'nothing on the row navigated').to.deep.equal([]);
      v.el.parentNode.remove();
    }
  });

  it('save states from an async store: pending and error on the row (icon and words) and the group\'s worst state', async () => {
    const f = document.body.appendChild(document.createElement('iframe'));
    els.push(f);
    await new Promise(r => { if (f.contentDocument.readyState === 'complete') r(); else f.addEventListener('load', r, {once: true}); });
    const u = install(f.contentDocument), fields = fieldsDrv.install(u);
    let fail = null, resolve = null;
    const val = cell(undefined), synced = {cell: () => val, set: (id, v) => new Promise((ok, no) => { resolve = () => { val.setValue(v); ok(); }; fail = no; })};
    const ed = {edited: 0, edit() { this.edited++; }};
    const p = settingsDrv.install(u, {fields, stores: {synced}, keymap: ed});
    p.define({id: 'sync.size', label: 'Text size', group: 'Reading', type: 'choice', options: SIZES, default: 'm', persist: 'synced'});
    p.define({id: 'dev.dense', label: 'Compact', group: 'Reading', type: 'toggle', default: false});
    f.contentDocument.body.innerHTML = '<x3ui-settings group="Reading" style="display:block;inline-size:900px"></x3ui-settings>';
    const el = f.contentDocument.querySelector('x3ui-settings');
    await el.ready;
    const $ = s => el.shadowRoot.querySelector(s);
    expect($('.row[data-id="sync.size"] .where').textContent).to.equal('All your devices');
    expect($('.row[data-id="dev.dense"] .where').textContent).to.equal('This device');
    const sel = $('.row[data-id="sync.size"] select');
    sel.selectedIndex = 0;
    sel.dispatchEvent(new Event('change'));
    await sleep(0);
    const hint = $('.row[data-id="sync.size"] .hint');
    expect(hint.dataset.state).to.equal('pending');
    expect(hint.textContent).to.equal('Saving…');
    expect($('.grp[data-g="Reading"]').getAttribute('aria-description')).to.equal('Saving…');
    fail(new Error('offline'));
    await until(() => hint.dataset.state === 'error');
    expect(hint.textContent).to.equal('Not saved: offline');
    expect(hint.querySelector('x3ui-icon').getAttribute('key')).to.equal('error');
    expect($('.grp[data-g="Reading"] .mark').dataset.state).to.equal('error', 'the group shows its worst state');
    expect(p.cell('sync.size').getValue()).to.equal('m', 'reverted');
    sel.selectedIndex = 2;
    sel.dispatchEvent(new Event('change'));
    resolve();
    await until(() => hint.dataset.state === 'ready');
    expect(p.cell('sync.size').getValue()).to.equal('l');
    const keys = [...el.shadowRoot.querySelectorAll('.grp')].find(b => b.textContent.includes('Keyboard shortcuts'));
    keys.click();
    expect(ed.edited).to.equal(1, 'the shortcuts entry opens the keymap editor');
    p.dispose();
  });
});

describe('settings in search', () => {
  const search = installSearch(ui, {commands: sp.commands});
  const rowsOf = p => [...p.list.querySelectorAll('.row')];
  const goOf = row => row.nextElementSibling?.matches('button.act') ? row.nextElementSibling : null; // the link button: the option's next sibling
  const type = (p, text) => { p.input.value = text; p.input.dispatchEvent(new InputEvent('input', {bubbles: true, composed: true})); };
  const key = (p, k, init = {}) => p.input.dispatchEvent(new KeyboardEvent('keydown', {key: k, bubbles: true, composed: true, cancelable: true, ...init}));
  const mk = () => { const p = search.pick({commands: true, presentation: 'dialog'}); offs.push(() => p.dispose()); p.open(); return p; };

  it('finds a setting by keyword, changes it in the same field, and shows it once (not again as a command)', async () => {
    define([
      {id: 'reader.size', label: 'Text size', group: 'Reading', type: 'choice', options: SIZES, default: 'm', keywords: ['font']},
      {id: 'reader.justify', label: 'Justify text', group: 'Reading', type: 'toggle', default: false},
    ]);
    offs.push(search.provide(prefs.source()));
    expect(sp.commands.has('reader.size')).to.equal(true, 'a choice setting is a command too');
    const p = mk();
    type(p, 'font');
    await until(() => rowsOf(p).length);
    const rows = rowsOf(p);
    expect(rows.map(r => r.querySelector('.t').textContent)).to.deep.equal(['Text size']);
    expect(rows[0].querySelector('.end').textContent).to.contain('Medium');
    key(p, 'Enter');
    await until(() => !p.list.textContent.includes('Text size') || rowsOf(p).some(r => r.textContent.includes('Large')));
    expect(rowsOf(p).map(r => r.querySelector('.t').textContent)).to.deep.equal(['Small', 'Medium', 'Large'], 'asked in the same field');
    key(p, 'ArrowDown'); key(p, 'ArrowDown');
    key(p, 'Enter');
    await until(() => prefs.cell('reader.size').getValue() === 'l');
    expect(prefs.cell('reader.size').getValue()).to.equal('l');
    p.open();
    type(p, 'justify');
    await until(() => rowsOf(p).length);
    expect(rowsOf(p).length).to.equal(1, 'the toggle shows once, in Settings');
    key(p, 'Enter');
    await until(() => prefs.cell('reader.justify').getValue() === true);
    expect(p.isOpen).to.equal(true, 'a toggle stays open');
    await until(() => rowsOf(p)[0]?.getAttribute('aria-checked') === 'true');
    expect(rowsOf(p)[0].getAttribute('aria-checked')).to.equal('true', 'and repaints in place');
  });

  it('a linked setting has a secondary action: the button beside its option and Mod+Enter open it where the app keeps it', async () => {
    const ran = [];
    offs.push(sp.commands.register({name: 'app.settings', label: 'Open settings', listed: false, run: a => ran.push(a)}));
    define([
      {id: 'reader.night', label: 'Night mode', group: 'Reading', type: 'toggle', default: false, link: {command: 'app.settings', args: {id: 'reader.night'}}},
      {id: 'reader.font', label: 'Night font', group: 'Reading', type: 'text', default: 'Serif', command: false},
    ]);
    offs.push(search.provide(prefs.source()));
    const p = mk();
    type(p, 'night');
    await until(() => rowsOf(p).length === 2);
    const [night, font] = rowsOf(p);
    const go = goOf(night);
    expect(go.getAttribute('aria-label')).to.equal('Open Night mode in Settings');
    expect(go.querySelector('x3ui-icon').getAttribute('key')).to.equal('go-to');
    expect(goOf(font)).to.equal(null, 'no link: no affordance');
    expect(p.input.getAttribute('aria-description')).to.contain('opens the highlighted setting');
    key(p, 'Enter', {ctrlKey: true});
    await sleep(0);
    expect(ran).to.deep.equal([{id: 'reader.night'}]);
    expect(prefs.cell('reader.night').getValue()).to.equal(false, 'the link did not change the value');
    expect(p.isOpen).to.equal(false);
    p.open();
    type(p, 'night font');
    await until(() => rowsOf(p).length === 1);
    key(p, 'Enter');
    await until(() => rowsOf(p).length === 0 || p.list.textContent.includes('Night font ·'));
    type(p, 'Sans');
    await until(() => rowsOf(p).some(r => r.textContent.includes('Sans')));
    key(p, 'Enter');
    await until(() => prefs.cell('reader.font').getValue() === 'Sans');
    expect(prefs.cell('reader.font').getValue()).to.equal('Sans', 'a text setting is typed in the same field');
  });

  it('real input: a tap on a linked toggle\'s label flips it and stays; only the button opens the app\'s settings', async () => {
    const ran = [];
    offs.push(sp.commands.register({name: 'app.settings', label: 'Open settings', listed: false, run: a => ran.push(a)}));
    define([{id: 'reader.night', label: 'Night mode', group: 'Reading', type: 'toggle', default: false, link: {command: 'app.settings', args: {id: 'reader.night'}}}]);
    offs.push(search.provide(prefs.source()));
    const p = mk();
    type(p, 'night');
    await until(() => goOf(rowsOf(p)[0]));
    await tap(rowsOf(p)[0].querySelector('.t'));
    await until(() => prefs.cell('reader.night').getValue() === true);
    expect(prefs.cell('reader.night').getValue()).to.equal(true, 'the label flipped the toggle');
    expect(ran).to.deep.equal([], 'the label did not navigate');
    expect(p.isOpen).to.equal(true);
    await until(() => rowsOf(p)[0]?.getAttribute('aria-checked') === 'true' && goOf(rowsOf(p)[0]));
    await tap(goOf(rowsOf(p)[0]));
    await until(() => ran.length);
    expect(ran).to.deep.equal([{id: 'reader.night'}], 'the button navigated');
    expect(prefs.cell('reader.night').getValue()).to.equal(true, 'and did not flip the value');
    expect(p.isOpen).to.equal(false);
  });

  it('the link button is a real, labelled button beside the option: not inside it, not hidden, off the Tab order, with a per-row description', async () => {
    define([{id: 'reader.night2', label: 'Night two', group: 'Reading', type: 'toggle', default: false, link: '#night'}, {id: 'reader.plain', label: 'Night plain', group: 'Reading', type: 'toggle', default: false, link: null}]);
    offs.push(search.provide(prefs.source()));
    const p = mk();
    type(p, 'night');
    await until(() => rowsOf(p).length === 2);
    const [linked, plain] = rowsOf(p);
    const go = goOf(linked);
    expect(go.localName, 'a button').to.equal('button');
    expect(go.getAttribute('aria-label')).to.equal('Open Night two in Settings');
    expect(go.hasAttribute('aria-hidden'), 'seen by assistive tech').to.equal(false);
    expect(linked.contains(go), 'not inside the option').to.equal(false);
    expect(linked.querySelector('button,a,[tabindex]'), 'the option holds nothing interactive').to.equal(null);
    expect(go.previousElementSibling, 'a sibling right after the option').to.equal(linked);
    expect(linked.parentElement.getAttribute('role'), 'a presentational line, so the listbox owns options and groups').to.equal('presentation');
    expect(go.tabIndex, 'Tab from the field skips it (Mod+Enter and → are the keyboard route)').to.equal(-1);
    expect(linked.getAttribute('aria-description')).to.equal('Has a settings page');
    expect(plain.hasAttribute('aria-description'), 'unlinked rows say nothing').to.equal(false);
    expect(goOf(plain)).to.equal(null);
    expect(p.input.getAttribute('aria-description')).to.contain('opens the highlighted setting');
    for (const o of p.list.querySelectorAll('[role=option]')) expect(o.querySelector('button'), 'no interactive descendant of an option').to.equal(null);
  });

  it('the link button is reachable by touch: its box is on top at its centre and at least 24px square', async () => {
    define([{id: 'reader.night3', label: 'Night three', group: 'Reading', type: 'toggle', default: false, link: '#night'}]);
    offs.push(search.provide(prefs.source()));
    const p = mk();
    type(p, 'night three');
    await until(() => goOf(rowsOf(p)[0]));
    await sleep(350); // the dialog's open animation
    const go = goOf(rowsOf(p)[0]), r = go.getBoundingClientRect();
    expect(r.width).to.be.at.least(24);
    expect(r.height).to.be.at.least(24);
    const at = p.host.shadowRoot.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    expect(at === go || go.contains(at), 'the button, not the row, is hit at its centre').to.equal(true);
    expect(rowsOf(p)[0].querySelector('.end').getBoundingClientRect().right, 'the row\'s value leaves it room').to.be.at.most(r.left + 1);
  });
});

describe('settings: round-1 trial fixes', () => {
  it('a "#…" link-out navigates inside an iframe document instead of loading the embedding page', async () => {
    const f = document.body.appendChild(document.createElement('iframe'));
    els.push(f);
    const u = install(f.contentDocument), s = spine(u);
    s.settings.define([{id: 'x.size', label: 'Size', group: 'G', type: 'text', default: 'a', link: '#settings/size'}]);
    expect(f.contentWindow.location.href).to.equal('about:blank');
    expect(s.settings.open('x.size')).to.equal(true);
    await sleep(50);
    expect(f.contentWindow.location.hash).to.equal('#settings/size');
    expect(f.contentWindow.location.href, 'still its own document').to.match(/^about:blank#/);
    expect(location.hash, 'the parent did not move').to.not.equal('#settings/size');
  });

  it('RTL: the group chevrons, the Back arrow and the link-out arrow are mirrored', async () => {
    define([{id: 'rt.size', label: 'Size', group: 'Reading', type: 'toggle', default: false, link: '#settings/size'}]);
    const host = put(document.createElement('div'));
    host.dir = 'rtl';
    host.style.inlineSize = '320px';
    host.innerHTML = '<x3ui-settings></x3ui-settings>';
    const el = host.firstChild;
    await el.ready;
    const scale = sel => getComputedStyle(el.shadowRoot.querySelector(sel)).scale;
    expect(scale('.grp>x3ui-icon:last-child'), 'group chevron').to.equal('-1 1');
    [...el.shadowRoot.querySelectorAll('.grp')].find(b => b.dataset.g === 'Reading').click();
    expect(scale('.back>x3ui-icon'), 'Back').to.equal('-1 1');
    expect(scale('.go>x3ui-icon'), 'link-out').to.equal('-1 1');
    host.dir = 'ltr';
    expect(scale('.go>x3ui-icon'), 'LTR untouched').to.equal('none');
  });
});
