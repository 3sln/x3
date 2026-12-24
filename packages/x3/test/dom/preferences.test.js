// Fields and preferences in the browser: the built-in controls (accessible, cell-driven, released on abort), custom
// types, overrides and the resolver; the <x3-preferences> screen (narrow push, wide panes, filter, save states,
// links, the shortcuts entry); preferences as a search source (change in place, the link action). Chromium, Firefox.
import {expect} from 'chai';
import {install} from '../../src/core/install.js';
import * as fieldsDrv from '../../src/compositions/adaptive-fields/index.js';
import {memoryStore} from '../../src/core/index.js';
import {install as installSearch} from '../../src/compositions/app-search/index.js';
import {cell} from '../../src/internal/cells.js';
import {executeServerCommand, sendKeys} from '@web/test-runner-commands';
import {dodoFor, defaultLoads} from '../../src/internal/dodo.js';
import {dodo as makeDodo} from '@3sln/dodo';
import preferencesDemo from '../../../../deck/demos/preferences.js';
import fieldsDemo from '../../../../deck/demos/adaptive-fields.js';
import {adaptiveFields} from '../../src/compositions/adaptive-fields/index.js';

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
const fl = fieldsDrv.install(ui), prefs = ui.prefs;
const offs = [], els = [];
afterEach(() => {
  offs.splice(0).forEach(f => f());
  els.splice(0).forEach(e => e.remove());
  for (const d of document.querySelectorAll('dialog[open]')) d.close();
  for (const k of Object.keys(localStorage)) if (k.startsWith('x3:v1:')) localStorage.removeItem(k);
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

  it('choice: an x3-select over options (a cell); range: a slider whose readout uses the field\'s format; number marks a bad value', async () => {
    const opts = cell(SIZES), size = cell('m'), set = [];
    const sel = put(fl.control({id: 's', type: 'choice', label: 'Size', options: opts}, {cell: size, set: x => set.push(x), surface: 'row'}));
    expect(sel.localName).to.equal('x3-select');
    await until(() => sel.shadowRoot);
    expect(sel.choices.map(o => o.label)).to.deep.equal(['Small', 'Medium', 'Large']);
    expect(sel.selectedOption.label).to.equal('Medium');
    opts.setValue([...SIZES, {value: 'xl', label: 'Huge'}]);
    expect(sel.choices.length).to.equal(4, 'options follow their cell');
    sel.choose('xl');
    expect(set).to.deep.equal(['xl'], 'the option\'s own value, not its text');
    const speed = cell(1.5), out = [];
    const r = put(fl.control({id: 'r', type: 'range', label: 'Speed', min: 0.5, max: 3, step: 0.25, format: v => `${v}×`}, {cell: speed, set: x => out.push(x), surface: 'row'}));
    const input = r.querySelector('input');
    expect(input.getAttribute('aria-valuetext')).to.equal('1.5×');
    expect(r.querySelector('output').textContent).to.equal('1.5×');
    input.value = '2';
    input.dispatchEvent(new Event('change'));
    expect(out).to.deep.equal([2]);
    // the readout reserves its widest value, so neither it nor the slider moves while the value changes
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, adaptiveFields(document)];
    offs.push(() => { document.adoptedStyleSheets = document.adoptedStyleSheets.filter(x => x !== adaptiveFields(document)); });
    const box = () => { const a = input.getBoundingClientRect(), o = r.querySelector('output').getBoundingClientRect(); return [a.left, a.width, o.width]; };
    const at = v => { input.value = v; input.dispatchEvent(new Event('input')); return box(); };
    const first = at('0.5');
    for (const v of ['1', '1.25', '2.75', '3']) expect(at(v), `at ${v}`).to.deep.equal(first);
    expect(first[2]).to.be.above(0);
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

describe('<x3-preferences>', () => {
  const reading = () => define([
    {id: 'reader.size', label: 'Text size', group: 'Reading', type: 'choice', options: SIZES, default: 'm', keywords: ['font']},
    {id: 'reader.justify', label: 'Justify text', group: 'Reading', type: 'toggle', default: false, link: {command: 'app.preferences', args: {id: 'reader.justify'}}},
    {id: 'look.accent', label: 'Accent', group: 'Appearance', type: 'color', default: '#3366cc', link: '/preferences#accent'},
  ]);
  const view = async (width, attrs = '') => {
    const host = put(document.createElement('div'));
    host.style.inlineSize = `${width}px`;
    host.innerHTML = `<x3-preferences ${attrs}></x3-preferences>`;
    const el = host.firstChild;
    await el.ready;
    return {el, $: s => el.shadowRoot.querySelector(s), $$: s => [...el.shadowRoot.querySelectorAll(s)]};
  };
  const shown = x => x.checkVisibility();

  it('installing preferences loads no dodo: it loads when the first screen renders', async () => {
    expect(defaultLoads()).to.equal(0);
    reading();
    await view(320);
    expect(defaultLoads()).to.equal(1);
  });

  it('real input: focus and scroll stay on a control while preferences are added, removed and reordered, and values change', async () => {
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
    offSkip(); // reorder: the preference above the slider moves below it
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
    const u = install(f.contentDocument, {dodo: passed}), p = u.prefs;
    offs.push(() => u.dispose());
    p.define({id: 'x.one', label: 'One', group: 'X', type: 'toggle', default: false});
    f.contentDocument.body.innerHTML = '<x3-preferences></x3-preferences>';
    const el = f.contentDocument.querySelector('x3-preferences');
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

  it('wide: two panes, the open group beside the list; controls change the preference; the filter finds across groups', async () => {
    reading();
    const v = await view(900, 'group="Reading"');
    expect(shown(v.$('nav')) && shown(v.$('.pane'))).to.equal(true);
    expect(shown(v.$('.back'))).to.equal(false);
    const sel = v.$('.row[data-id="reader.size"] x3-select');
    await until(() => sel.shadowRoot);
    sel.choose(sel.choices[2].value);
    expect(prefs.cell('reader.size').getValue()).to.equal('l');
    expect(localStorage.getItem('x3:v1:app:app:preferences:reader.size')).to.equal('"l"');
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

  it('the screen shows no link icon on its rows; prefs.open still follows a preference\'s link (search and the palette use it)', async () => {
    reading();
    const ran = [];
    offs.push(ui.commands.register({name: 'app.preferences', label: 'Preferences', listed: false, run: a => ran.push(a)}));
    const v = await view(700, 'group="Reading"');
    expect(v.$$('.row .go'), 'a row points to itself: no link control').to.have.length(0);
    expect(v.$$('.row').length).to.be.above(0);
    prefs.open('reader.justify');
    await until(() => ran.length);
    expect(ran).to.deep.equal([{id: 'reader.justify'}]);
    expect(prefs.cell('reader.justify').getValue()).to.equal(false, 'following the link did not change the value');
  });

  it('the whole row operates the preference (real input): a tap on the label flips a toggle, a choice takes focus; nothing navigates', async () => {
    reading();
    const ran = [];
    offs.push(ui.commands.register({name: 'app.preferences', label: 'Preferences', listed: false, run: a => ran.push(a)}));
    for (const width of [320, 700]) {
      const v = await view(width, 'group="Reading"');
      const before = prefs.cell('reader.justify').getValue();
      await tap(v.$('.row[data-id="reader.justify"] .lab'));
      await until(() => prefs.cell('reader.justify').getValue() !== before);
      expect(prefs.cell('reader.justify').getValue()).to.equal(!before, `${width}px: the label flips the toggle`);
      await tap(v.$('.row[data-id="reader.size"] .lab'));
      await until(() => v.el.shadowRoot.activeElement?.localName === 'x3-select');
      expect(v.el.shadowRoot.activeElement).to.equal(v.$('.row[data-id="reader.size"] x3-select'), `${width}px: the label focuses the select`);
      v.el.shadowRoot.activeElement.blur();
      expect(ran, 'nothing on the row navigated').to.deep.equal([]);
      v.el.parentNode.remove();
    }
  });

  it('save states from an async store: pending and error on the row (icon and words) and the group\'s worst state', async () => {
    const f = document.body.appendChild(document.createElement('iframe'));
    els.push(f);
    await new Promise(r => { if (f.contentDocument.readyState === 'complete') r(); else f.addEventListener('load', r, {once: true}); });
    const u = install(f.contentDocument);
    let fail = null, resolve = null;
    const val = cell(undefined), synced = {cell: () => val, set: (id, v) => new Promise((ok, no) => { resolve = () => { val.setValue(v); ok(); }; fail = no; })};
    (await import('../../src/compositions/keymap/index.js')).install(u); // <x3-preferences> finds it itself
    u.prefs.configure({stores: local => ({local, account: Object.assign(synced, {where: 'All your devices'})}), scope: 'local'});
    const p = u.prefs;
    p.define({id: 'sync.size', label: 'Text size', group: 'Reading', type: 'choice', options: SIZES, default: 'm', scope: 'account'});
    p.define({id: 'dev.dense', label: 'Compact', group: 'Reading', type: 'toggle', default: false});
    f.contentDocument.body.innerHTML = '<x3-preferences group="Reading" style="display:block;inline-size:900px"></x3-preferences>';
    const el = f.contentDocument.querySelector('x3-preferences');
    await el.ready;
    const $ = s => el.shadowRoot.querySelector(s);
    expect($('.row[data-id="sync.size"] .where').textContent).to.equal('All your devices');
    expect($('.row[data-id="dev.dense"] .where'), 'the default (this device) says nothing').to.equal(null);
    const sel = $('.row[data-id="sync.size"] x3-select');
    await until(() => sel.shadowRoot);
    sel.choose(sel.choices[0].value);
    await sleep(0);
    const hint = $('.row[data-id="sync.size"] .hint');
    expect(hint.dataset.state).to.equal('pending');
    expect(hint.textContent).to.equal('Saving…');
    expect($('.grp[data-g="Reading"]').getAttribute('aria-description')).to.equal('Saving…');
    fail(new Error('offline'));
    await until(() => !!$('.row[data-id="sync.size"] .err')?.textContent);
    const err = $('.row[data-id="sync.size"] .err');
    expect(err.textContent).to.equal('Not saved: offline');
    expect(err.getAttribute('role'), 'no live region per row').to.equal(null);
    expect(await until(() => $('.alert').textContent.includes('Not saved: offline')), 'the screen\'s alert says it').to.equal(true);
    expect(err.querySelector('x3-icon').getAttribute('key')).to.equal('error');
    expect($('.grp[data-g="Reading"] .mark').dataset.state).to.equal('error', 'the group shows its worst state');
    expect(p.cell('sync.size').getValue()).to.equal('m', 'reverted');
    sel.choose(sel.choices[2].value);
    resolve();
    await until(() => hint.dataset.state === 'ready');
    expect(p.cell('sync.size').getValue()).to.equal('l');
    u.dispose();
  });
});

describe('preferences: the Keyboard shortcuts section', () => {
  // its own page (an iframe) so the keymap is its own; a key is pressed there, so the section is offered on any pointer
  const mk = async ({width, dir = 'ltr', attrs = ''}) => {
    const f = document.body.appendChild(document.createElement('iframe'));
    els.push(f);
    f.style.cssText = `inline-size:${width + 40}px;block-size:700px;border:0`;
    await new Promise(r => { if (f.contentDocument.readyState === 'complete') r(); else f.addEventListener('load', r, {once: true}); });
    const doc = f.contentDocument, u = install(doc);
    offs.push(() => u.dispose());
    const km = (await import('../../src/compositions/keymap/index.js')).install(u);
    const edits = [], edit = km.edit;
    km.edit = c => { edits.push(c); return edit(c); };
    doc.body.dispatchEvent(new KeyboardEvent('keydown', {key: 'Tab', bubbles: true, composed: true}));
    u.bindings.bind({id: 'sec.next', keys: 'Alt+Shift+N', label: 'Next page', group: 'Reading', run() {}});
    u.prefs.define([
      {id: 'sec.size', label: 'Text size', group: 'Reading', type: 'choice', options: SIZES, default: 'm', keywords: ['font']},
      {id: 'sec.dense', label: 'Compact', group: 'Layout', type: 'toggle', default: true},
    ]);
    await u.prefs.set('sec.dense', false); // a changed preference: the screen's Reset all shows
    doc.documentElement.dir = dir;
    doc.body.innerHTML = `<x3-preferences ${attrs} style="display:block;inline-size:${width}px"></x3-preferences>`;
    const el = doc.querySelector('x3-preferences'), seen = [];
    el.addEventListener('x3-preferences-group', e => seen.push(e.detail.group));
    await el.ready;
    f.contentWindow.focus(); // the frame has the focus, as a page the person is using
    const $ = s => el.shadowRoot.querySelector(s), $$ = s => [...el.shadowRoot.querySelectorAll(s)];
    const entry = () => $('.grp[data-keys]'), editor = () => $('.pane x3-keymap-editor');
    const dialogs = () => doc.querySelectorAll('dialog[open]').length + document.querySelectorAll('dialog[open]').length;
    return {f, doc, u, km, el, $, $$, entry, editor, edits, seen, dialogs};
  };
  const shown = x => !!x && x.checkVisibility();
  const deep = root => { let a = root.activeElement; while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement; return a; };

  it('wide: a section like the others; the editor shows inline in the pane, with its own search and no Done; no dialog opens', async () => {
    const v = await mk({width: 900});
    const e = v.entry();
    expect(e.querySelector('.lab').textContent).to.equal('Keyboard shortcuts');
    expect(v.$$('.grp').at(-1)).to.equal(e, 'last in the list');
    expect(shown(e.querySelector('.chev')), 'no chevron where the pane is beside the list').to.equal(false);
    e.click();
    expect(v.dialogs()).to.equal(0, 'no dialog');
    expect(v.edits).to.deep.equal([], 'km.edit is not used');
    expect(e.getAttribute('aria-current')).to.equal('true');
    expect(v.$$('.grp[aria-current]').length).to.equal(1);
    expect(v.$('h2').textContent).to.equal('Keyboard shortcuts');
    expect(v.el.group).to.equal('Keyboard shortcuts');
    expect(v.seen.at(-1)).to.equal('Keyboard shortcuts', 'x3-preferences-group says the section by its label');
    const ed = v.editor();
    expect(shown(ed)).to.equal(true);
    expect(v.$('.rows'), 'no preference rows beside the editor').to.equal(null);
    await ed.ready;
    expect(shown(ed.shadowRoot.querySelector('input.f[type=search]')), 'the editor\'s own search field').to.equal(true);
    expect(ed.children.length, 'nothing slotted: no Done').to.equal(0);
    expect([...ed.shadowRoot.querySelectorAll('button')].some(b => b.textContent.trim() === 'Done')).to.equal(false);
    expect(ed.shadowRoot.textContent).to.contain('Next page');
    // one name for the section: the pane's heading; the editor adds no region of its own, and its field is labelled
    expect(v.$('.pane').getAttribute('aria-labelledby')).to.equal(v.$('h2').id);
    expect(ed.getAttribute('region')).to.equal('none');
    expect(ed.shadowRoot.querySelector('[role=region]'), 'no region inside the section').to.equal(null);
    const named = [...ed.shadowRoot.querySelectorAll('[aria-label]')].filter(n => n.getAttribute('aria-label') === 'Keyboard shortcuts');
    expect(named, 'nothing else named "Keyboard shortcuts"').to.deep.equal([]);
    expect(ed.shadowRoot.querySelector('input.f').getAttribute('aria-label')).to.equal('Search keyboard shortcuts');
    expect(v.$('[data-f=all]'), 'the preferences\' Reset all stays out of the shortcuts section').to.equal(null);
    v.$('.grp[data-g="Layout"]').click();
    expect(v.editor()).to.equal(null);
    expect(v.$('[data-f=all]')).to.be.ok;
    expect(v.dialogs()).to.equal(0);
  });

  it('keyboard: Tab from the section\'s entry moves into the editor (its search field first)', async () => {
    const v = await mk({width: 900});
    v.entry().focus();
    await sendKeys({press: 'Enter'});
    await v.editor().ready;
    expect(v.el.shadowRoot.activeElement).to.equal(v.entry(), 'wide: focus stays on the entry, like a group');
    await sendKeys({press: 'Tab'});
    expect(deep(v.doc)).to.equal(v.editor().shadowRoot.querySelector('input.f'));
    expect(v.dialogs()).to.equal(0);
  });

  it('narrow: a pushed page with Back; focus moves to its heading, then Tab into the editor; Back returns to the entry', async () => {
    const v = await mk({width: 340});
    expect(shown(v.$('.pane'))).to.equal(false);
    expect(shown(v.entry().querySelector('.chev')), 'the chevron, like every group').to.equal(true);
    v.entry().focus();
    await sendKeys({press: 'Enter'});
    expect(v.dialogs()).to.equal(0);
    expect(shown(v.$('nav'))).to.equal(false);
    expect(shown(v.$('.pane')) && shown(v.$('.back'))).to.equal(true);
    expect(v.el.shadowRoot.activeElement).to.equal(v.$('h2'));
    expect(v.$('h2').textContent).to.equal('Keyboard shortcuts');
    await v.editor().ready;
    const ed = v.editor().getBoundingClientRect();
    expect(ed.width, 'the editor fills the page').to.be.within(300, 341);
    await sendKeys({press: 'Tab'});
    expect(deep(v.doc)).to.equal(v.editor().shadowRoot.querySelector('input.f'));
    v.$('.back').click();
    expect(shown(v.$('nav'))).to.equal(true);
    expect(shown(v.editor())).to.equal(false);
    expect(v.el.shadowRoot.activeElement).to.equal(v.entry(), 'focus back on the entry');
    expect(v.seen).to.deep.equal(['Keyboard shortcuts', null]);
  });

  it('`group` names it by its label; the filter finds preferences only, and picking the section clears it', async () => {
    const v = await mk({width: 900, attrs: 'group="Keyboard shortcuts"'});
    expect(v.$('h2').textContent).to.equal('Keyboard shortcuts');
    expect(v.editor()).to.be.ok;
    const f = v.$('.filter');
    f.value = 'font';
    f.dispatchEvent(new Event('input'));
    expect(v.editor(), 'filtering shows results, not the editor').to.equal(null);
    expect(v.$$('.row .lab').map(l => l.textContent)).to.deep.equal(['Text size']);
    f.value = 'next page';
    f.dispatchEvent(new Event('input'));
    expect(v.$('.empty').textContent, 'shortcuts are the section\'s own search').to.contain('next page');
    expect(shown(v.entry()), 'the section stays in the list').to.equal(true);
    v.entry().click();
    expect(f.value).to.equal('');
    expect(v.editor()).to.be.ok;
    v.el.group = 'Reading';
    expect(v.editor()).to.equal(null);
    expect(v.$('h2').textContent).to.equal('Reading');
  });

  it('a group of the app\'s own with the same label stays that group', async () => {
    const v = await mk({width: 900});
    const off = v.u.prefs.define({id: 'sec.own', label: 'Own', group: 'Keyboard shortcuts', type: 'toggle', default: false});
    await until(() => v.$('.grp[data-g="Keyboard shortcuts"]'));
    v.el.group = 'Keyboard shortcuts';
    expect(v.editor()).to.equal(null);
    expect(v.$$('.row .lab').map(l => l.textContent)).to.deep.equal(['Own']);
    v.entry().click();
    expect(v.editor()).to.be.ok;
    off();
  });

  it('RTL: the entry\'s chevron and Back are mirrored and the editor reads right to left', async () => {
    const v = await mk({width: 340, dir: 'rtl'});
    const scale = x => getComputedStyle(x).scale;
    expect(scale(v.entry().querySelector('.chev'))).to.equal('-1 1');
    v.entry().click();
    expect(scale(v.$('.back>x3-icon'))).to.equal('-1 1');
    const ed = v.editor();
    await ed.ready;
    expect(getComputedStyle(ed).direction).to.equal('rtl');
    const field = ed.shadowRoot.querySelector('input.f').getBoundingClientRect(), icon = ed.shadowRoot.querySelector('.si').getBoundingClientRect();
    expect(icon.left, 'the search icon on the start (right) side').to.be.above(field.left + field.width / 2);
  });
});

describe('preferences: two scroll areas when wide (P5.116)', () => {
  // its own page (an iframe): `bounded` gives the screen the viewport's block size (a shell's main), `dialog` a dialog's,
  // `page` leaves it in a document that scrolls; a long group, a long shortcuts list and, with `groups`, a long list of groups
  const mk = async ({host = 'bounded', dir = 'ltr', groups = 3, width = 1000, height = 600} = {}) => {
    const f = document.body.appendChild(document.createElement('iframe'));
    els.push(f);
    f.style.cssText = `inline-size:${width}px;block-size:${height}px;border:0;display:block`;
    await new Promise(r => { if (f.contentDocument.readyState === 'complete') r(); else f.addEventListener('load', r, {once: true}); });
    const doc = f.contentDocument, u = install(doc);
    offs.push(() => u.dispose());
    (await import('../../src/compositions/keymap/index.js')).install(u);
    doc.body.dispatchEvent(new KeyboardEvent('keydown', {key: 'Tab', bubbles: true, composed: true})); // the section is offered on any pointer
    for (let i = 0; i < 40; i++) u.bindings.bind({id: `two.c${i}`, keys: `Alt+Shift+${String.fromCharCode(65 + (i % 26))} ${i}`, label: `Command ${i}`, group: 'Reading', run() {}});
    const defs = [];
    for (let i = 0; i < 30; i++) defs.push({id: `two.t${i}`, label: `Option ${i}`, group: 'Long', type: 'toggle', default: false});
    for (let g = 1; g < groups; g++) defs.push({id: `two.g${g}`, label: `Setting ${g}`, group: `Group ${g}`, type: 'toggle', default: false});
    u.prefs.define(defs);
    doc.documentElement.dir = dir;
    doc.body.style.margin = '0';
    doc.body.innerHTML = host === 'bounded' ? '<main style="display:flex;flex-direction:column;block-size:100dvh"><x3-preferences style="flex:1;min-block-size:0"></x3-preferences></main>'
      : host === 'dialog' ? '<dialog style="block-size:30rem;inline-size:50rem;max-inline-size:none;padding:16px"><x3-preferences style="block-size:100%"></x3-preferences></dialog>'
        : '<h1 style="margin:0;block-size:120px">Settings</h1><x3-preferences></x3-preferences><footer style="block-size:400px"></footer>';
    if (host === 'dialog') doc.querySelector('dialog').showModal();
    const el = doc.querySelector('x3-preferences');
    await el.ready;
    await Promise.all(doc.getAnimations().filter(a => a.effect?.target?.localName === 'dialog').map(a => a.finished)); // the dialog's entrance
    f.contentWindow.focus();
    const $ = s => el.shadowRoot.querySelector(s), $$ = s => [...el.shadowRoot.querySelectorAll(s)];
    const rect = s => { const b = (typeof s === 'string' ? $(s) : s).getBoundingClientRect(); return {x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height)}; };
    const open = async g => { el.group = g; await frame(); await frame(); if (g === 'Keyboard shortcuts') { await $('.pane x3-keymap-editor').ready; await until(() => $('.pane').scrollHeight > 1000); } };
    const scroller = doc.scrollingElement;
    const inside = (n, box) => { const b = n.getBoundingClientRect(), o = box.getBoundingClientRect(); return b.top >= o.top - 1 && b.bottom <= o.bottom + 1; };
    const onScreen = n => { const b = n.getBoundingClientRect(); return b.top >= -1 && b.bottom <= f.contentWindow.innerHeight + 1; };
    return {f, doc, u, el, $, $$, rect, open, scroller, inside, onScreen};
  };
  const deep = root => { let a = root.activeElement; while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement; return a; };
  const wheel = async (v, n, dy) => { const fb = v.f.getBoundingClientRect(), b = n.getBoundingClientRect(); await executeServerCommand('mouse', {type: 'wheel', x: Math.round(fb.x + b.x + b.width / 2), y: Math.round(fb.y + Math.max(b.y, 0) + 100), dy}); };
  // a key's scroll may start late (a busy machine) and then animate: wait for it to start, then for it to stop
  const settle = async (n, from) => { await until(() => n.scrollTop !== from); let a; do { a = n.scrollTop; await sleep(80); } while (a !== n.scrollTop); };

  for (const host of ['bounded', 'dialog']) {
    it(`${host}: the pane scrolls inside the element; the list and the filter stay where they are, and the page does not move`, async () => {
      const v = await mk({host});
      await v.open('Keyboard shortcuts');
      await frame(); // a scroll timeline takes effect on the next frame
      const pane = v.$('.pane'), nav = v.$('nav'), cs = getComputedStyle(pane);
      expect(cs.overflowY).to.equal('auto');
      if (CSS.supports('animation-timeline: scroll()')) expect(cs.overscrollBehaviorY).to.equal('contain', 'a pane with something to scroll keeps its overscroll');
      expect(pane.scrollHeight).to.be.greaterThan(pane.clientHeight + 200, 'the shortcuts are longer than the pane');
      expect(v.rect(v.el).h).to.be.at.most(v.f.contentWindow.innerHeight, 'the element keeps its given size');
      const before = {nav: v.rect(nav), filter: v.rect('.flab')};
      pane.scrollTop = 600;
      await frame();
      expect(pane.scrollTop).to.be.greaterThan(500);
      expect(v.rect(nav)).to.deep.equal(before.nav, 'the list is not moved by the pane');
      expect(v.rect('.flab')).to.deep.equal(before.filter, 'the filter stays');
      expect(v.scroller.scrollTop).to.equal(0);
      await wheel(v, pane, 300); // a real wheel over the pane scrolls the pane only
      await until(() => pane.scrollTop > 700);
      expect(pane.scrollTop).to.be.greaterThan(700);
      expect(v.rect(nav)).to.deep.equal(before.nav);
      expect(v.scroller.scrollTop).to.equal(0);
    });
  }

  it('bounded: a long list of groups scrolls on its own; the pane does not move', async () => {
    const v = await mk({groups: 60});
    await v.open('Long');
    const pane = v.$('.pane'), nav = v.$('nav');
    expect(nav.scrollHeight).to.be.greaterThan(nav.clientHeight + 200);
    pane.scrollTop = 200;
    const before = v.rect(pane);
    nav.scrollTop = 400;
    await frame();
    expect(nav.scrollTop).to.be.greaterThan(300);
    expect(pane.scrollTop).to.equal(200);
    expect(v.rect(pane)).to.deep.equal(before);
    expect(v.scroller.scrollTop).to.equal(0);
  });

  it('bounded: Tab into a far row scrolls the pane to it; Page Down scrolls the focused area; another group starts at its top', async () => {
    const v = await mk({groups: 60});
    await v.open('Long');
    const pane = v.$('.pane'), nav = v.$('nav'), sw = v.$$('.row [role=switch]');
    const at = v.rect(nav);
    sw[24].focus();
    await sendKeys({press: 'Tab'}); // past Reset (hidden) to the next row's switch
    const now = deep(v.doc);
    expect(now).to.equal(sw[25]);
    await frame();
    expect(pane.scrollTop).to.be.greaterThan(0);
    expect(v.inside(now, pane), 'the focused row is inside the pane\'s scrollport').to.equal(true);
    expect(v.rect(nav)).to.deep.equal(at);
    expect(v.scroller.scrollTop).to.equal(0);
    sw[0].focus();
    pane.scrollTop = 0;
    await sendKeys({press: 'PageDown'});
    await settle(pane, 0);
    expect(pane.scrollTop, 'Page Down in the pane').to.be.greaterThan(100);
    expect(nav.scrollTop).to.equal(0);
    v.$('.grp').focus();
    await sendKeys({press: 'PageDown'});
    await settle(nav, 0);
    expect(nav.scrollTop, 'Page Down in the list').to.be.greaterThan(100);
    expect(v.scroller.scrollTop).to.equal(0);
    // a group picked from the list (the filter cleared) shows from its top
    const input = v.$('.filter');
    input.value = 'option';
    input.dispatchEvent(new Event('input'));
    await frame();
    expect(pane.scrollTop, 'the filter\'s results start at the top').to.equal(0);
    pane.scrollTop = 300;
    v.$$('.grp').find(b => 'keys' in b.dataset).click();
    await v.$('.pane x3-keymap-editor').ready;
    await frame();
    expect(input.value).to.equal('');
    expect(pane.scrollTop).to.equal(0);
  });

  it('bounded: the shortcuts list\'s far row takes focus inside the pane', async () => {
    const v = await mk();
    await v.open('Keyboard shortcuts');
    const pane = v.$('.pane'), ed = v.$('.pane x3-keymap-editor');
    const far = [...ed.shadowRoot.querySelectorAll('button')].at(-1);
    far.focus();
    await frame();
    expect(deep(v.doc)).to.equal(far);
    expect(pane.scrollTop).to.be.greaterThan(500);
    expect(v.inside(far, pane)).to.equal(true);
    expect(v.scroller.scrollTop).to.equal(0);
  });

  it('page: the list sticks under the top while the page scrolls; the pane scrolls with the page and is no scroll area of its own', async () => {
    const v = await mk({host: 'page'});
    await v.open('Keyboard shortcuts');
    const pane = v.$('.pane'), nav = v.$('nav');
    expect(pane.scrollHeight).to.be.at.most(pane.clientHeight + 1, 'nothing to scroll inside the pane');
    for (const n of [pane, nav]) expect(getComputedStyle(n).overscrollBehaviorY).to.equal('auto', 'what fits passes the wheel on');
    expect(v.scroller.scrollHeight).to.be.greaterThan(v.f.contentWindow.innerHeight + 600);
    v.scroller.scrollTop = 500;
    await frame();
    const top = v.rect(nav).y, inset = parseFloat(getComputedStyle(nav).insetBlockStart);
    expect(top).to.equal(Math.round(inset), 'stuck at its inset');
    v.scroller.scrollTop = 900;
    await frame();
    expect(v.rect(nav).y).to.equal(top);
    await wheel(v, pane, 200); // a wheel over the pane scrolls the page

    await until(() => v.scroller.scrollTop > 1000);
    expect(v.scroller.scrollTop).to.be.greaterThan(1000);
    expect(v.rect(nav).y).to.equal(top);
    // Page Down with focus in the pane scrolls the page
    const far0 = v.$('.pane x3-keymap-editor').shadowRoot.querySelector('button');
    v.scroller.scrollTop = 0;
    far0.focus({preventScroll: true});
    await sendKeys({press: 'PageDown'});
    await settle(v.scroller, 0);
    expect(v.scroller.scrollTop, 'Page Down').to.be.greaterThan(200);
    // a far row of the shortcuts takes focus: the page scrolls to it, the list stays
    v.scroller.scrollTop = 0;
    await frame();
    const far = [...v.$('.pane x3-keymap-editor').shadowRoot.querySelectorAll('button')].at(-1);
    far.focus();
    await frame();
    expect(v.scroller.scrollTop).to.be.greaterThan(500);
    expect(v.onScreen(far)).to.equal(true);
    expect(v.rect(nav).y).to.equal(top);
    // another group picked from the stuck list: its heading comes into view
    v.$('.grp[data-g="Long"]').click();
    await frame();
    expect(v.onScreen(v.$('h2'))).to.equal(true);
  });

  it('page: a list of groups taller than the viewport scrolls on its own', async () => {
    const v = await mk({host: 'page', groups: 60});
    await v.open('Long');
    const nav = v.$('nav'), h = v.f.contentWindow.innerHeight;
    expect(nav.clientHeight).to.be.lessThan(h);
    expect(nav.scrollHeight).to.be.greaterThan(nav.clientHeight + 200);
    v.scroller.scrollTop = 300;
    nav.scrollTop = 500;
    await frame();
    expect(nav.scrollTop).to.be.greaterThan(400);
    expect(v.scroller.scrollTop).to.equal(300);
    const b = nav.getBoundingClientRect();
    expect(b.bottom).to.be.at.most(h, 'the whole list is on screen');
    // Tab to a far group scrolls the list, not the page
    nav.scrollTop = 0;
    const g = v.$$('.grp')[50];
    g.focus();
    await frame();
    expect(v.inside(g, nav)).to.equal(true);
    expect(v.scroller.scrollTop).to.equal(300);
  });

  for (const host of ['bounded', 'page']) {
    it(`${host}, right to left: the list is on the right, keeps its place while the pane scrolls`, async () => {
      const v = await mk({host, dir: 'rtl'});
      await v.open('Keyboard shortcuts');
      const nav = v.$('nav'), pane = v.$('.pane');
      expect(v.rect(nav).x).to.be.greaterThan(v.rect(pane).x);
      const before = v.rect(nav);
      if (host === 'bounded') pane.scrollTop = 600; else v.scroller.scrollTop = 600;
      await frame();
      const after = v.rect(nav);
      expect(after.x).to.equal(before.x);
      if (host === 'bounded') expect(after).to.deep.equal(before);
      else expect(after.y).to.equal(Math.round(parseFloat(getComputedStyle(nav).insetBlockStart)));
    });
  }

  it('bounded, 200% text and forced colours: still two scroll areas, and Tab reaches a far row inside the pane', async () => {
    await executeServerCommand('media', {forcedColors: 'active'});
    try {
      const v = await mk({width: 1400, height: 700});
      v.doc.documentElement.style.fontSize = '200%';
      await frame(); await frame();
      await v.open('Long');
      const pane = v.$('.pane'), nav = v.$('nav');
      expect(getComputedStyle(pane).overflowY, 'still wide at 1400 px with 32 px text').to.equal('auto');
      expect(pane.scrollHeight).to.be.greaterThan(pane.clientHeight);
      const at = v.rect(nav), sw = v.$$('.row [role=switch]');
      sw[20].focus();
      await sendKeys({press: 'Tab'});
      await frame();
      expect(deep(v.doc)).to.equal(sw[21]);
      expect(v.inside(sw[21], pane)).to.equal(true);
      expect(v.rect(nav)).to.deep.equal(at);
      expect(v.scroller.scrollTop).to.equal(0);
      expect(v.rect(v.el).h).to.be.at.most(700);
    } finally { await executeServerCommand('media', {forcedColors: 'none'}); }
  });

  it('narrow: the drill-in layout keeps one scroll (the list and the pane are no scroll areas)', async () => {
    const v = await mk({width: 400});
    for (const s of ['nav', '.pane']) expect(getComputedStyle(v.$(s)).overflowY).to.equal('visible');
    expect(getComputedStyle(v.$('nav')).position).to.equal('static');
  });
});

describe('preferences in search', () => {
  let search;
  before(() => { search = installSearch(ui); });
  after(() => search.dispose()); // the screen's own filter is hidden while app search is installed
  const rowsOf = p => [...p.list.querySelectorAll('.row')];
  const goOf = row => row.nextElementSibling?.matches('button.act') ? row.nextElementSibling : null; // the link button: the option's next sibling
  const type = (p, text) => { p.input.value = text; p.input.dispatchEvent(new InputEvent('input', {bubbles: true, composed: true})); };
  const key = (p, k, init = {}) => p.input.dispatchEvent(new KeyboardEvent('keydown', {key: k, bubbles: true, composed: true, cancelable: true, ...init}));
  const mk = () => { const p = search.pick({commands: true, presentation: 'dialog'}); offs.push(() => p.dispose()); p.open(); return p; };

  it('finds a preference by keyword, changes it in the same field, and shows it once (not again as a command)', async () => {
    define([
      {id: 'reader.size', label: 'Text size', group: 'Reading', type: 'choice', options: SIZES, default: 'm', keywords: ['font']},
      {id: 'reader.justify', label: 'Justify text', group: 'Reading', type: 'toggle', default: false},
    ]);
    expect(ui.commands.has('reader.size')).to.equal(false, 'a preference is not a command');
    const p = mk();
    type(p, 'font');
    await until(() => rowsOf(p).length);
    const rows = rowsOf(p);
    expect(rows.map(r => r.querySelector('.t').textContent)).to.deep.equal(['Text size']);
    const sel = rows[0].closest('.line').querySelector('.ctl x3-select'); // the live control sits beside the option
    expect(sel, 'the preference is changed right in the results').to.be.ok;
    await until(() => sel.shadowRoot);
    expect(sel.selectedOption?.label ?? sel.textContent).to.contain('Medium');
    expect(rows[0].querySelector('.end').textContent).to.not.contain('Medium', 'the value is the control\'s, not repeated');
    key(p, 'Enter');
    await until(() => !p.list.textContent.includes('Text size') || rowsOf(p).some(r => r.textContent.includes('Large')));
    expect(rowsOf(p).map(r => r.querySelector('.t').textContent)).to.deep.equal(['Small', 'Medium', 'Large'], 'asked in the same field');
    expect(rowsOf(p).find(r => r.getAttribute('aria-selected') === 'true').querySelector('.t').textContent).to.equal('Medium', 'the step starts on the current value');
    key(p, 'ArrowDown');
    key(p, 'Enter');
    await until(() => prefs.cell('reader.size').getValue() === 'l');
    expect(prefs.cell('reader.size').getValue()).to.equal('l');
    p.open();
    type(p, 'justify');
    await until(() => rowsOf(p).length);
    expect(rowsOf(p).length).to.equal(1, 'the toggle shows once, in Preferences');
    key(p, 'Enter');
    await until(() => prefs.cell('reader.justify').getValue() === true);
    expect(p.isOpen).to.equal(true, 'a toggle stays open');
    await until(() => rowsOf(p)[0]?.getAttribute('aria-checked') === 'true');
    expect(rowsOf(p)[0].getAttribute('aria-checked')).to.equal('true', 'and repaints in place');
  });

  it('preferences keep their live control in their own section; commands run and never show a control', async () => {
    define([{id: 'view.contrast', label: 'High contrast', group: 'View', type: 'toggle', default: false}]);
    const ran = [];
    offs.push(ui.commands.register({name: 'view.check', label: 'Check contrast', group: 'View', run: () => ran.push('check')}));
    const p = mk();
    type(p, 'contrast');
    expect(await until(() => rowsOf(p).some(r => r.textContent.includes('High contrast')) && rowsOf(p).some(r => r.textContent.includes('Check contrast'))), `both found: ${rowsOf(p).map(r => r.textContent).join(' | ')}`).to.equal(true);
    const line = t => rowsOf(p).find(r => r.querySelector('.t')?.textContent === t).closest('.line');
    expect(line('High contrast').querySelector('.ctl [role=switch]'), 'the preference: its switch').to.be.ok;
    for (const r of rowsOf(p).filter(x => x.querySelector('.t')?.textContent === 'Check contrast')) {
      expect(r.closest('.line')?.querySelector('.ctl') ?? null, 'a command: no control').to.equal(null);
      expect(r.querySelector('.sw')).to.equal(null);
      expect(r.hasAttribute('aria-checked')).to.equal(false);
    }
    const heads = [...p.list.querySelectorAll('.hd')].map(h => h.firstChild.textContent).join('|');
    expect(heads).to.contain('Preferences');
    expect(heads).to.contain('Commands');
    line('High contrast').querySelector('.ctl [role=switch]').click();
    expect(await until(() => prefs.cell('view.contrast').getValue() === true)).to.equal(true);
    expect(ran).to.deep.equal([]);
  });

  it('a linked preference has a secondary action: the button beside its option and Mod+Enter open it where the app keeps it', async () => {
    const ran = [];
    offs.push(ui.commands.register({name: 'app.preferences', label: 'Open preferences', listed: false, run: a => ran.push(a)}));
    define([
      {id: 'reader.night', label: 'Night mode', group: 'Reading', type: 'toggle', default: false, link: {command: 'app.preferences', args: {id: 'reader.night'}}},
      {id: 'reader.font', label: 'Night font', group: 'Reading', type: 'text', default: 'Serif'},
    ]);
    const p = mk();
    type(p, 'night');
    await until(() => rowsOf(p).length === 2);
    const [night, font] = rowsOf(p);
    const go = goOf(night);
    expect(go.getAttribute('aria-label')).to.equal('Open Night mode in Preferences');
    expect(go.querySelector('x3-icon').getAttribute('key')).to.equal('go-to');
    expect(goOf(font)).to.equal(null, 'no link: no affordance');
    expect(p.input.getAttribute('aria-description')).to.contain('opens the highlighted preference');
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
    expect(prefs.cell('reader.font').getValue()).to.equal('Sans', 'a text preference is typed in the same field');
  });

  it('real input: a tap on a linked toggle\'s label flips it and stays; only the button opens the app\'s preferences', async () => {
    const ran = [];
    offs.push(ui.commands.register({name: 'app.preferences', label: 'Open preferences', listed: false, run: a => ran.push(a)}));
    define([{id: 'reader.night', label: 'Night mode', group: 'Reading', type: 'toggle', default: false, link: {command: 'app.preferences', args: {id: 'reader.night'}}}]);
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
    const p = mk();
    type(p, 'night');
    await until(() => rowsOf(p).length === 2);
    const [linked, plain] = rowsOf(p);
    const go = goOf(linked);
    expect(go.localName, 'a button').to.equal('button');
    expect(go.getAttribute('aria-label')).to.equal('Open Night two in Preferences');
    expect(go.hasAttribute('aria-hidden'), 'seen by assistive tech').to.equal(false);
    expect(linked.contains(go), 'not inside the option').to.equal(false);
    expect(linked.querySelector('button,a,[tabindex]'), 'the option holds nothing interactive').to.equal(null);
    expect(go.previousElementSibling, 'a sibling right after the option').to.equal(linked);
    expect(linked.parentElement.getAttribute('role'), 'a presentational line, so the listbox owns options and groups').to.equal('presentation');
    expect(go.tabIndex, 'Tab from the field skips it (Mod+Enter and → are the keyboard route)').to.equal(-1);
    expect(linked.getAttribute('aria-description')).to.equal('Has a preferences page');
    expect(plain.hasAttribute('aria-description'), 'unlinked rows say nothing').to.equal(false);
    expect(goOf(plain)).to.equal(null);
    expect(p.input.getAttribute('aria-description')).to.contain('opens the highlighted preference');
    for (const o of p.list.querySelectorAll('[role=option]')) expect(o.querySelector('button'), 'no interactive descendant of an option').to.equal(null);
  });

  it('the link button is reachable by touch: its box is on top at its centre and at least 24px square', async () => {
    define([{id: 'reader.night3', label: 'Night three', group: 'Reading', type: 'toggle', default: false, link: '#night'}]);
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

describe('preferences: round-1 trial fixes', () => {
  it('a "#…" link-out navigates inside an iframe document instead of loading the embedding page', async () => {
    const f = document.body.appendChild(document.createElement('iframe'));
    els.push(f);
    const u = install(f.contentDocument);
    u.prefs.define([{id: 'x.size', label: 'Size', group: 'G', type: 'text', default: 'a', link: '#preferences/size'}]);
    expect(f.contentWindow.location.href).to.equal('about:blank');
    expect(u.prefs.open('x.size')).to.equal(true);
    await sleep(50);
    expect(f.contentWindow.location.hash).to.equal('#preferences/size');
    expect(f.contentWindow.location.href, 'still its own document').to.match(/^about:blank#/);
    expect(location.hash, 'the parent did not move').to.not.equal('#preferences/size');
  });

  it('RTL: the group chevrons and the Back arrow are mirrored', async () => {
    define([{id: 'rt.size', label: 'Size', group: 'Reading', type: 'toggle', default: false, link: '#preferences/size'}]);
    const host = put(document.createElement('div'));
    host.dir = 'rtl';
    host.style.inlineSize = '320px';
    host.innerHTML = '<x3-preferences></x3-preferences>';
    const el = host.firstChild;
    await el.ready;
    const scale = sel => getComputedStyle(el.shadowRoot.querySelector(sel)).scale;
    expect(scale('.grp>x3-icon:last-child'), 'group chevron').to.equal('-1 1');
    [...el.shadowRoot.querySelectorAll('.grp')].find(b => b.dataset.g === 'Reading').click();
    expect(scale('.back>x3-icon'), 'Back').to.equal('-1 1');
    host.dir = 'ltr';
    expect(scale('.back>x3-icon'), 'LTR untouched').to.equal('none');
  });
});

describe('preferences: round-1 trial fixes (P5.30)', () => {
  const pageOf = async () => { // a document of its own (an iframe), the way a demo embeds an app
    const f = document.body.appendChild(document.createElement('iframe'));
    els.push(f);
    f.style.cssText = 'inline-size:900px;block-size:600px';
    await new Promise(r => { if (f.contentDocument.readyState === 'complete') r(); else f.addEventListener('load', r, {once: true}); });
    return f;
  };
  const mount = async (width, attrs = '', host = document.body) => {
    const box = host.appendChild(document.createElement('div'));
    if (host === document.body) els.push(box);
    box.style.inlineSize = `${width}px`;
    box.innerHTML = `<x3-preferences ${attrs}></x3-preferences>`;
    const el = box.firstChild;
    await el.ready;
    return {el, box, $: s => el.shadowRoot.querySelector(s), $$: s => [...el.shadowRoot.querySelectorAll(s)], row: id => el.shadowRoot.querySelector(`.row[data-id="${id}"]`)};
  };
  const confirmDialog = async () => { await sleep(40); expect(document.querySelector('dialog[open]'), 'Reset all asks nothing').to.equal(null); };
  const active = v => v.el.shadowRoot.activeElement;
  const two = () => define([
    {id: 'p.dense', label: 'Compact', group: 'Look', type: 'toggle', default: false, description: 'Tighter rows.'},
    {id: 'p.size', label: 'Text size', group: 'Look', type: 'choice', options: SIZES, default: 'm'},
    {id: 'p.name', label: 'Name', group: 'Look', type: 'text', default: 'Reader'},
  ]);

  it('a followed link never navigates the frame: prefs.open, in a document with a <base>', async () => {
    const f = await pageOf();
    f.contentDocument.head.innerHTML = '<base href="http://localhost:9/elsewhere/">';
    const u = install(f.contentDocument);
    u.prefs.define([{id: 'l.size', label: 'Size', group: 'G', type: 'toggle', default: false, link: '#preferences/size'}]);
    f.contentDocument.body.innerHTML = '<x3-preferences group="G"></x3-preferences>';
    const el = f.contentDocument.querySelector('x3-preferences');
    await el.ready;
    expect(el.shadowRoot.querySelector('.go'), 'no link control on the screen').to.equal(null);
    u.prefs.open('l.size'); // the path search and the palette use
    await sleep(80);
    expect(f.contentWindow.location.href, 'the frame stays on its own document').to.match(/^about:blank#preferences\/size$/);
    expect(f.contentWindow.location.hash).to.equal('#preferences/size');
  });

  it('per-row reset: Reset appears once the value changed (no "Changed" word), 44px on touch; focus lands on the control', async () => {
    two();
    const v = await mount(700, 'group="Look"');
    v.box.style.setProperty('--x3-hit', '44px');
    expect(v.$$('.row .chg').length, 'no "Changed" word at all').to.equal(0);
    expect(v.$$('.meta.on .reset').length).to.equal(0);
    await prefs.set('p.dense', true);
    await until(() => v.row('p.dense').querySelector('.meta.on .reset'));
    expect(v.row('p.dense').querySelector('.chg'), 'Reset says it').to.equal(null);
    expect(v.row('p.size').querySelector('.meta.on .reset'), 'only the changed row').to.equal(null);
    const reset = v.row('p.dense').querySelector('.reset');
    expect(reset.getAttribute('aria-label')).to.equal('Reset Compact');
    const rb = reset.getBoundingClientRect(), cx = rb.left + rb.width / 2; // 28px to see, 44px to hit
    expect(v.el.shadowRoot.elementFromPoint(cx, rb.top - 7), 'the touch target extends above').to.equal(reset);
    expect(v.el.shadowRoot.elementFromPoint(cx, rb.bottom + 7), 'and below').to.equal(reset);
    reset.focus();
    reset.click();
    await until(() => prefs.cell('p.dense').getValue() === false);
    await until(() => !v.row('p.dense').querySelector('.meta.on .reset'));
    expect(active(v), 'focus on the row\'s control, not body').to.equal(v.row('p.dense').querySelector('[role=switch]'));
    await sleep(60);
    expect(prefs.cell('p.dense').getValue(), 'the click did not also reach the row (which would flip the switch back)').to.equal(false);
    expect(prefs.changed('p.dense')).to.equal(false);
  });

  it('Reset all: resets at once with no question, Undo inline restores, focus is never lost (shell trial: undo over confirm)', async () => {
    two();
    await prefs.set('p.dense', true); await prefs.set('p.size', 'l');
    const v = await mount(700, 'group="Look"');
    const all = () => v.$('[data-f=all]');
    await until(all);
    all().click();
    await confirmDialog();
    await until(() => prefs.cell('p.size').getValue() === 'm');
    expect(prefs.cell('p.dense').getValue()).to.equal(false);
    expect(all(), 'nothing left to reset').to.equal(null);
    const undo = v.$('[data-f=undo]');
    expect(undo.textContent).to.equal('Undo reset');
    expect(v.el.shadowRoot.activeElement, 'focus on Undo').to.equal(undo);
    expect(v.$('.live').textContent).to.equal('All preferences reset');
    undo.click();
    await until(() => prefs.cell('p.size').getValue() === 'l');
    expect(prefs.cell('p.dense').getValue()).to.equal(true);
    expect(v.$('[data-f=undo]')).to.equal(null);
    expect(v.el.shadowRoot.activeElement, 'focus on a control after Undo').to.not.equal(null);
    // the next edit ends an inline Undo
    all().click(); await confirmDialog();
    await until(() => v.$('[data-f=undo]'));
    await prefs.set('p.name', 'Zed');
    await until(() => !v.$('[data-f=undo]'));
  });

  it('Reset all with a toast driver offers Undo there, not inline', async () => {
    const f = await pageOf(), u = install(f.contentDocument), p = u.prefs;
    const toast = (await import('../../src/compositions/toast/index.js')).install(u); // <x3-preferences> finds it itself
    const shown = [];
    toast.show = (m, o) => shown.push([m, o]);
    p.define({id: 'p.dense', label: 'Compact', group: 'Look', type: 'toggle', default: false});
    await p.set('p.dense', true);
    f.contentDocument.body.innerHTML = '<x3-preferences group="Look"></x3-preferences>';
    const el = f.contentDocument.querySelector('x3-preferences');
    await el.ready;
    const $ = q => el.shadowRoot.querySelector(q), doc = f.contentDocument;
    await until(() => $('[data-f=all]'));
    $('[data-f=all]').click();
    await until(() => shown.length);
    expect(doc.querySelector('dialog[open]'), 'no confirmation').to.equal(null);
    expect($('[data-f=undo]'), 'no inline Undo').to.equal(null);
    expect(shown[0][0]).to.equal('All preferences reset');
    expect(p.cell('p.dense').getValue()).to.equal(false);
    await shown[0][1].undo();
    expect(p.cell('p.dense').getValue()).to.equal(true);
    u.dispose();
  });

  it('rows share one grid: controls line up across rows at every width, the link icon never wraps under the label', async () => {
    define([
      {id: 'g.a', label: 'Theme with a rather long name to wrap', group: 'Look', type: 'choice', options: SIZES, default: 'm', link: '#a', description: 'A description that is also fairly long so the text column wraps at narrow widths.'},
      {id: 'g.b', label: 'Compact', group: 'Look', type: 'toggle', default: false, link: '#b'},
      {id: 'g.c', label: 'Name', group: 'Look', type: 'text', default: 'x'},
    ]);
    for (const width of [900, 700]) {
      const v = await mount(width, 'group="Look"');
      const r = id => v.row(id).querySelector('udom-special').getBoundingClientRect();
      const a = r('g.a'), b = r('g.b'), c = r('g.c');
      expect(a.width && b.width && c.width, `${width}: the control hosts are boxes`).to.be.above(0);
      expect(Math.round(a.right), `${width}: right edges line up`).to.equal(Math.round(b.right));
      expect(Math.round(c.right), `${width}: even without a link`).to.equal(Math.round(b.right));
      v.box.remove();
    }
    const n = await mount(320, 'group="Look"');
    const lab = n.row('g.a').querySelector('.lab').getBoundingClientRect(), sel = n.row('g.a').querySelector('x3-select').getBoundingClientRect();
    expect(sel.top, 'narrow: the control moves below the label').to.be.at.least(lab.bottom - 1);
  });

  it('save state is the control\'s description: describedby, aria-invalid, the screen\'s alert on failure, "Saved" announced politely once', async () => {
    const f = await pageOf(), u = install(f.contentDocument);
    let fail = null, ok = null;
    const val = cell(undefined), synced = {cell: () => val, set: (id, v) => new Promise((res, no) => { ok = () => { val.setValue(v); res(); }; fail = no; })};
    u.prefs.configure({stores: local => ({local, account: Object.assign(synced, {where: 'All your devices'})}), scope: 'local'});
    const p = u.prefs;
    p.define({id: 'a.size', label: 'Text size', group: 'R', type: 'choice', options: SIZES, default: 'm', scope: 'account', description: 'How large'});
    f.contentDocument.body.innerHTML = '<x3-preferences group="R"></x3-preferences>';
    const el = f.contentDocument.querySelector('x3-preferences');
    await el.ready;
    const root = el.shadowRoot, $ = s => root.querySelector(s), sel = $('x3-select');
    await until(() => sel.shadowRoot);
    const named = () => sel.getAttribute('aria-describedby').split(' ').map(i => root.getElementById(i)).filter(Boolean);
    expect(named().map(n => n.className), 'description, where it is kept, status, error: all present, even empty').to.deep.equal(['desc', 'where', 'hint', 'err']);
    expect(named()[1].textContent).to.equal('All your devices');
    expect($('.hint').getAttribute('role'), 'no live region per row (NVDA read them all on render)').to.equal(null);
    expect($('.err').getAttribute('role')).to.equal(null);
    sel.choose(sel.choices[0].value);
    await until(() => $('.hint').textContent === 'Saving…');
    fail(new Error('offline'));
    await until(() => $('.err').textContent.includes('offline'));
    expect(sel.getAttribute('aria-invalid')).to.equal('true');
    expect(await until(() => $('.alert').textContent === 'Text size: Not saved: offline'), 'one alert for the screen').to.equal(true);
    sel.choose(sel.choices[2].value);
    ok();
    await until(() => $('.hint').textContent === 'Saved');
    expect(await until(() => $('.live').textContent === 'Text size: Saved'), 'announced politely, once, in the screen\'s status').to.equal(true);
    expect(sel.getAttribute('aria-invalid'), 'cleared with the failure').to.equal(null);
    expect($('.err').textContent).to.equal('');
    await until(() => $('.hint').textContent === '', 4000);
    u.dispose();
  });

  it('validate() reasons: shown beside the field and announced, linked by aria-errormessage; a good value clears them', async () => {
    const out = [];
    const n = put(document.createElement('div'));
    const c = fl.control({id: 'n', type: 'number', label: 'Port', min: 1, max: 9}, {cell: cell(3), set: x => out.push(x), surface: 'row'});
    n.append(c);
    c.value = '12';
    c.dispatchEvent(new Event('change'));
    const why = n.querySelector('.x3f-reason');
    expect(why.textContent).to.equal('Enter a number from 1 to 9');
    expect(why.getAttribute('role')).to.equal('alert');
    expect(c.getAttribute('aria-invalid')).to.equal('true');
    expect(c.getAttribute('aria-errormessage')).to.equal(why.id);
    c.value = 'abc';
    c.dispatchEvent(new Event('change'));
    expect(n.querySelector('.x3f-reason').textContent, 'unparseable text still says something').to.equal('Not a valid value');
    c.value = '5';
    c.dispatchEvent(new Event('change'));
    expect(n.querySelector('.x3f-reason'), 'a good value clears it').to.equal(null);
    expect(c.getAttribute('aria-invalid')).to.equal('false');
    expect(out).to.deep.equal([5]);
    offs.push(fl.type('even', {validate: v => (v % 2 ? 'must be even' : null), parse: t => Number(t), controls: {}}));
    expect(fl.reason({id: 'e', type: 'even', label: 'E'}, '3')).to.equal('Must be even');
    expect(fl.reason({id: 'e', type: 'even', label: 'E'}, '4')).to.equal(null);
  });

  it('Escape in a built-in text control reverts a draft and is consumed; with no draft it passes on', async () => {
    const t = put(fl.control({id: 't', type: 'text', label: 'Name'}, {cell: cell('Reader'), set() {}, surface: 'row'}));
    let reached = 0;
    const seen = () => { reached++; };
    document.addEventListener('keydown', seen);
    try {
      const press = () => { const e = new KeyboardEvent('keydown', {key: 'Escape', bubbles: true, cancelable: true}); t.dispatchEvent(e); return e; };
      t.focus();
      t.value = 'zzzz';
      const e1 = press();
      expect(t.value, 'back to the stored value').to.equal('Reader');
      expect(e1.defaultPrevented && reached === 0, 'consumed: it never reached the page').to.equal(true);
      const e2 = press();
      expect(e2.defaultPrevented, 'no draft: passes on').to.equal(false);
      expect(reached).to.equal(1);
    } finally { document.removeEventListener('keydown', seen); }
  });

  it('Back and the group buttons use the theme\'s button styles; Back is 44px on touch with its whole box hit-testable, and named by what it shows', async () => {
    two();
    const v = await mount(320);
    v.box.style.setProperty('--x3-hit', '44px');
    v.$('.grp[data-g="Look"]').click();
    const back = v.$('.back'), cs = getComputedStyle(back), page = getComputedStyle(v.el);
    expect(cs.fontFamily).to.equal(page.fontFamily);
    expect(cs.fontSize, 'the system\'s control text, not the UA 13.33px').to.not.equal('13.3333px');
    expect(cs.color, 'the theme\'s colour, not the UA button colour').to.not.equal('rgb(0, 0, 0)').and.not.equal('rgb(255, 255, 255)');
    expect(back.getAttribute('aria-label'), 'named in full').to.equal('Back to Preferences');
    expect(back.textContent.trim(), 'shown short').to.equal('Preferences');
    const b = back.getBoundingClientRect();
    expect(b.height).to.be.at.least(43.9);
    for (const y of [b.top + 2, b.bottom - 2]) expect(v.el.shadowRoot.elementFromPoint(b.left + 20, y)?.closest('.back'), `hit-testable at y=${Math.round(y)}`).to.equal(back);
    v.$('.back').click();
    const grp = getComputedStyle(v.$('.grp'));
    expect(grp.fontFamily).to.equal(page.fontFamily);
    expect(grp.color).to.not.equal('rgb(0, 0, 0)');
    document.documentElement.style.fontSize = '32px';
    try { expect(parseFloat(getComputedStyle(v.$('.grp')).minBlockSize), 'rem-based: scales with the root').to.be.at.least(88); } finally { document.documentElement.style.fontSize = ''; }
  });

  it('no group is current in the narrow list view; one is once opened; the wide layout marks the open group', async () => {
    two();
    define([{id: 'q.x', label: 'X', group: 'Other', type: 'toggle', default: false}]);
    const n = await mount(320);
    expect(n.$$('.grp').map(b => b.getAttribute('aria-current')), 'list view').to.deep.equal(n.$$('.grp').map(() => null));
    n.$('.grp[data-g="Look"]').click();
    expect(n.$('.grp[data-g="Look"]').getAttribute('aria-current')).to.equal('true');
    n.$('.back').click();
    expect(n.$$('.grp').every(b => b.getAttribute('aria-current') == null), 'back to the list').to.equal(true);
    const w = await mount(900);
    expect(w.$$('.grp').filter(b => b.getAttribute('aria-current') === 'true').length, 'wide: a group is always open').to.equal(1);
    w.box.style.inlineSize = '320px';
    await until(() => w.$$('.grp').every(b => b.getAttribute('aria-current') == null));
    expect(w.$$('.grp').every(b => b.getAttribute('aria-current') == null), 'narrowing re-evaluates').to.equal(true);
  });

  it('forced colours: the group chevrons are drawn in their row\'s text colour (the current one on Highlight)', async () => {
    two();
    await executeServerCommand('media', {forcedColors: 'active'});
    try {
      const v = await mount(900, 'group="Look"');
      const cur = v.$('.grp[aria-current=true]'), icon = cur.querySelector('x3-icon:last-child');
      expect(getComputedStyle(icon).color, 'chevron matches the row text').to.equal(getComputedStyle(cur).color);
      expect(getComputedStyle(icon).color).to.not.equal(getComputedStyle(cur).backgroundColor);
    } finally { await executeServerCommand('media', {forcedColors: 'none'}); }
  });

  it('filtering announces the count (one polite status, debounced) and shows each result\'s group', async () => {
    two();
    define([{id: 'q.size', label: 'Size of margin', group: 'Other', type: 'number', default: 1}]);
    const v = await mount(900, 'group="Look"');
    const live = v.$('.live');
    expect(live.getAttribute('role')).to.equal('status');
    const f = v.$('.filter');
    for (const t of ['s', 'si', 'siz']) { f.value = t; f.dispatchEvent(new Event('input')); }
    expect(live.textContent, 'debounced: nothing yet').to.equal('');
    await until(() => live.textContent, 1500);
    expect(live.textContent).to.equal('Preferences found: 2');
    expect(v.$$('.crumb').map(c => c.textContent).sort(), 'each result shows its group').to.deep.equal(['Look', 'Other']);
    f.value = 'zzz'; f.dispatchEvent(new Event('input'));
    await until(() => live.textContent.includes('zzz'), 1500);
    expect(live.textContent).to.equal('No preferences match “zzz”');
  });

  it('a slider\'s aria-valuetext uses format() while arrowing; a colour row shows its hex and a visible well border', async () => {
    define([
      {id: 'z.sp', label: 'Speed', group: 'Look', type: 'range', min: 0.5, max: 3, step: 0.25, default: 1, format: v => `${v}×`},
      {id: 'z.tint', label: 'Tint', group: 'Look', type: 'color', default: '#fffdf7'},
    ]);
    const v = await mount(900, 'group="Look"');
    const r = v.row('z.sp').querySelector('input[type=range]');
    r.focus();
    await sendKeys({press: 'ArrowRight'});
    await until(() => r.getAttribute('aria-valuetext') === '1.25×');
    expect(r.getAttribute('aria-valuetext')).to.equal('1.25×');
    expect(v.row('z.tint').querySelector('.val'), 'no value echoed under the label').to.equal(null);
    const sw = v.row('z.tint').querySelector('input[type=color]'), ids = sw.getAttribute('aria-describedby').split(' ').map(i => v.el.shadowRoot.getElementById(i)).filter(Boolean);
    expect(ids.map(e => e.textContent), 'the hex is the swatch\'s description').to.include('#fffdf7');
    expect(getComputedStyle(v.row('z.tint').querySelector('input[type=color]')).borderTopColor).to.not.equal(getComputedStyle(v.$('.row')).borderBottomColor);
  });

  it('a click on a row focuses its control (a switch also flips); rows have a pointer cursor', async () => {
    two();
    const v = await mount(700, 'group="Look"');
    v.row('p.dense').querySelector('.lab').click();
    expect(prefs.cell('p.dense').getValue()).to.equal(true);
    expect(active(v), 'the switch has focus after the click').to.equal(v.row('p.dense').querySelector('[role=switch]'));
    v.row('p.name').querySelector('.lab').click();
    expect(active(v)).to.equal(v.row('p.name').querySelector('input'));
    expect(getComputedStyle(v.row('p.size')).cursor).to.equal('pointer');
  });

  it('a field being edited is scrolled above the keyboard (--x3-keyboard-inset)', async () => {
    two();
    document.documentElement.style.setProperty('--x3-keyboard-inset', '300px');
    const pad = put(document.createElement('div'));
    pad.style.cssText = `block-size:3000px;padding-block-start:${innerHeight - 90}px`;
    const v = await mount(500, 'group="Look"', pad);
    // the viewport tracker (installed by the library) rewrites the inset on every visual-viewport scroll or resize, and Firefox
    // fires those for the page scrolls below, wiping the simulated keyboard; hold it, after the tracker's own listener
    const hold = () => document.documentElement.style.setProperty('--x3-keyboard-inset', '300px');
    window.visualViewport.addEventListener('scroll', hold);
    window.visualViewport.addEventListener('resize', hold);
    try {
      const input = v.row('p.name').querySelector('input');
      scrollTo(0, 0);
      await frame();
      hold();
      expect(input.getBoundingClientRect().bottom, 'starts under the keyboard').to.be.above(innerHeight - 300);
      input.focus();
      await until(() => input.getBoundingClientRect().bottom <= innerHeight - 300 + 1);
      expect(input.getBoundingClientRect().bottom).to.be.at.most(innerHeight - 300 + 1);
    } finally { window.visualViewport.removeEventListener('scroll', hold); window.visualViewport.removeEventListener('resize', hold); document.documentElement.style.removeProperty('--x3-keyboard-inset'); scrollTo(0, 0); }
  });

  it('scope routes a preference to its store: a session scope (memoryStore) says where in the screen, keeps nothing on the device, and resets', async () => {
    const f = await pageOf(), session = memoryStore({where: 'Until you close this page'});
    const u = install(f.contentDocument, {app: 'scoped', prefs: {stores: local => ({local, session}), scope: 'local'}}), p = u.prefs;
    p.define([
      {id: 's.offline', label: 'Work offline', group: 'S', type: 'toggle', default: false, scope: 'session'},
      {id: 's.dense', label: 'Compact', group: 'S', type: 'toggle', default: false},
    ]);
    expect([p.field('s.offline').scope, p.field('s.dense').scope]).to.deep.equal(['session', 'local']);
    expect(p.storeOf('s.offline')).to.equal(session);
    f.contentDocument.body.innerHTML = '<x3-preferences group="S"></x3-preferences>';
    const el = f.contentDocument.querySelector('x3-preferences');
    await el.ready;
    const $ = q => el.shadowRoot.querySelector(q);
    expect($('.row[data-id="s.offline"] .where').textContent, 'the store\'s own words').to.equal('Until you close this page');
    expect($('.row[data-id="s.dense"] .where'), 'the default scope says nothing').to.equal(null);
    $('.row[data-id="s.offline"] [role=switch]').click();
    await until(() => p.cell('s.offline').getValue() === true);
    expect(session.cell('s.offline').getValue()).to.equal(true);
    expect(f.contentWindow.localStorage.getItem('x3:v1:app:scoped:preferences:s.offline'), 'nothing on the device').to.equal(null);
    await until(() => !!$('.row[data-id="s.offline"] .reset'));
    $('.row[data-id="s.offline"] .reset').click();
    await until(() => p.cell('s.offline').getValue() === false);
    expect(session.cell('s.offline').getValue(), 'reset clears it from its store').to.equal(undefined);
    expect(() => p.define({id: 's.x', label: 'X', type: 'toggle', default: false, scope: 'workspace'})).to.throw(TypeError, /scope "workspace" has no store/);
    u.dispose(); // Reset put focus on the switch: its tooltip timer must not outlive the frame
  });

  it('ui.prefs.configure after preferences are defined: values re-read from the new store, an unscoped one follows the new default scope, the screen says where', async () => {
    const f = await pageOf(), u = install(f.contentDocument, {app: 'late'}), p = u.prefs;
    const local = p.stores.local;
    expect(Object.keys(p.stores), 'one local store to start').to.deep.equal(['local']);
    expect(p.scope).to.equal('local');
    p.define([
      {id: 'c.on', label: 'On', group: 'C', type: 'toggle', default: false},
      {id: 'c.off', label: 'Off', group: 'C', type: 'toggle', default: false},
      {id: 'c.dev', label: 'Device', group: 'C', type: 'toggle', default: false, scope: 'local'},
    ]);
    await p.set('c.on', true);
    expect(f.contentWindow.localStorage.getItem('x3:v1:app:late:preferences:c.on')).to.equal('true');
    f.contentDocument.body.innerHTML = '<x3-preferences group="C"></x3-preferences>';
    const el = f.contentDocument.querySelector('x3-preferences');
    await el.ready;
    const $ = q => el.shadowRoot.querySelector(q), checked = id => $(`.row[data-id="${id}"] [role=switch]`).getAttribute('aria-checked');
    expect(checked('c.on')).to.equal('true');
    const account = memoryStore({where: 'All your devices'});
    account.set('c.off', true); // a value already in the new store
    const seen = [];
    const off = p.cell('c.off').onDirty(() => seen.push(p.cell('c.off').getValue()));
    p.configure({stores: l => ({local: l, account}), scope: 'account'});
    expect(p.stores.local, 'the function form is given the built-in local store').to.equal(local);
    expect(p.scope).to.equal('account');
    expect([p.field('c.on').scope, p.field('c.off').scope, p.field('c.dev').scope], 'unscoped ones follow the default; a named scope stays').to.deep.equal(['account', 'account', 'local']);
    expect(p.storeOf('c.on')).to.equal(account);
    expect(p.cell('c.on').getValue(), 'read from the new store (nothing there: the default)').to.equal(false);
    expect(p.cell('c.off').getValue(), 'the new store\'s value').to.equal(true);
    expect(seen, 'the cell told its listeners').to.include(true);
    off();
    expect(await until(() => checked('c.on') === 'false' && checked('c.off') === 'true'), 'the screen follows').to.equal(true);
    expect($('.row[data-id="c.on"] .where'), 'the default scope says nothing').to.equal(null);
    await p.set('c.on', true);
    expect(account.cell('c.on').getValue(), 'a write goes to the new store').to.equal(true);
    p.define({id: 'c.sync', label: 'Synced', group: 'C', type: 'toggle', default: false, scope: 'account'});
    p.configure({scope: 'local'}); // the default moves back: unscoped ones follow it, c.sync keeps its store
    expect([p.field('c.on').scope, p.field('c.sync').scope]).to.deep.equal(['local', 'account']);
    expect(p.cell('c.on').getValue(), 'the device value again').to.equal(true);
    expect(p.cell('c.off').getValue(), 'nothing on the device: the default').to.equal(false);
    expect(await until(() => $('.row[data-id="c.sync"] .where')?.textContent === 'All your devices'), 'a store\'s `where` shows in the screen').to.equal(true);
    expect($('.row[data-id="c.on"] .where')).to.equal(null);
    expect(() => p.configure({scope: 'workspace'})).to.throw(TypeError, /default scope "workspace" has no store/);
    u.dispose();
  });
});

describe('preferences and fields demos', () => {
  const run = async demo => {
    const ps = [], host = document.body.appendChild(document.createElement('div')), ac = new AbortController();
    els.push(host);
    demo({property: () => ({subscribe: fn => { fn(undefined); return {unsubscribe() {}}; }}), panel: (n, fn) => ps.push(fn)});
    const c = host.appendChild(document.createElement('div'));
    ps[0](c, ac.signal);
    return {c, host, stop: () => ac.abort()};
  };
  afterEach(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('x3-demo:')) localStorage.removeItem(k); });

  it('the preferences demo covers every type with descriptions, and its synced store survives a reload', async () => {
    const mountOnce = async () => {
      const m = await run(preferencesDemo), f = m.c.querySelector('iframe');
      await until(() => f.contentDocument.querySelector('x3-preferences')?.shadowRoot?.querySelector('.grp'), 4000);
      return {...m, f, el: f.contentDocument.querySelector('x3-preferences')};
    };
    const a = await mountOnce();
    const types = new Set();
    for (const g of ['Reading', 'Appearance']) {
      a.el.group = g;
      await until(() => a.el.shadowRoot.querySelector('h2')?.textContent === g);
      for (const r of a.el.shadowRoot.querySelectorAll('.row')) {
        types.add(r.querySelector('input[type=range]') ? 'range' : r.querySelector('input[type=number]') ? 'number' : r.querySelector('input[type=text]') ? 'text' : r.querySelector('input[type=color]') ? 'color' : r.querySelector('[role=switch]') ? 'toggle' : r.querySelector('x3-select') ? 'choice' : '?');
        expect(r.querySelector('.desc'), `${r.dataset.id} has a description`).to.not.equal(null);
      }
    }
    expect([...types].sort()).to.deep.equal(['choice', 'color', 'number', 'range', 'text', 'toggle']);
    a.el.group = 'Reading';
    await until(() => a.el.shadowRoot.querySelector('.row[data-id=justify] [role=switch]'));
    a.el.shadowRoot.querySelector('.row[data-id=justify] [role=switch]').click();
    await until(() => localStorage.getItem('x3-demo:pretend-server:justify') === 'true', 3000);
    a.stop();
    a.host.remove();
    const b = await mountOnce();
    b.el.group = 'Reading';
    await until(() => b.el.shadowRoot.querySelector('.row[data-id=justify] [role=switch]'));
    expect(b.el.shadowRoot.querySelector('.row[data-id=justify] [role=switch]').getAttribute('aria-checked'), 'All your devices: still on after a reload').to.equal('true');
    b.stop();
  });

  it('the fields demo shows all types; its one option (a resolver rule and an override) remakes the controls', async () => {
    const m = await run(fieldsDemo);
    const root = m.c, labels = [...root.querySelectorAll('span')].map(s => s.textContent);
    for (const l of ['Stop after', 'Speed', 'Fade out', 'When it stops', 'Title', 'Retries', 'Tint']) expect(labels, l).to.include(l);
    await until(() => root.querySelector('x3-select')?.shadowRoot);
    expect(root.querySelector('x3-select'), 'an x3-select by default').to.not.equal(null);
    const option = root.querySelector('label input[type=checkbox]');
    option.click();
    expect(root.querySelector('[role=group][aria-label="When it stops"] button'), 'the panel presentation draws buttons').to.not.equal(null);
    expect(root.querySelector('x3-select'), 'the select is gone').to.equal(null);
    option.click();
    expect(root.querySelector('x3-select')).to.not.equal(null);
    const retries = root.querySelector('input[type=number]');
    retries.value = '12'; retries.dispatchEvent(new Event('change'));
    expect(root.querySelector('.x3f-reason')?.textContent).to.equal('Enter a number from 1 to 9');
    m.stop();
  });

  it('the fields demo wraps labels at word boundaries at 320 (a label never breaks mid-word)', async () => {
    const m = await run(fieldsDemo);
    m.host.style.inlineSize = '320px';
    await sleep(50);
    for (const t of ['Stop after', 'Speed', 'Fade out', 'When it stops']) {
      const l = [...m.c.querySelectorAll('span')].find(s => s.textContent === t), one = document.createElement('span');
      const longest = t.split(' ').sort((x, y) => y.length - x.length)[0];
      one.textContent = longest;
      one.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap;font:inherit';
      l.append(one);
      const w = one.getBoundingClientRect().width;
      one.remove();
      expect(l.getBoundingClientRect().width, `${t}: wide enough for its longest word`).to.be.at.least(w - 1);
      expect(l.getBoundingClientRect().height, `${t}: at most two lines`).to.be.below(2.6 * parseFloat(getComputedStyle(l).fontSize) * 1.5);
    }
    m.stop();
  });
});

describe('preferences: trial round 2 (P5.34)', () => {
  const pageOf = async () => {
    const f = document.body.appendChild(document.createElement('iframe'));
    els.push(f);
    f.style.cssText = 'inline-size:900px;block-size:600px';
    await new Promise(r => { if (f.contentDocument.readyState === 'complete') r(); else f.addEventListener('load', r, {once: true}); });
    return f;
  };
  const mount = async (width, attrs = '', host = document.body) => {
    const box = host.appendChild(document.createElement('div'));
    if (host === document.body) els.push(box);
    box.style.inlineSize = `${width}px`;
    box.innerHTML = `<x3-preferences ${attrs}></x3-preferences>`;
    const el = box.firstChild;
    await el.ready;
    return {el, box, $: s => el.shadowRoot.querySelector(s), $$: s => [...el.shadowRoot.querySelectorAll(s)], row: id => el.shadowRoot.querySelector(`.row[data-id="${id}"]`)};
  };
  const confirmIn = async doc => { // Reset all asks nothing (Undo is the way back): no confirmation opens in `doc`
    await sleep(40);
    expect(doc.querySelector('dialog[open]'), 'no confirmation').to.equal(null);
  };
  const mixed = () => define([
    {id: 'r.name', label: 'Reader name', group: 'Look', type: 'text', default: 'Reader', link: '#name', description: 'Signs the sample page.'},
    {id: 'r.margin', label: 'Page margin', group: 'Look', type: 'number', min: 0, max: 8, default: 1, link: '#margin'},
    {id: 'r.theme', label: 'Theme', group: 'Look', type: 'choice', options: [{value: 's', label: 'Match the system'}, {value: 'l', label: 'Light'}], default: 's', link: '#theme'},
    {id: 'r.zoom', label: 'Line spacing', group: 'Look', type: 'range', min: 1, max: 2, step: 0.1, default: 1.5, link: '#zoom'},
  ]);

  it('at 320 a tap inside the control reaches the control', async () => {
    mixed();
    const v = await mount(272, 'group="Look"');
    for (const id of ['r.name', 'r.margin', 'r.theme', 'r.zoom']) {
      const row = v.row(id), ctl = row.querySelector('input,x3-select'), b = ctl.getBoundingClientRect();
      expect(b.right, `${id}: the control stays inside the row`).to.be.at.most(row.getBoundingClientRect().right + 0.5);
      if (id !== 'r.zoom') expect(b.width, `${id}: full width under the label`).to.be.above(row.getBoundingClientRect().width * 0.8);
      ctl.scrollIntoView({block: 'center'});
      const c = ctl.getBoundingClientRect(), at = v.el.shadowRoot.elementFromPoint(c.right - 6, c.top + c.height / 2);
      expect(at === ctl || ctl.contains(at), `${id}: a tap at the control's right end lands on it`).to.equal(true);
    }
  });

  it('saving a change never moves the rows below it (the Reset line is reserved)', async () => {
    mixed();
    const v = await mount(272, 'group="Look"'), name = v.row('r.name'), below = v.row('r.theme');
    const y0 = below.getBoundingClientRect().top, h0 = name.getBoundingClientRect().height;
    await prefs.set('r.name', 'Zed');
    await until(() => name.querySelector('.meta.on .reset'));
    expect(name.getBoundingClientRect().height, 'the row keeps its height').to.equal(h0);
    expect(below.getBoundingClientRect().top, 'the row below stays put').to.equal(y0);
  });

  it('Reset all: focus goes straight to Undo, never through the filter, while a slow store is still answering', async () => {
    const f = await pageOf(), u = install(f.contentDocument);
    const val = cell(undefined), synced = {cell: () => val, set: (id, x) => new Promise(r => setTimeout(() => { val.setValue(x); r(); }, 400))};
    u.prefs.configure({stores: local => ({local, account: Object.assign(synced, {where: 'All your devices'})}), scope: 'local'});
    const p = u.prefs;
    p.define({id: 'a.on', label: 'Justify', group: 'R', type: 'toggle', default: false, scope: 'account'});
    f.contentDocument.body.innerHTML = '<x3-preferences group="R"></x3-preferences>';
    const el = f.contentDocument.querySelector('x3-preferences');
    await el.ready;
    const root = el.shadowRoot, $ = s => root.querySelector(s);
    await p.set('a.on', true);
    await until(() => $('[data-f=all]'));
    $('[data-f=all]').focus(); // as a real press does
    $('[data-f=all]').click();
    await confirmIn(f.contentDocument);
    const seen = [], t = performance.now();
    while (performance.now() - t < 700) { seen.push(root.activeElement?.dataset.f || root.activeElement?.className || '-'); await sleep(20); }
    expect(seen, 'focus never rests on the filter').to.not.include('filter');
    expect(seen[0], 'Undo has focus at once').to.equal('undo');
    expect($('[data-f=undo]'), 'and stays until the next edit').to.not.equal(null);
    await until(() => $('.live').textContent === 'All preferences reset');
    u.dispose();
  });

  it('Reset all reports what a refusing store did not reset: the words, the Reset marks, and Undo for the rest only', async () => {
    const f = await pageOf(), u = install(f.contentDocument);
    let offline = false;
    const val = new Map(), synced = {cell: id => val.get(id) ?? val.set(id, cell(undefined)).get(id), set: (id, x) => new Promise((ok, no) => setTimeout(() => (offline ? no(new Error('you are offline')) : (synced.cell(id).setValue(x), ok())), 20))};
    u.prefs.configure({stores: local => ({local, account: Object.assign(synced, {where: 'All your devices'})}), scope: 'local'});
    const p = u.prefs;
    p.define([
      {id: 's.on', label: 'Synced', group: 'R', type: 'toggle', default: false, scope: 'account'},
      {id: 'l.on', label: 'Local', group: 'R', type: 'toggle', default: false},
    ]);
    f.contentDocument.body.innerHTML = '<x3-preferences group="R"></x3-preferences>';
    const el = f.contentDocument.querySelector('x3-preferences');
    await el.ready;
    const $ = s => el.shadowRoot.querySelector(s), live = () => $('.live').textContent;
    await p.set('s.on', true); await p.set('l.on', true);
    await until(() => $('[data-f=all]'));
    offline = true;
    $('[data-f=all]').focus(); // as a real press does
    $('[data-f=all]').click();
    await confirmIn(f.contentDocument);
    await until(() => live().startsWith('Preferences not reset'));
    expect(live()).to.equal('Preferences not reset: 1 (you are offline)');
    expect($('.foot').textContent).to.contain('Preferences not reset: 1 (you are offline)');
    expect(p.cell('s.on').getValue(), 'the refused one still holds its value').to.equal(true);
    expect(p.cell('l.on').getValue(), 'the local one reset').to.equal(false);
    expect($('.row[data-id="s.on"] .meta.on .reset'), 'Reset stays on the refused row').to.not.equal(null);
    expect($('.row[data-id="l.on"] .meta.on .chg')).to.equal(null);
    $('[data-f=undo]').click(); // restores only what did reset
    await until(() => p.cell('l.on').getValue() === true);
    u.dispose();
  });

  it('when every reset is refused there is no Undo, and focus goes to the failed control', async () => {
    const f = await pageOf(), u = install(f.contentDocument);
    const val = cell(true), synced = {cell: () => val, set: () => new Promise((ok, no) => setTimeout(() => no(new Error('you are offline')), 20))};
    u.prefs.configure({stores: local => ({local, account: Object.assign(synced, {where: 'All your devices'})}), scope: 'local'});
    const p = u.prefs;
    p.define({id: 's.on', label: 'Synced', group: 'R', type: 'toggle', default: false, scope: 'account'});
    f.contentDocument.body.innerHTML = '<x3-preferences group="R"></x3-preferences>';
    const el = f.contentDocument.querySelector('x3-preferences');
    await el.ready;
    const $ = s => el.shadowRoot.querySelector(s);
    await until(() => $('[data-f=all]'));
    $('[data-f=all]').focus(); // as a real press does
    $('[data-f=all]').click();
    await confirmIn(f.contentDocument);
    await until(() => $('.live').textContent.startsWith('Preferences not reset'));
    await until(() => !$('[data-f=undo]'));
    expect(el.shadowRoot.activeElement, 'focus on the failed control').to.equal($('.row [role=switch]'));
    u.dispose();
  });

  it('the slider exposes its formatted value as aria-valuetext on the input itself', () => {
    const c = put(fl.control({id: 'z', type: 'range', label: 'Speed', min: 0.5, max: 3, step: 0.25, format: v => `${v}×`}, {cell: cell(1), set() {}, surface: 'row'}));
    const input = c.querySelector('input');
    expect(input.getAttribute('aria-valuetext')).to.equal('1×');
    input.value = '1.25'; input.dispatchEvent(new Event('input'));
    expect(input.getAttribute('aria-valuetext')).to.equal('1.25×');
  });
});

describe('fields: trial round 2 (P5.34)', () => {
  it('invalid() marks any control, custom ones included: aria-invalid, an alert named by aria-errormessage, cleared by null', () => {
    const box = put(document.createElement('span')), text = box.appendChild(document.createElement('input'));
    box.append(document.createElement('button'));
    fl.invalid(text, 'Not a time up to 4 hours', box);
    const why = box.nextElementSibling;
    expect(why.textContent).to.equal('Not a time up to 4 hours');
    expect(why.getAttribute('role')).to.equal('alert');
    expect(text.getAttribute('aria-invalid')).to.equal('true');
    expect(text.getAttribute('aria-errormessage')).to.equal(why.id);
    fl.invalid(text, null, box);
    expect(box.nextElementSibling).to.equal(null);
    expect(text.getAttribute('aria-errormessage')).to.equal(null);
    expect(text.getAttribute('aria-invalid')).to.equal('false');
  });

  it('a field rendered anywhere is scrolled above the keyboard when the keyboard rises while it has focus', async () => {
    const pad = put(document.createElement('div'));
    pad.style.cssText = `block-size:3000px;padding-block-start:${innerHeight - 90}px`;
    const c = fl.control({id: 'k', type: 'text', label: 'Title'}, {cell: cell('x'), set() {}, surface: 'row'});
    pad.append(c);
    document.documentElement.style.setProperty('--x3-keyboard-inset', '0px');
    // the viewport tracker writes the inset on every visual-viewport resize; stand in for it ahead of the field's own listener
    const rise = () => document.documentElement.style.setProperty('--x3-keyboard-inset', '300px');
    window.visualViewport.addEventListener('resize', rise);
    try {
      scrollTo(0, 0);
      await frame();
      c.focus();
      await frame();
      expect(c.getBoundingClientRect().bottom, 'visible before the keyboard').to.be.at.most(innerHeight + 1);
      window.visualViewport.dispatchEvent(new Event('resize'));
      await until(() => c.getBoundingClientRect().bottom <= innerHeight - 300 + 1);
      expect(c.getBoundingClientRect().bottom).to.be.at.most(innerHeight - 300 + 1);
    } finally { window.visualViewport.removeEventListener('resize', rise); document.documentElement.style.removeProperty('--x3-keyboard-inset'); scrollTo(0, 0); }
  });
});

describe('preferences and fields demos: trial round 2 (P5.34)', () => {
  const run = async demo => {
    const ps = [], host = document.body.appendChild(document.createElement('div')), ac = new AbortController();
    els.push(host);
    demo({property: () => ({subscribe: fn => { fn(undefined); return {unsubscribe() {}}; }}), panel: (n, fn) => ps.push(fn)});
    const c = host.appendChild(document.createElement('div'));
    ps[0](c, ac.signal);
    return {c, host, stop: () => ac.abort()};
  };
  afterEach(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('x3-demo:')) localStorage.removeItem(k); });
  const mountPreferences = async () => {
    const m = await run(preferencesDemo), f = m.c.querySelector('iframe');
    await until(() => f.contentDocument.querySelector('x3-preferences')?.shadowRoot?.querySelector('.grp'), 4000);
    return {...m, f, doc: f.contentDocument, el: f.contentDocument.querySelector('x3-preferences')};
  };
  const change = (input, value) => { input.value = value; input.dispatchEvent(new Event('change', {bubbles: true})); };

  it('the preferences demo\'s sample page follows every preference live', async () => {
    const a = await mountPreferences(), art = a.doc.querySelector('article'), row = id => a.el.shadowRoot.querySelector(`.row[data-id=${id}]`);
    a.el.group = 'Reading';
    await until(() => row('zoom'));
    change(row('zoom').querySelector('input'), '2');
    await until(() => art.style.lineHeight === '2');
    row('justify').querySelector('[role=switch]').click();
    await until(() => art.style.textAlign === 'justify');
    const size = row('size').querySelector('x3-select');
    await until(() => size.shadowRoot);
    size.choose(size.choices[2].value);
    await until(() => art.style.fontSize === '1.25rem');
    a.el.group = 'Appearance';
    await until(() => row('tint'));
    change(row('tint').querySelector('input'), '#336699');
    await until(() => a.f.contentWindow.getComputedStyle(art).backgroundColor === 'rgb(51, 102, 153)');
    change(row('margin').querySelector('input'), '3');
    await until(() => art.style.padding === '3rem');
    a.stop();
  });

  it('a demo frame partly under the fold opens its select on the first tap, and the popup ends up in view', async () => {
    window.scrollTo(0, 0);
    const a = await mountPreferences();
    a.host.style.marginTop = `${Math.round(innerHeight * 0.45)}px`;
    a.host.style.paddingBottom = '120vh'; // the page scrolls: the frame is partly below the fold
    a.el.group = 'Reading';
    const sel = await until(() => a.el.shadowRoot.querySelector('.row[data-id=size] x3-select')?.shadowRoot) && a.el.shadowRoot.querySelector('.row[data-id=size] x3-select');
    await sleep(100);
    const fr = () => a.f.getBoundingClientRect(), trig = sel.shadowRoot.querySelector('.trigger');
    const k = () => fr().width / a.f.offsetWidth; // the device is scaled to fit the pane
    const at = () => fr().top + trig.getBoundingClientRect().bottom * k();
    a.host.style.marginTop = `${Math.round(innerHeight * 0.45 + (innerHeight * 0.8 - at()))}px`; // the trigger a little above the fold, the rest of the frame below it
    await sleep(100);
    const r = trig.getBoundingClientRect(), f = fr(), sc = k();
    expect(f.bottom, 'the frame is partly under the fold').to.be.above(innerHeight);
    expect(f.top + r.bottom * sc, 'the trigger itself is visible').to.be.below(innerHeight);
    const y0 = scrollY;
    // the trigger where it is on the page now (through the device's scale), once it has held still for two frames
    const where = () => { const t = trig.getBoundingClientRect(), fb = fr(), s = k(); return {left: fb.left + t.left * s, top: fb.top + t.top * s, width: t.width * s, height: t.height * s}; };
    let was = '', still = 0;
    for (const t0 = performance.now(); still < 2 && performance.now() - t0 < 2000;) { await frame(); const now = JSON.stringify(where()); still = now === was ? still + 1 : 0; was = now; }
    expect(still, 'the trigger holds still').to.equal(2);
    const seen = [], log = e => seen.push(`${e.type}:${e.composedPath()[0]?.className || e.composedPath()[0]?.localName}`);
    for (const t of ['pointerdown', 'pointerup', 'click']) a.doc.addEventListener(t, log, {capture: true});
    const aim = where();
    await tap({getBoundingClientRect: where});
    const opened = await until(() => sel.open, 2000);
    // a miss: where the trigger was aimed at and is now, the page's scroll, what got the press and what is under the point
    const why = () => { const now = where(), px = aim.left + Math.min(aim.width / 2, 12), py = aim.top + aim.height / 2; return JSON.stringify({aim: [aim.left, aim.top].map(Math.round), now: [now.left, now.top].map(Math.round), scale: [sc, k()], scrollY: [y0, scrollY], innerScroll: a.doc.scrollingElement.scrollTop, under: document.elementFromPoint(px, py)?.localName, events: seen}); };
    expect(opened, `the first tap opened it ${opened ? '' : why()}`).to.equal(true);
    await sleep(500);
    const pop = sel.shadowRoot.querySelector('x3-popover'), pr = pop.getBoundingClientRect(), f2 = fr();
    expect(f2.top + pr.bottom * sc, 'the popup is whole on screen').to.be.at.most(innerHeight + 1);
    expect(f2.top + pr.top * sc).to.be.at.least(-1);
    void y0;
    a.stop();
  });

  it('the preferences demo answers its link: it opens the preference\'s group and flashes the row', async () => {
    const a = await mountPreferences();
    a.el.group = 'Reading';
    await until(() => a.el.shadowRoot.querySelector('h2')?.textContent === 'Reading');
    a.f.contentWindow.location.hash = '#preferences/theme';
    await until(() => a.el.group === 'Appearance');
    expect(await until(() => a.el.shadowRoot.querySelector('.row[data-id=theme]')?.getAnimations().length > 0, 3000), 'the destination row flashes').to.equal(true);
    a.stop();
  });

  it('the demo\'s Work offline checkbox is 24px with a 44px target', async () => {
    const a = await mountPreferences(), box = a.doc.querySelector('.off').getBoundingClientRect(), label = a.doc.querySelector('.off').closest('label').getBoundingClientRect();
    expect(box.width).to.be.at.least(24);
    expect(box.height).to.be.at.least(24);
    expect(label.height).to.be.at.least(44);
    a.stop();
  });

  it('the fields demo\'s custom type says why: its reason is shown, announced and linked, and Escape clears it', async () => {
    const m = await run(fieldsDemo), stop = m.c.querySelector('input[aria-label="Stop after"]');
    stop.focus();
    stop.value = 'abc'; stop.dispatchEvent(new Event('change'));
    const why = m.c.querySelector(`#${stop.getAttribute('aria-errormessage')}`);
    expect(why.textContent).to.equal('Not a time up to 4 hours');
    expect(why.getAttribute('role')).to.equal('alert');
    expect(stop.getAttribute('aria-invalid')).to.equal('true');
    stop.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true, cancelable: true}));
    expect(stop.value, 'the draft is dropped').to.equal('30:00');
    expect(m.c.querySelector('.x3f-reason'), 'and the reason goes').to.equal(null);
    m.stop();
  });
});

describe('preferences: trial round 3 (P5.36)', () => {
  const pageOf = async () => {
    const f = document.body.appendChild(document.createElement('iframe'));
    els.push(f);
    f.style.cssText = 'inline-size:900px;block-size:600px';
    await new Promise(r => { if (f.contentDocument.readyState === 'complete') r(); else f.addEventListener('load', r, {once: true}); });
    return f;
  };
  const confirmIn = async doc => { // Reset all asks nothing (Undo is the way back): no confirmation opens in `doc`
    await sleep(40);
    expect(doc.querySelector('dialog[open]'), 'no confirmation').to.equal(null);
  };
  const mountIn = async (width, attrs = '') => {
    const box = document.body.appendChild(document.createElement('div'));
    els.push(box);
    box.style.inlineSize = `${width}px`;
    box.innerHTML = `<x3-preferences ${attrs}></x3-preferences>`;
    const el = box.firstChild;
    await el.ready;
    return {el, box, $: s => el.shadowRoot.querySelector(s), row: id => el.shadowRoot.querySelector(`.row[data-id="${id}"]`)};
  };

  it('committing a draft never moves the rows below, even when the Reset line wraps in a narrow text column', async () => {
    define([
      {id: 'w.name', label: 'Reader name', group: 'Look', type: 'text', default: 'Reader', link: '#name'},
      {id: 'w.theme', label: 'Theme', group: 'Look', type: 'choice', options: [{value: 's', label: 'Match the system'}, {value: 'l', label: 'Light'}], default: 's'},
    ]);
    const v = await mountIn(700, 'group="Look"');
    v.$('.rows').style.gridTemplateColumns = '5rem auto auto'; // a text column too narrow for the Reset line
    const name = v.row('w.name'), below = v.row('w.theme'), h0 = name.getBoundingClientRect().height, y0 = below.getBoundingClientRect().top;
    const input = name.querySelector('input');
    expect(name.querySelector('.meta').getBoundingClientRect().height, 'the Reset line is laid out before it shows').to.be.above(20);
    input.value = 'Zed';
    input.dispatchEvent(new Event('change', {bubbles: true})); // the commit
    await until(() => prefs.cell('w.name').getValue() === 'Zed');
    await sleep(60);
    expect(name.getBoundingClientRect().height, 'the row keeps its height').to.equal(h0);
    expect(below.getBoundingClientRect().top, 'the row below stays put').to.equal(y0);
  });

  it('the filter is a search icon, a placeholder and a name (no visible label)', async () => {
    define({id: 'f.on', label: 'Night', group: 'Look', type: 'toggle', default: false});
    const v = await mountIn(700, 'group="Look"'), input = v.$('.filter');
    expect(input.labels.length, 'no label element').to.equal(0);
    expect(input.getAttribute('aria-label')).to.equal('Filter preferences');
    expect(input.placeholder).to.equal('Filter preferences');
    expect(v.$('.flab x3-icon.si')).to.not.equal(null);
    input.value = 'night';
    input.dispatchEvent(new Event('input', {bubbles: true}));
    expect(input.getAttribute('aria-label'), 'while typing too').to.equal('Filter preferences');
  });

  it('an edit made while Reset all is still saving ends the inline Undo once the reset settles', async () => {
    const f = await pageOf(), u = install(f.contentDocument);
    const val = cell(undefined), synced = {cell: () => val, set: (id, x) => new Promise(r => setTimeout(() => { val.setValue(x); r(); }, 300))};
    u.prefs.configure({stores: local => ({local, account: Object.assign(synced, {where: 'All your devices'})}), scope: 'local'});
    const p = u.prefs;
    p.define([
      {id: 'a.on', label: 'Justify', group: 'R', type: 'toggle', default: false, scope: 'account'},
      {id: 'l.on', label: 'Local', group: 'R', type: 'toggle', default: false},
    ]);
    f.contentDocument.body.innerHTML = '<x3-preferences group="R"></x3-preferences>';
    const el = f.contentDocument.querySelector('x3-preferences');
    await el.ready;
    const root = el.shadowRoot, $ = s => root.querySelector(s);
    await p.set('a.on', true);
    await until(() => $('[data-f=all]'));
    $('[data-f=all]').focus(); // as a real press does
    $('[data-f=all]').click();
    await confirmIn(f.contentDocument);
    expect($('[data-f=undo]'), 'Undo while it is saving').to.not.equal(null);
    $('.row[data-id="l.on"] [role=switch]').click(); // an edit while the reset is still saving
    await until(() => $('.live').textContent === 'All preferences reset');
    await sleep(60);
    expect($('[data-f=undo]'), 'the edit ended Undo once the reset settled').to.equal(null);
    expect(p.cell('l.on').getValue(), 'and the edit stands').to.equal(true);
    u.dispose();
  });
});

describe('preferences and fields demos: trial round 3 (P5.36)', () => {
  const run = async demo => {
    const ps = [], host = document.body.appendChild(document.createElement('div')), ac = new AbortController();
    els.push(host);
    demo({property: () => ({subscribe: fn => { fn(undefined); return {unsubscribe() {}}; }}), panel: (n, fn) => ps.push(fn)});
    const c = host.appendChild(document.createElement('div'));
    ps[0](c, ac.signal);
    return {c, host, stop: () => ac.abort()};
  };
  afterEach(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('x3-demo:')) localStorage.removeItem(k); });
  const mountPreferences = async () => {
    const m = await run(preferencesDemo), f = m.c.querySelector('iframe');
    await until(() => f.contentDocument.querySelector('x3-preferences')?.shadowRoot?.querySelector('.grp'), 4000);
    return {...m, f, doc: f.contentDocument, el: f.contentDocument.querySelector('x3-preferences')};
  };
  // another tab's write: its storage event reaches this page's window (the same key the demo's pretend server uses)
  const elsewhere = (a, id, value) => {
    const w = a.f.contentWindow, key = `x3-demo:pretend-server:${id}`, old = w.localStorage.getItem(key);
    if (value === undefined) w.localStorage.removeItem(key); else w.localStorage.setItem(key, JSON.stringify(value));
    w.dispatchEvent(new w.StorageEvent('storage', {key, oldValue: old, newValue: value === undefined ? null : JSON.stringify(value), storageArea: w.localStorage}));
  };

  it('a synced preference changed in another tab shows at once in this one (the row, the cell and the sample), and a reset there does too', async () => {
    const a = await mountPreferences(), art = a.doc.querySelector('article'), row = id => a.el.shadowRoot.querySelector(`.row[data-id=${id}]`);
    a.el.group = 'Reading';
    await until(() => row('size'));
    elsewhere(a, 'size', 'l');
    elsewhere(a, 'justify', true);
    await until(() => art.style.fontSize === '1.25rem');
    expect(art.style.textAlign).to.equal('justify');
    // the select's definition loads lazily: under load it can still be upgrading when the row appears
    await until(() => row('size').querySelector('x3-select')?.selectedOption?.label === 'Large');
    expect(row('size').querySelector('x3-select').selectedOption.label, 'the row follows').to.equal('Large');
    expect(row('justify').querySelector('[role=switch]').getAttribute('aria-checked')).to.equal('true');
    elsewhere(a, 'size', undefined);
    elsewhere(a, 'justify', undefined);
    await until(() => art.style.fontSize === '1rem');
    expect(art.style.textAlign, 'a removal arrives too').to.equal('start');
    a.stop();
  });

  it('the preferences demo\'s sample page follows Theme: dark darkens the page and lightens its text, light restores them', async () => {
    const a = await mountPreferences(), art = a.doc.querySelector('article'), w = a.f.contentWindow;
    a.el.group = 'Appearance';
    await until(() => a.el.shadowRoot.querySelector('.row[data-id=theme] x3-select')?.shadowRoot);
    const theme = a.el.shadowRoot.querySelector('.row[data-id=theme] x3-select'), pick = label => theme.choose(theme.choices.find(o => o.label === label).value);
    const cx = Object.assign(document.createElement('canvas'), {width: 1, height: 1}).getContext('2d', {willReadFrequently: true});
    const sum = c => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); return cx.getImageData(0, 0, 1, 1).data.slice(0, 3).reduce((x, n) => x + n, 0); }; // any colour syntax, to sRGB
    pick('Dark');
    await until(() => sum(w.getComputedStyle(art).color) > 600);
    expect(sum(w.getComputedStyle(art).color), 'light text (the theme\'s --x3-fg)').to.be.above(600);
    expect(sum(w.getComputedStyle(art).backgroundColor), 'a dark page').to.be.below(150);
    pick('Light');
    await until(() => sum(w.getComputedStyle(art).color) < 150);
    expect(sum(w.getComputedStyle(art).color), 'dark text').to.be.below(150);
    expect(w.getComputedStyle(art).backgroundColor, 'the default tint').to.equal('rgb(255, 255, 255)');
    a.stop();
  });
});
