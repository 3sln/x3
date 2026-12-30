// Keys and focus around a text: a card beside it (`<x3-popover beside>`), letters typed before a field is there
// (@3sln/x3/early-keys), Escape in a field of a dialog's form; and the palette's coverage check and the search's own key.
import {expect} from 'chai';
import {sendKeys} from '@web/test-runner-commands';
import {install} from '../../src/core/install.js';
import {earlyKeys} from '../../src/core/early-keys.js';
import {install as installFields} from '../../src/compositions/adaptive-fields/index.js';
import {install as installSearch} from '../../src/compositions/app-search/index.js';
import {uncovered} from '../../src/compositions/command-palette/check.js';
import {cell} from '../../src/internal/cells.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 2500) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(15); return !!fn(); };
const ui = install(document);
const made = [];
afterEach(() => { for (const f of made.splice(0).reverse()) f(); });
const put = html => { const d = document.createElement('div'); d.innerHTML = html; document.body.append(d); made.push(() => d.remove()); return d; };
const at = () => document.activeElement?.id;

describe('<x3-popover beside>', () => {
  const card = async (inner = '<button id="fix">Use it</button><button id="skip">Skip</button>') => {
    const d = put(`<textarea id="text">one two</textarea><x3-popover id="note" beside label="Spelling">${inner}</x3-popover>`), t = d.querySelector('textarea'), pop = d.querySelector('x3-popover');
    t.focus();
    t.setSelectionRange(7, 7);
    pop.show(t);
    await until(() => pop.open);
    await sleep(60);
    return {t, pop};
  };
  it('the focus stays in the text; Tab goes in and past the end comes back; letters go into the text, Space stays the button\'s', async () => {
    const {t, pop} = await card();
    let pressed = 0;
    pop.querySelector('#fix').addEventListener('click', () => { pressed++; });
    expect(at()).to.equal('text');
    await sendKeys({type: '!'});
    expect([t.value, pop.open]).to.deep.equal(['one two!', true]);
    await sendKeys({press: 'Tab'});
    expect(at()).to.equal('fix');
    await sendKeys({press: 'Space'});
    expect([pressed, at()]).to.deep.equal([1, 'fix']);
    await sendKeys({press: 'x'});
    expect([at(), t.value]).to.deep.equal(['text', 'one two!x']);
    await sendKeys({press: 'Tab'});
    await sendKeys({press: 'Tab'});
    expect(at()).to.equal('skip');
    await sendKeys({press: 'Tab'});
    expect(at()).to.equal('text');
    await sendKeys({press: 'Escape'});
    expect(await until(() => !pop.open)).to.equal(true);
    expect(at()).to.equal('text');
  });
  it('an autofocus in the card does not take it, but is where Tab goes', async () => {
    await card('<button id="skip">Skip</button><button id="fix" autofocus>Use it</button>');
    expect(at()).to.equal('text');
    await sendKeys({press: 'Tab'});
    expect(at()).to.equal('fix');
  });
  it('closing it gives the focus back to where a key led in from', async () => {
    const {pop} = await card(), bar = put('<button id="bar">Next problem</button>').firstChild;
    bar.focus();
    await sendKeys({press: 'Shift'});
    pop.querySelector('#fix').focus();
    await sendKeys({press: 'Escape'});
    expect(await until(() => !pop.open)).to.equal(true);
    expect(at()).to.equal('bar');
  });
});

describe('early keys', () => {
  it('keeps what is typed before the field is there, from the page\'s commands too, and puts it in', async () => {
    let ran = 0, edits = 0;
    made.push(ui.commands.register({name: 'early.x', label: 'X', keys: 'a', run() { ran++; }}));
    document.activeElement?.blur();
    const early = earlyKeys(document);
    await sendKeys({type: 'catsy'});
    await sendKeys({press: 'Backspace'});
    expect([early.text, ran]).to.deep.equal(['cats', 0]);
    const f = put('<input id="q" value="my ">').firstChild;
    f.addEventListener('input', () => { edits++; });
    early.into(f);
    expect([f.value, at(), edits]).to.deep.equal(['my cats', 'q', 1]);
    await sendKeys({type: '!'});
    expect(f.value).to.equal('my cats!');
    f.blur();
    await sendKeys({press: 'a'});
    expect(ran, 'let go').to.equal(1);
  });
  it('an editable element takes them too, and dropped letters are gone', async () => {
    const early = earlyKeys(document);
    await sendKeys({type: 'hi'});
    const d = put('<div id="ed" contenteditable></div>').firstChild;
    early.into(d);
    expect(d.textContent).to.equal('hi');
    d.blur();
    const other = earlyKeys(document, {timeout: 60});
    await sendKeys({press: 'z'});
    await sleep(90);
    expect(other.text).to.equal('');
  });
  it('tells the app what was dropped, by the time or by drop(), and nothing when nothing was typed', async () => {
    const gone = [], dropped = t => gone.push(t);
    earlyKeys(document, {timeout: 60, dropped});
    await sendKeys({press: 'z'});
    await sleep(90);
    const b = earlyKeys(document, {dropped});
    await sendKeys({type: 'ab'});
    b.drop();
    b.drop();
    earlyKeys(document, {dropped}).drop();
    expect(gone).to.deep.equal(['z', 'ab']);
    expect([...document.querySelectorAll('body > input')].length, 'its field is gone').to.equal(0);
  });
  it('a composition that began early arrives whole: the field waits for its end', async () => {
    const early = earlyKeys(document), box = document.activeElement, f = put('<input id="q">').firstChild;
    expect(box.localName, 'a real field has the focus, so an input method can start').to.equal('input');
    box.dispatchEvent(new CompositionEvent('compositionstart'));
    box.value = 'に';
    const done = early.into(f);
    expect([f.value, document.activeElement === box]).to.deep.equal(['', true]);
    box.value = '日本';
    box.dispatchEvent(new CompositionEvent('compositionend', {data: '日本'}));
    await done;
    expect([f.value, at()]).to.deep.equal(['日本', 'q']);
  });
  it('a focused button keeps the focus until a letter comes', async () => {
    const b = put('<button id="btn">Go</button>').firstChild;
    b.focus();
    const early = earlyKeys(document);
    expect(at()).to.equal('btn');
    await sendKeys({type: 'hey'});
    expect(early.text).to.equal('hey');
    early.drop();
    expect(at()).to.equal('btn');
  });
});

it('Escape in a field with a draft cancels the dialog\'s form at once, without the draft', async () => {
  const d = put('<dialog aria-label="Name"><form method="dialog"><button>Save</button></form></dialog>'), dlg = d.firstChild, set = [], ac = new AbortController();
  const c = installFields(ui).control({id: 'n', type: 'text', label: 'Name'}, {cell: cell('Deck'), set: v => set.push(v), surface: 'panel', signal: ac.signal});
  dlg.querySelector('form').prepend(c);
  const done = ui.dialog(dlg).show();
  c.focus();
  await sendKeys({type: 'zz'});
  await sendKeys({press: 'Escape'});
  expect(await done).to.equal('');
  expect(set).to.deep.equal([]);
  ac.abort();
});

it('the search\'s own `keys` open it with no element on the page', async () => {
  const s = installSearch(ui, {keys: 'Mod+Alt+F6'});
  expect(ui.bindings.keysOf('appSearch.open')).to.deep.equal(['Mod+Alt+F6']);
  await ui.commands.invoke('appSearch.open');
  expect(await until(() => document.querySelector('x3-pick,dialog[open]') || ui.layers.top)).to.equal(true);
  s.dispose();
  expect(ui.commands.has('appSearch.open')).to.equal(false);
});

it('uncovered() lists the controls the palette does not find', () => {
  made.push(ui.commands.register([{name: 'c.save', label: 'Save', run() {}}, {name: 'c.out', label: 'Zoom out', run() {}}, {name: 'c.go', label: 'Library', href: '#lib', run() {}}, {name: 'c.hid', label: 'Secret', listed: false, run() {}}]));
  const root = put(`<button>Save</button><button data-command="c.out"></button><a href="#lib">Books</a>
    <button>Zoom in</button><button>Secret</button><button><svg></svg></button><button hidden>Gone</button>
    <form><button>Send</button></form><ul data-x3-no-command><li><button>My list</button></li></ul><button id="ig">Fine</button>`);
  expect(uncovered(ui, {root, ignore: el => el.id === 'ig'}).map(x => x.name)).to.deep.equal(['Zoom in', 'Secret', '']);
});

it('uncovered() reads the rows of closed menus, and asks the app\'s own search when it has one', () => {
  const root = put('<x3-menu><button>Rename</button><button hidden>Gone</button></x3-menu><button>Books</button>');
  expect(uncovered(ui, {root}).map(x => x.name)).to.deep.equal(['Rename', 'Books']);
  expect(uncovered(ui, {root, find: w => (/rename/i.test(w) ? ['Rename the chapter'] : ['A book'])}).map(x => x.name)).to.deep.equal(['Books']);
});

it('<x3-app-search> takes attributes set after it was inserted, once, with its text and focus', async () => {
  const s = installSearch(ui), el = document.createElement('x3-app-search');
  document.body.append(el);
  made.push(() => { el.remove(); s.dispose(); });
  expect(ui.commands.has('appSearch.open')).to.equal(true);
  el.id = 'decks'; el.setAttribute('placeholder', 'Find a deck'); el.setAttribute('keys', 'Mod+Alt+F7'); el.setAttribute('sources', 'decks');
  await sleep(0);
  expect(el.pick.input.placeholder).to.equal('Find a deck');
  expect([ui.commands.has('appSearch.open'), ui.bindings.keysOf('appSearch.open.decks')]).to.deep.equal([false, ['Mod+Alt+F7']]);
  expect(el.childElementCount, 'one field').to.equal(1);
  el.pick.input.focus();
  await sendKeys({type: 'sp'});
  el.setAttribute('placeholder', 'Find');
  await sleep(0);
  expect([el.pick.input.placeholder, el.pick.input.value, el.contains(document.activeElement)]).to.deep.equal(['Find', 'sp', true]);
});

describe('Escape', () => {
  it('in a field that a key led to: the page\'s own binding for it there goes first', async () => {
    const f = put('<div id="ed" contenteditable>text</div>').firstChild;
    let ended = 0;
    const holds = cell(true);
    made.push(ui.commands.register([{name: 'w.enter', label: 'Write', keys: 'F9', run: () => f.focus()}, {name: 'w.end', label: 'End the selection', keys: 'Escape', when: holds, allowInEditable: true, run() { ended++; holds.setValue(false); }}]));
    document.activeElement?.blur();
    await sendKeys({press: 'F9'});
    expect(at()).to.equal('ed');
    await sendKeys({press: 'Escape'});
    expect([ended, at()]).to.deep.equal([1, 'ed']);
    await sendKeys({press: 'Escape'});
    expect(ended, 'and then it is the way back').to.equal(1);
    expect(at()).to.not.equal('ed');
  });
  it('right as a menu opens closes it, not what is behind', async () => {
    const d = put('<button id="b">Open</button><x3-menu><button>One</button></x3-menu>'), m = d.querySelector('x3-menu'), b = d.firstChild;
    let seen = 0;
    d.addEventListener('keydown', () => { seen++; });
    b.focus();
    m.show(b);
    b.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true, cancelable: true, composed: true}));
    expect([m.open, seen]).to.deep.equal([false, 0]);
  });
  it('closes a popover whose button shows a tooltip that the focus brought; on the page the tooltip takes it', async () => {
    const d = put('<x3-popover label="Card"><button id="i" aria-label="Bold"><i></i></button></x3-popover>'), pop = d.firstChild, tip = () => document.querySelector('x3-tooltip:popover-open');
    pop.show({x: 200, y: 200});
    await sendKeys({press: 'Shift'});
    pop.querySelector('#i').focus({focusVisible: true});
    expect(await until(tip)).to.equal(true);
    await sendKeys({press: 'Escape'});
    expect(await until(() => !pop.open)).to.equal(true);
    expect(tip()).to.equal(null);
  });
});

describe('a popover and the focus', () => {
  it('show(anchor, {focus: true}) moves it in; as a sheet it leaves no tabindex behind; its label is no title over a heading', async () => {
    const d = put('<button id="b">Open</button><x3-popover label="Details"><h2>Budget</h2><button id="one">One</button><button id="two" autofocus>Two</button></x3-popover>'), pop = d.querySelector('x3-popover'), b = d.firstChild;
    b.focus();
    pop.show(b, {focus: true});
    expect(await until(() => at() === 'two')).to.equal(true);
    pop.hide();
    expect(await until(() => at() === 'b')).to.equal(true);
    pop.querySelector('#two').autofocus = false;
    pop.setAttribute('presentation', 'sheet');
    pop.show(b);
    expect(await until(() => document.activeElement === pop)).to.equal(true);
    expect([pop.shadowRoot.querySelector('.head').textContent, pop.getAttribute('aria-label')]).to.deep.equal(['', 'Details']);
    pop.hide();
    expect(await until(() => !pop.hasAttribute('tabindex'))).to.equal(true);
  });
  it('one opened while nothing had the focus (a pressed button in Safari) gives it to its button', async () => {
    const d = put('<button id="b">Open</button><x3-popover label="Details"><button id="one">One</button></x3-popover>'), pop = d.querySelector('x3-popover');
    document.activeElement?.blur();
    pop.show(d.firstChild, {focus: true});
    await until(() => at() === 'one');
    await sendKeys({press: 'Escape'});
    expect(await until(() => at() === 'b')).to.equal(true);
  });
  it('a tooltip goes with its button', async () => {
    const b = put('<button id="t" aria-label="Italic" style="position:fixed;left:200px;top:200px"><i></i></button>').firstChild, tip = () => document.querySelector('x3-tooltip:popover-open');
    await sendKeys({press: 'Shift'});
    b.focus({focusVisible: true});
    expect(await until(tip)).to.equal(true);
    b.remove();
    expect(await until(() => !tip())).to.equal(true);
  });
});

it('a button with words, an icon and an aria-label is as wide as its words; one too wide for its container breaks them', () => {
  const d = put(`<div style="inline-size:120px"><button class="x3-secondary" id="i" aria-label="Who says this"><x3-icon key="user"></x3-icon></button>
    <button class="x3-secondary" id="w" aria-label="Who says this"><x3-icon key="user"></x3-icon> Who says</button><button class="x3-secondary" id="l">Remove every chapter now</button></div>`), box = d.firstChild;
  const w = id => box.querySelector('#' + id).getBoundingClientRect();
  expect(w('i').width).to.equal(w('i').height);
  expect(w('w').width).to.be.above(80);
  expect(w('l').width).to.be.at.most(120);
  expect(w('l').height).to.be.above(w('i').height);
});
