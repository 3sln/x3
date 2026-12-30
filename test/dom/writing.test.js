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
  it('an autofocus in the card does not take it', async () => {
    await card('<button id="fix" autofocus>Use it</button>');
    expect(at()).to.equal('text');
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
