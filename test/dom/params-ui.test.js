// Command params UI shaped by the schema (P5.75): every surface asks through the one planner (pick/plan.js, rendered
// by pick/ask.js). The same cases run on each surface: the palette, app search (dialog and inline), the nook menu
// (desktop popover and phone sheet) and a shortcut set to ask. Chromium and Firefox.
import {expect} from 'chai';
import {sendKeys, executeServerCommand} from '@web/test-runner-commands';
import {install} from '../../src/core/install.js';
import {install as installPalette} from '../../src/compositions/command-palette/index.js';
import {install as installSearch} from '../../src/compositions/app-search/index.js';
import {install as installNook} from '../../src/compositions/nook/index.js';
import {PLAN} from '../../src/compositions/pick/plan.js';
import {cell} from '../../src/internal/cells.js';
import {phone} from './nook-phone.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const frames = (n = 3) => new Promise(r => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); });
const until = async (fn, ms = 2000) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(10); return !!fn(); };

const ui = install(document);
const palette = installPalette(ui);
const search = installSearch(ui);
installNook(ui);

/* ---- the commands each surface asks for (names carry the surface: last-used values are per command) ---- */
const opts = (n, f = i => `Chapter ${i}`) => Array.from({length: n}, (_, i) => ({value: i, label: f(i)}));
function commands(u, px, ran) {
  const run = name => v => ran.push([name, v]);
  const c = (name, label, params, extra = {}) => ({name: `${px}.${name}`, label, icon: 'check', group: 'Params', params, run: run(name), ...extra});
  return u.commands.register([
    c('five', 'Pick five', [{id: 'v', label: 'Letter', type: 'choice', default: 'c', options: ['a', 'b', 'c', 'd', 'e'].map(v => ({value: v, label: v.toUpperCase()}))}]),
    c('many', 'Go to chapter', [{id: 'n', label: 'Chapter', type: 'choice', default: 300, options: opts(500)}]),
    c('loop', 'Set loop', [{id: 'on', label: 'Loop', type: 'toggle', default: true}]),
    c('vol', 'Set volume', [{id: 'vol', label: 'Volume', type: 'range', min: 0, max: 100, step: 5, default: 40}]),
    c('page', 'Jump to page', [{id: 'page', label: 'Page', type: 'number', min: 1, max: 999}]),
    c('note', 'Add note', [{id: 'text', label: 'Note', type: 'text'}]),
    c('named', 'New deck', [{id: 'name', label: 'Name', type: 'text', hint: 'Name your deck'}]),
    c('two', 'Sleep after', [
      {id: 'then', label: 'Then', type: 'choice', default: 'stop', options: [{value: 'stop', label: 'Stop'}, {value: 'pause', label: 'Pause'}]},
      {id: 'fade', label: 'Fade out', type: 'toggle', default: true},
    ]),
    c('mixed', 'Start timer', [
      {id: 'minutes', label: 'Minutes', type: 'range', min: 5, max: 90, step: 5, default: 30},
      {id: 'fade', label: 'Fade out', type: 'toggle', default: true},
      {id: 'name', label: 'Name', type: 'text'},
    ]),
    c('opt', 'Export notes', [
      {id: 'file', label: 'File name', type: 'text'},
      {id: 'copies', label: 'Copies', type: 'number', min: 1, default: 1},
      {id: 'zip', label: 'Compress', type: 'toggle', default: false, optional: true},
      {id: 'fmt', label: 'Format', type: 'choice', default: 'pdf', optional: true, options: [{value: 'pdf', label: 'PDF'}, {value: 'txt', label: 'Text'}]},
    ]),
    c('askform', 'Pick theme', [{id: 't', label: 'Theme', type: 'choice', default: 'dark', options: [{value: 'light', label: 'Light'}, {value: 'dark', label: 'Dark'}, {value: 'auto', label: 'Auto'}]}], {ask: 'form'}),
    c('asksteps', 'Rename item', [
      {id: 'kind', label: 'Kind', type: 'choice', default: 'file', options: [{value: 'file', label: 'File'}, {value: 'folder', label: 'Folder'}]},
      {id: 'to', label: 'New name', type: 'text'},
    ], {ask: 'steps'}),
  ]);
}

/* ---- the surfaces: each starts asking for a command and hands back the pick's shadow root ---- */
const clickRow = async (root, title) => {
  expect(await until(() => [...root.querySelectorAll('.row')].some(r => r.querySelector('.t')?.textContent === title)), `a row for ${title}`).to.equal(true);
  [...root.querySelectorAll('.row')].find(r => r.querySelector('.t').textContent === title).click();
};
let keyN = 0;
const SURFACES = {
  palette: () => ({
    ui, root: () => palette.pick.host.shadowRoot,
    async ask(name, label) { palette.open(label); await clickRow(palette.pick.host.shadowRoot, label); },
    closed: () => !palette.pick.isOpen,
    end() { palette.close(); },
  }),
  shortcut: () => ({ // a binding with no value for a command with params: "Ask each time"
    ui, root: () => palette.pick.host.shadowRoot,
    async ask(name) {
      const k = `F${(keyN++ % 6) + 3}`, off = ui.bindings.bind({id: `t.ask.${name}`, command: name, keys: [`Alt+Shift+${k}`]});
      document.body.dispatchEvent(new KeyboardEvent('keydown', {key: k, code: k, altKey: true, shiftKey: true, bubbles: true, composed: true, cancelable: true}));
      off();
    },
    closed: () => !palette.pick.isOpen,
    end() { palette.close(); },
  }),
  'search dialog': () => {
    let p = null;
    return {
      ui, root: () => p?.host.shadowRoot,
      async ask(name, label) { p = search.open(label); await clickRow(p.host.shadowRoot, label); },
      closed: () => !p?.isOpen,
      end() { p?.close(); },
    };
  },
  'search inline': () => {
    const box = document.body.appendChild(document.createElement('div')), p = search.pick({presentation: 'inline', container: box, commands: true, collapsible: true});
    return {
      ui, root: () => p.host.shadowRoot,
      async ask(name, label) { p.open(label); await clickRow(p.host.shadowRoot, label); },
      closed: () => p.host.shadowRoot.querySelector('.crumb').hidden,
      end() { p.dispose(); box.remove(); },
    };
  },
  'nook menu (desktop)': async () => {
    const f = document.createElement('x3-nook-frame');
    f.setAttribute('app', 'pu');
    f.setAttribute('default', 'on');
    document.body.append(f);
    await f.setPref({hinted: true});
    await frames(2);
    const menu = () => f.root.querySelector('x3-popover.menu');
    return {
      ui, root: () => menu()?.querySelector('.pk > div')?.shadowRoot,
      async ask(name) {
        await f.open('menu');
        expect(await until(() => menu()?.open && menu().querySelector(`.tile[data-name="${name}"]`))).to.equal(true);
        menu().querySelector(`.tile[data-name="${name}"]`).click();
      },
      closed: () => !menu()?.open || menu().querySelector('.pk > div').shadowRoot.querySelector('.crumb').hidden,
      end() { menu()?.hide(); f.remove(); },
    };
  },
  'nook menu (phone sheet)': async () => {
    const r = await phone(390, 760, {app: 'pp'});
    const menu = () => r.f.root.querySelector('x3-popover.menu');
    return {
      ui: r.ui, phone: r, root: () => menu()?.querySelector('.pk > div')?.shadowRoot,
      async ask(name) {
        await r.f.open('menu');
        expect(await until(() => menu()?.open && menu().querySelector(`.tile[data-name="${name}"]`))).to.equal(true);
        expect(menu().presentation, 'a sheet on a phone').to.equal('sheet');
        menu().querySelector(`.tile[data-name="${name}"]`).click();
      },
      closed: () => !menu()?.open || menu().querySelector('.pk > div').shadowRoot.querySelector('.crumb').hidden,
      end: () => r.dispose(),
    };
  },
};

/* ---- reading and driving a pick's shadow root ---- */
const $ = (root, s) => root.querySelector(s);
const rowsOf = root => [...root.querySelectorAll('.list .row')];
const titles = root => rowsOf(root).map(r => r.querySelector('.t').textContent);
const sel = root => $(root, '.list .row[aria-selected=true] .t')?.textContent;
const field = root => $(root, '.bar input');
const type = (root, text) => { const i = field(root); i.value = text; i.dispatchEvent(new InputEvent('input', {bubbles: true, composed: true})); };
const key = (el, k, init = {}) => { const e = new KeyboardEvent('keydown', {key: k, bubbles: true, composed: true, cancelable: true, ...init}); el.dispatchEvent(e); return e; };
const crumb = root => $(root, '.crumb');
const formOf = root => $(root, '.form form');

let S, ran, off;
const asked = name => ran.filter(([n]) => n === name).map(([, v]) => v);

for (const [surface, make] of Object.entries(SURFACES)) {
  const px = surface.replace(/\W+/g, '-');
  describe(`params UI: ${surface}`, function () {
    this.timeout(8000);
    beforeEach(async () => {
      S = await make();
      ran = [];
      off = commands(S.ui, px, ran);
    });
    afterEach(async () => {
      off();
      await S.end();
      await sleep(30);
    });
    const go = async (name, label) => {
      await S.ask(`${px}.${name}`, label);
      expect(await until(() => S.root() && !crumb(S.root()).hidden), 'it asks').to.equal(true);
      return S.root();
    };

    it('one choice, 5 options: the rows in the surface\'s own field, numbered; the current value marked and first; a digit picks', async () => {
      const root = await go('five', 'Pick five');
      expect(await until(() => titles(root).length === 5)).to.equal(true);
      expect(titles(root)).to.deep.equal(['A', 'B', 'C', 'D', 'E']);
      expect(crumb(root).textContent, 'the title is the command').to.equal('Pick five');
      expect(field(root).placeholder, 'the field names the param').to.equal('Letter');
      expect(rowsOf(root).map(r => r.querySelector('kbd')?.textContent)).to.deep.equal(['1', '2', '3', '4', '5']);
      expect(rowsOf(root)[2].textContent).to.contain('current');
      expect(sel(root), 'the current value is selected first').to.equal('C');
      key(field(root), '2');
      expect(await until(() => asked('five').length)).to.equal(true);
      expect(asked('five')).to.deep.equal([{v: 'b'}]);
      expect(await until(() => S.closed())).to.equal(true);
    });

    it('one choice, 500 options: "Search {field}…", rows load lazily (never all 500), the search filters, the current value first', async () => {
      const root = await go('many', 'Go to chapter');
      expect(await until(() => titles(root).length)).to.equal(true);
      expect(field(root).placeholder).to.equal('Search Chapter…');
      expect(rowsOf(root).length, 'a page of rows and "Show more"').to.be.at.most(51);
      expect(titles(root)[0], 'the current value is listed first').to.equal('Chapter 300');
      expect(rowsOf(root)[0].textContent).to.contain('current');
      expect(sel(root)).to.equal('Chapter 300');
      expect(rowsOf(root)[0].querySelector('kbd'), 'no digits on a long list').to.equal(null);
      const list = $(root, '.list'), n = rowsOf(root).length;
      // the next page comes as the list scrolls to its end (where it scrolls), else from "Show more"
      if (list.scrollHeight > list.clientHeight + 4) { list.scrollTop = list.scrollHeight; list.dispatchEvent(new Event('scroll')); } else rowsOf(root).at(-1).click();
      expect(await until(() => rowsOf(root).length > n), 'another page').to.equal(true);
      expect(rowsOf(root).length).to.be.at.most(101);
      type(root, '42');
      expect(await until(() => titles(root).every(t => t.includes('42')) && titles(root).length)).to.equal(true);
      expect(titles(root)).to.include('Chapter 142');
      rowsOf(root).find(r => r.querySelector('.t').textContent === 'Chapter 142').click();
      expect(await until(() => asked('many').length)).to.equal(true);
      expect(asked('many')).to.deep.equal([{n: 142}]);
    });

    it('one toggle: two rows, the value that differs from the current one is selected first', async () => {
      const root = await go('loop', 'Set loop');
      expect(await until(() => titles(root).length === 2)).to.equal(true);
      expect(titles(root)).to.deep.equal(['On', 'Off']);
      expect(rowsOf(root)[0].textContent, 'On is the current value').to.contain('current');
      expect(sel(root)).to.equal('Off');
      key(field(root), 'Enter');
      expect(await until(() => asked('loop').length)).to.equal(true);
      expect(asked('loop')).to.deep.equal([{on: false}]);
    });

    it('one range: the slider step; a typed number jumps to it and Enter runs', async () => {
      const root = await go('vol', 'Set volume');
      expect(await until(() => titles(root).includes('+5'))).to.equal(true);
      expect(crumb(root).textContent).to.equal('Set volume');
      expect(field(root).placeholder).to.equal('Volume');
      type(root, '70');
      expect(await until(() => titles(root)[0] === 'Set to 70')).to.equal(true);
      key(field(root), 'Enter');
      expect(await until(() => asked('vol').length)).to.equal(true);
      expect(asked('vol')).to.deep.equal([{vol: 70}]);
    });

    it('one number: the field is the input (decimal keypad); a value it cannot take says why under it; Enter runs', async () => {
      const root = await go('page', 'Jump to page');
      const i = field(root);
      expect(i.placeholder).to.equal('Page');
      expect(i.getAttribute('inputmode')).to.equal('decimal');
      expect(i.value).to.equal('');
      expect(rowsOf(root).length, 'no rows: the field is the question').to.equal(0);
      type(root, '0');
      key(i, 'Enter');
      const why = $(root, '.why');
      expect(await until(() => !why.hidden)).to.equal(true);
      expect(why.textContent).to.equal('Enter a number from 1 to 999');
      expect(i.getAttribute('aria-errormessage')).to.equal(why.id);
      expect(asked('page')).to.deep.equal([]);
      type(root, '12');
      expect(why.hidden).to.equal(true);
      key(i, 'Enter');
      expect(await until(() => asked('page').length)).to.equal(true);
      expect(asked('page')).to.deep.equal([{page: 12}]);
    });

    it('one text: typed in the field, Enter runs; next time the field holds it, selected', async () => {
      let root = await go('note', 'Add note');
      type(root, 'Chapter 4 twist');
      key(field(root), 'Enter');
      expect(await until(() => asked('note').length)).to.equal(true);
      expect(asked('note')).to.deep.equal([{text: 'Chapter 4 twist'}]);
      expect(await until(() => S.closed())).to.equal(true);
      await sleep(30);
      root = await go('note', 'Add note');
      const i = field(root);
      expect(await until(() => i.value === 'Chapter 4 twist')).to.equal(true);
      expect([i.selectionStart, i.selectionEnd], 'selected: typing replaces it').to.deep.equal([0, 15]);
    });

    it('a field\'s hint is what its typed step says', async () => {
      const root = await go('named', 'New deck');
      expect(await until(() => root.textContent.includes('Name your deck'))).to.equal(true);
      expect(root.textContent).to.not.include('Type the new value');
    });

    it('two choices: steps, each with Back (Backspace in the empty field, or the Back control)', async () => {
      const root = await go('two', 'Sleep after');
      expect(await until(() => titles(root).join() === 'Stop,Pause')).to.equal(true);
      expect(crumb(root).getAttribute('aria-label')).to.contain('Sleep after · Then');
      rowsOf(root)[1].click();
      expect(await until(() => titles(root).join() === 'On,Off')).to.equal(true);
      expect(crumb(root).getAttribute('aria-label')).to.contain('Fade out');
      key(field(root), 'Backspace');
      expect(await until(() => titles(root).join() === 'Stop,Pause'), 'back one step').to.equal(true);
      rowsOf(root)[1].click();
      expect(await until(() => titles(root).join() === 'On,Off')).to.equal(true);
      rowsOf(root).find(r => r.querySelector('.t').textContent === 'Off').click();
      expect(await until(() => asked('two').length)).to.equal(true);
      expect(asked('two')).to.deep.equal([{then: 'pause', fade: false}]);
    });

    it('mixed fields: one form in the surface, focus on the first field with no default, Enter in a field runs with every value', async () => {
      const root = await go('mixed', 'Start timer');
      expect(await until(() => !!formOf(root))).to.equal(true);
      const form = formOf(root);
      expect($(root, '.ftl').textContent, 'the title is the command').to.equal('Start timer');
      expect([...form.querySelectorAll('label > span:first-child')].map(s => s.textContent)).to.deep.equal(['Minutes', 'Fade out', 'Name']);
      expect(form.querySelector('footer button').textContent, 'the button is the command').to.equal('Start timer');
      expect(form.querySelector('input[type=range]').value).to.equal('30');
      const name = form.querySelector('input[type=text]');
      expect(await until(() => root.activeElement === name), 'focus: the first field with no default').to.equal(true);
      for (const l of form.querySelectorAll('label')) expect(l.getBoundingClientRect().height, 'a 44 px row').to.be.at.least(43.5);
      name.value = 'Night';
      key(name, 'Enter');
      expect(await until(() => asked('mixed').length)).to.equal(true);
      expect(asked('mixed')).to.deep.equal([{minutes: 30, fade: true, name: 'Night'}]);
    });

    it('optional fields sit under "More options", collapsed, and run with their values', async () => {
      const root = await go('opt', 'Export notes');
      expect(await until(() => !!formOf(root))).to.equal(true);
      const form = formOf(root), more = form.querySelector('details');
      expect(more.open).to.equal(false);
      expect(more.querySelector('summary').textContent).to.equal('More options');
      expect([...more.querySelectorAll('label > span:first-child')].map(s => s.textContent)).to.deep.equal(['Compress', 'Format']);
      expect([...form.querySelectorAll(':scope > label > span:first-child')].map(s => s.textContent)).to.deep.equal(['File name', 'Copies']);
      const copies = form.querySelector('input[inputmode=decimal]');
      copies.value = 'two';
      form.querySelector('input[type=text]').value = 'notes';
      key(form.querySelector('input[type=text]'), 'Enter');
      expect(await until(() => copies.getAttribute('aria-invalid') === 'true'), 'a value it cannot take stops it, and says why').to.equal(true);
      expect(asked('opt')).to.deep.equal([]);
      copies.value = '2';
      form.querySelector('footer button').click();
      expect(await until(() => asked('opt').length)).to.equal(true);
      expect(asked('opt')).to.deep.equal([{file: 'notes', copies: 2, zip: false, fmt: 'pdf'}]);
    });

    it('the ask override: `form` asks one choice as a form; `steps` asks mixed fields as steps', async () => {
      let root = await go('askform', 'Pick theme');
      expect(await until(() => !!formOf(root))).to.equal(true);
      expect(formOf(root).querySelector('x3-select')).to.not.equal(null);
      formOf(root).querySelector('footer button').click();
      expect(await until(() => asked('askform').length)).to.equal(true);
      expect(asked('askform')).to.deep.equal([{t: 'dark'}]);
      expect(await until(() => S.closed())).to.equal(true);
      await sleep(30);
      root = await go('asksteps', 'Rename item');
      expect(await until(() => titles(root).join() === 'File,Folder')).to.equal(true);
      rowsOf(root)[1].click();
      expect(await until(() => field(root).placeholder === 'New name')).to.equal(true);
      type(root, 'Drafts');
      key(field(root), 'Enter');
      expect(await until(() => asked('asksteps').length)).to.equal(true);
      expect(asked('asksteps')).to.deep.equal([{kind: 'folder', to: 'Drafts'}]);
    });

    it('Escape closes from inside a step (keyboard only)', async () => {
      const root = await go('two', 'Sleep after');
      expect(await until(() => titles(root).length === 2)).to.equal(true);
      rowsOf(root)[0].click();
      expect(await until(() => titles(root).join() === 'On,Off')).to.equal(true);
      expect(await until(() => root.activeElement === field(root))).to.equal(true);
      if (S.phone) S.phone.win.focus();
      await sendKeys({press: 'Escape'});
      expect(await until(() => S.closed()), 'closed, not one step back').to.equal(true);
      expect(asked('two')).to.deep.equal([]);
    });
  });
}

describe('params UI: a remote option set, the form in RTL and at 200% text, touch', () => {
  let offs = [];
  afterEach(() => { offs.splice(0).forEach(f => f()); palette.close(); document.documentElement.removeAttribute('dir'); document.documentElement.style.fontSize = ''; });

  it('a choice with an async `search`: the search drives the source (5,000 options never become 5,000 rows)', async () => {
    const all = opts(5000, i => `Track ${i}`), seen = [], ran = [];
    offs.push(ui.commands.register({name: 'r.track', label: 'Play track', group: 'Params', run: v => ran.push(v), params: [{id: 'track', label: 'Track', type: 'choice', default: 7, options: [all[7]],
      search: async (text, {signal}) => { seen.push(text); await sleep(5); return signal.aborted ? [] : all.filter(o => o.label.includes(text.trim())); }}]}));
    palette.open('play track');
    await clickRow(palette.pick.host.shadowRoot, 'Play track');
    const root = palette.pick.host.shadowRoot;
    expect(await until(() => field(root).placeholder === 'Search Track…')).to.equal(true);
    expect(await until(() => titles(root)[0] === 'Track 7'), 'the current value first').to.equal(true);
    expect(rowsOf(root).length).to.be.at.most(51);
    type(root, '4999');
    expect(await until(() => titles(root).join() === 'Track 4999')).to.equal(true);
    expect(seen.at(-1)).to.equal('4999');
    key(field(root), 'Enter');
    expect(await until(() => ran.length)).to.equal(true);
    expect(ran).to.deep.equal([{track: 4999}]);
  });

  it('the form in RTL and at 200% text: labels start at the right, nothing overflows sideways', async () => {
    document.documentElement.setAttribute('dir', 'rtl');
    document.documentElement.style.fontSize = '200%';
    offs.push(ui.commands.register({name: 'r.form', label: 'Start timer', group: 'Params', run() {}, params: [
      {id: 'minutes', label: 'Minutes', type: 'range', min: 5, max: 90, step: 5, default: 30},
      {id: 'name', label: 'A rather long field name', type: 'text'},
      {id: 'zip', label: 'Compress', type: 'toggle', default: false, optional: true},
    ]}));
    palette.open('start timer');
    await clickRow(palette.pick.host.shadowRoot, 'Start timer');
    const root = palette.pick.host.shadowRoot;
    expect(await until(() => !!formOf(root))).to.equal(true);
    await frames(2);
    const form = formOf(root), box = $(root, '.form');
    expect(box.scrollWidth, 'no sideways overflow').to.be.at.most(box.clientWidth + 1);
    const label = form.querySelector('label'), span = label.firstChild;
    expect(span.getBoundingClientRect().right, 'the label starts at the right').to.be.closeTo(label.getBoundingClientRect().right, 2);
    expect(form.querySelector('footer button').getBoundingClientRect().left, 'the button sits at the end (the left)').to.be.closeTo(form.getBoundingClientRect().left, 2);
  });

  it('forced colours: the form\'s button and the invalid field stay visible', async () => {
    await executeServerCommand('media', {forcedColors: 'active'});
    try {
      offs.push(ui.commands.register({name: 'r.fc', label: 'Jump', group: 'Params', run() {}, params: [{id: 'p', label: 'Page', type: 'number', min: 1}, {id: 'q', label: 'Quiet', type: 'toggle', default: false}]}));
      palette.open('jump');
      await clickRow(palette.pick.host.shadowRoot, 'Jump');
      const root = palette.pick.host.shadowRoot;
      expect(await until(() => !!formOf(root))).to.equal(true);
      const b = formOf(root).querySelector('footer button'), cs = getComputedStyle(b);
      expect(cs.borderTopStyle !== 'none' || cs.backgroundColor !== getComputedStyle(formOf(root)).backgroundColor, 'the button is drawn').to.equal(true);
    } finally { await executeServerCommand('media', {forcedColors: 'none'}); }
  });

  it('touch: on a phone a tap on a tile asks in the sheet, and a tap on an option runs', async () => {
    const TOUCH = !navigator.userAgent.includes('Firefox');
    const r = await phone(390, Math.min(760, innerHeight), {app: 'pt'}); // the whole phone on screen: a real tap lands only there;
    const ran = [];
    offs.push(() => r.dispose());
    offs.push(r.ui.commands.register({name: 'pt.five', label: 'Pick five', icon: 'check', group: 'Params', run: v => ran.push(v), params: [{id: 'v', label: 'Letter', type: 'choice', default: 'c', options: ['a', 'b', 'c', 'd', 'e'].map(v => ({value: v, label: v.toUpperCase()}))}]}));
    await r.f.open('menu');
    const menu = () => r.f.root.querySelector('x3-popover.menu');
    expect(await until(() => menu()?.open && menu().querySelector('.tile[data-name="pt.five"]'))).to.equal(true);
    await sleep(300); // the sheet's entrance
    const tap = async el => {
      const b = el.getBoundingClientRect(), x = Math.round(b.left + b.width / 2), y = Math.round(b.top + b.height / 2);
      if (TOUCH) { await executeServerCommand('touch', {type: 'down', id: 1, x, y}); await executeServerCommand('touch', {type: 'up', id: 1, x, y}); } else await executeServerCommand('mouse', {type: 'click', x, y});
      await frames(2);
    };
    const tile = menu().querySelector('.tile[data-name="pt.five"]');
    tile.scrollIntoView({block: 'nearest'});
    await tap(tile);
    const root = () => menu().querySelector('.pk > div').shadowRoot;
    expect(await until(() => titles(root()).length === 5)).to.equal(true);
    await tap(rowsOf(root())[3]);
    expect(await until(() => ran.length)).to.equal(true);
    expect(ran).to.deep.equal([{v: 'd'}]);
  });

  it('the thresholds are data: PLAN.search moves a 5-option choice to the searched list', async () => {
    const was = PLAN.search, ran = [];
    PLAN.search = 4;
    try {
      offs.push(ui.commands.register({name: 'r.five', label: 'Pick five', group: 'Params', run: v => ran.push(v), params: [{id: 'v', label: 'Letter', type: 'choice', default: 'c', options: ['a', 'b', 'c', 'd', 'e'].map(v => ({value: v, label: v.toUpperCase()}))}]}));
      palette.open('pick five');
      await clickRow(palette.pick.host.shadowRoot, 'Pick five');
      const root = palette.pick.host.shadowRoot;
      expect(await until(() => field(root).placeholder === 'Search Letter…')).to.equal(true);
      expect(await until(() => titles(root)[0] === 'C'), 'the current value first').to.equal(true);
    } finally { PLAN.search = was; }
  });
});
