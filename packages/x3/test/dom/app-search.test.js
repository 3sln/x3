import {expect} from 'chai';
import {sendKeys} from '@web/test-runner-commands';
import {install} from '../../src/core/install.js';
import {lexical, install as installSearch} from '../../src/compositions/app-search/index.js';
import {semantic, hybrid} from '../../src/compositions/app-search/engines.js';
import {cell, derive} from '../../src/internal/cells.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 1500) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(10); return !!fn(); };

const ui = install(document);
const search = installSearch(ui);
const cleanup = [];
const made = [];
afterEach(() => {
  for (const f of cleanup.splice(0)) f();
  for (const p of made.splice(0)) p.dispose();
  search.configure({engine: lexical()});
  localStorage.clear();
});

const provide = s => { cleanup.push(search.provide(s)); return s; };
const command = (name, def) => { cleanup.push(ui.commands.register({name, label: name, ...def})); };
const mk = (o = {}) => {
  const accepted = [];
  const p = search.pick({announce: 20, onPick: (row, meta) => accepted.push({id: row.id, ...meta}), ...o});
  made.push(p);
  p.accepted = accepted;
  return p;
};
const rowsOf = p => [...p.list.querySelectorAll('.row')];
const titles = p => rowsOf(p).map(r => r.querySelector('.t').textContent);
const heads = p => [...p.list.querySelectorAll('.hd')].map(h => h.firstChild.textContent);
const type = (p, text) => { p.input.value = text; p.input.dispatchEvent(new InputEvent('input', {bubbles: true, composed: true})); };
const key = (p, k, init = {}) => {
  const e = new KeyboardEvent('keydown', {key: k, bubbles: true, composed: true, cancelable: true, ...init});
  p.input.dispatchEvent(e);
  return e;
};
const status = async p => { await sleep(40); return p.status.textContent; };

const books = [
  {id: 'cafe', title: 'Café Society', keywords: 'coffee'},
  {id: 'fuzzy', title: 'FuzzyThing'},
  {id: 'zed', title: 'Zed'},
];

describe('search: the registry', () => {
  it('install(ui) returns the search driver and defines <x3-app-search>; ui gains nothing', () => {
    expect(search.provide).to.be.a('function');
    expect(installSearch(ui)).to.equal(search);
    expect('search' in ui).to.equal(false);
    expect(customElements.get('x3-app-search')).to.be.a('function');
  });

  it('ui.prefs is a source from the start: preferences are searchable with no provide()', async () => {
    expect(search.sources().map(s => s.id)).to.include('preferences');
    cleanup.push(ui.prefs.define({id: 't.contrast', label: 'High contrast', type: 'toggle', default: false}));
    const p = mk();
    p.open('contrast');
    expect(await until(() => titles(p).includes('High contrast'))).to.equal(true);
  });

  it('the same id stacks: the newest is live, disposing pops back to the one beneath', () => {
    const a = search.provide({id: 'dup', label: 'A', search: () => []});
    const b = search.provide({id: 'dup', label: 'B', search: () => []});
    const dup = () => search.sources().filter(s => s.id === 'dup'); // the built-in preferences source is there too
    expect(dup().map(s => s.label)).to.deep.equal(['B']);
    b();
    expect(dup().map(s => s.label), 'popped back to A').to.deep.equal(['A']);
    a();
    expect(dup()).to.deep.equal([]);
    b(); // disposing twice is harmless
  });

  it('sources are sections: no score is compared across them, order decides', async () => {
    provide({id: 'low', label: 'Low', order: 1, search: () => [{id: 1, title: 'Zebra', score: 99}]});
    provide({id: 'high', label: 'High', order: 5, search: () => [{id: 2, title: 'Apple', score: 1}]});
    const p = mk();
    p.open('e');
    await sleep(20);
    expect(heads(p)).to.deep.equal(['High', 'Low']);
    expect(titles(p)).to.deep.equal(['Apple', 'Zebra']);
  });

  it('a streaming retrieving source appends, and a pick accepts through open()', async () => {
    const opened = [];
    provide({id: 's', label: 'Stream', open: (doc, row) => opened.push(row.id), async *search() { yield [{id: 1, title: 'first'}]; await sleep(10); yield {rows: [{id: 2, title: 'second'}]}; }});
    const p = mk();
    p.open('x');
    expect(await until(() => titles(p).length === 2)).to.equal(true);
    key(p, 'Enter');
    await sleep(10);
    expect(opened).to.deep.equal([1]);
    expect(p.accepted[0]).to.include({id: 1, source: 's'});
  });

  it('adding a source while open re-runs the search; ticks do not', async () => {
    let runs = 0;
    provide({id: 'a', label: 'A', search: () => { runs++; return [{id: 1, title: 'one'}]; }});
    const p = mk();
    p.open('o');
    await sleep(10);
    provide({id: 'b', label: 'B', search: () => [{id: 2, title: 'two'}]});
    await sleep(30);
    expect(titles(p)).to.deep.equal(['one', 'two']);
    expect(runs).to.equal(2);
  });

  it('`sources` limits a pick to the ids it names', async () => {
    provide({id: 'a', label: 'A', search: () => [{id: 1, title: 'one'}]});
    provide({id: 'b', label: 'B', search: () => [{id: 2, title: 'two'}]});
    const p = mk({sources: ['b']});
    p.open('o');
    await sleep(10);
    expect(titles(p)).to.deep.equal(['two']);
  });
});

describe('search: the failure contract (components review bugs 9-11)', () => {
  it('a failing source reads "unavailable", never "No results", and the live region says so', async () => {
    provide({id: 'cat', label: 'Catalogue', search: async () => { await sleep(5); throw new Error('503'); }});
    const p = mk();
    p.open('q');
    expect(await until(() => p.list.querySelector('.err'))).to.equal(true);
    expect(p.list.querySelector('.err').textContent).to.equal('Catalogue: unavailable (503)');
    expect(p.list.querySelector('.empty'), 'not "No results"').to.equal(null);
    expect(await status(p)).to.contain('Catalogue unavailable');
  });

  it('a hanging source shows "still searching…", times out, and does not hold back the others', async () => {
    provide({id: 'h', label: 'Archive', slowAfter: 40, timeout: 140, search: () => new Promise(() => {})});
    provide({id: 'ok', label: 'Fine', order: -1, search: () => [{id: 1, title: 'fine'}]});
    const p = mk();
    p.open('q');
    expect(titles(p)).to.deep.equal(['fine']);
    expect(await until(() => p.list.querySelector('.slow')?.textContent === 'still searching…')).to.equal(true);
    expect(await until(() => p.list.querySelector('.err')?.textContent === 'Archive: timed out', 700)).to.equal(true);
    expect(await status(p)).to.contain('Archive timed out');
    expect(titles(p)).to.deep.equal(['fine']);
  });

  it('hybrid with a failing embed() finalises: lexical rows, a note, nothing pending, Enter works', async () => {
    search.configure({engine: hybrid([lexical(), semantic({embed: async () => { throw new Error('model not loaded'); }})])});
    provide({id: 'books', label: 'Books', documents: () => books});
    const p = mk();
    p.open('cafe');
    expect(await until(() => p.list.querySelector('.err.note'), 2000)).to.equal(true);
    expect(titles(p)).to.deep.equal(['Café Society']);
    expect(p.list.querySelector('.err.note').textContent).to.equal('Semantic unavailable');
    expect(p.list.querySelector('.spin').hidden, 'the section is final').to.equal(true);
    key(p, 'Enter');
    await sleep(10);
    expect(p.accepted.map(a => a.id)).to.deep.equal(['cafe']);
  });

  it('hybrid with a working embed fuses the engines in one section', async () => {
    const embed = async t => [/coffee|cafe/i.test(t) ? 1 : 0, /fuzz/i.test(t) ? 1 : 0, 0.01];
    search.configure({engine: hybrid([lexical(), semantic({embed})])});
    provide({id: 'books', label: 'Books', documents: () => books});
    const p = mk();
    p.open('coffee');
    expect(await until(() => p.list.querySelector('.spin')?.hidden)).to.equal(true);
    expect(titles(p)).to.deep.equal(['Café Society']);
    expect(p.list.querySelector('.err')).to.equal(null);
  });

  it('a document source whose index fails is unavailable, then recovers on the next query', async () => {
    let fail = true;
    provide({id: 'books', label: 'Books', documents: () => { if (fail) throw new Error('db closed'); return books; }});
    const p = mk();
    p.open('cafe');
    expect(await until(() => p.list.querySelector('.err'))).to.equal(true);
    expect(p.list.querySelector('.err').textContent).to.equal('Books: unavailable (db closed)');
    fail = false;
    type(p, 'caf');
    expect(await until(() => titles(p).length === 1)).to.equal(true);
  });
});

describe('search: engines', () => {
  it('document sources use the lexical engine by default: accents, prefixes, fuzzy', async () => {
    provide({id: 'books', label: 'Books', documents: () => books, toRow: d => ({id: d.id, title: d.title, subtitle: 'book'})});
    const p = mk();
    p.open('CAFE');
    expect(await until(() => titles(p).length === 1)).to.equal(true);
    expect(p.list.querySelector('mark').textContent, 'the match is highlighted').to.equal('Café');
    type(p, 'fzy');
    expect(await until(() => titles(p)[0] === 'FuzzyThing')).to.equal(true);
  });

  it('refresh(id) indexes the source again; configure({engine}) swaps the engine', async () => {
    let data = [{id: 1, title: 'alpha'}];
    provide({id: 'd', label: 'D', documents: () => data});
    const p = mk();
    p.open('a');
    expect(await until(() => titles(p).length === 1)).to.equal(true);
    data = [{id: 1, title: 'alpha'}, {id: 2, title: 'able'}];
    search.refresh('d');
    expect(await until(() => titles(p).length === 2)).to.equal(true);
    const calls = [];
    search.configure({engine: {id: 'x', index() {}, query: (t, o) => { calls.push(o.source); return [{id: 2, score: 1}]; }}});
    expect(await until(() => titles(p).join() === 'able')).to.equal(true);
    expect(calls).to.include('d');
  });

  it('a source can name its own engine', async () => {
    provide({id: 'sem', label: 'Sem', engine: {id: 'x', index() {}, query: () => [{id: 'b', score: 1}]}, documents: () => [{id: 'a', title: 'a'}, {id: 'b', title: 'bee'}]});
    const p = mk();
    p.open('zzz');
    expect(await until(() => titles(p)[0] === 'bee')).to.equal(true);
  });
});

describe('search: commands, top hit and ">"', () => {
  it('the top hit comes only from available commands, and is there at the first paint', async () => {
    command('t.zoom', {label: 'Zoom to fit', run() {}});
    command('t.zoomed', {label: 'Zoom everything', when: ui.flags.cell('never.true'), run() {}});
    await sleep(10);
    const p = mk({commands: true});
    p.open();
    type(p, 'zoom');
    expect(heads(p)[0], 'painted synchronously, before any await').to.equal('Top hit');
    expect(titles(p)[0]).to.equal('Zoom to fit');
    await sleep(30);
    expect(titles(p).filter(t => t === 'Zoom everything'), 'unavailable commands are hidden').to.deep.equal([]);
    expect(heads(p), 'the top hit is not listed again under Commands').to.deep.equal(['Top hit']);
  });

  it('the top hit is listed once: Commands leaves it out and keeps the rest (shell trial)', async () => {
    command('t.another', {label: 'Sign in to another account', run() {}});
    command('t.out', {label: 'Sign out of this account', run() {}});
    await sleep(10);
    const p = mk({commands: true});
    p.open();
    type(p, 'sign in');
    await sleep(60);
    expect(heads(p)).to.deep.equal(['Top hit', 'Commands']);
    expect(titles(p).filter(t => t === 'Sign in to another account'), 'once').to.have.length(1);
    type(p, 'account');
    await sleep(60);
    const t = titles(p);
    expect(new Set(t).size, `no row twice: ${t}`).to.equal(t.length);
  });

  it('a command that is not available never becomes the top hit even with an exact title', async () => {
    command('t.exact', {label: 'Exact', when: ui.flags.cell('never.true'), run() {}});
    await sleep(10);
    const p = mk({commands: true});
    p.open('Exact');
    await sleep(40);
    expect(heads(p)).to.not.include('Top hit');
  });

  it('a source row that duplicates a shown command (same href, or dedupe = its name) is dropped (review D8)', async () => {
    command('go.deck.es', {label: 'Spanish verbs', href: '#/deck/es', run() {}});
    command('go.deck.jp', {label: 'Japanese kana', run() {}});
    provide({id: 'decks', label: 'Decks', documents: () => [
      {id: 'es', title: 'Spanish verbs', href: '#/deck/es'}, {id: 'jp', title: 'Japanese kana', dedupe: 'go.deck.jp'}, {id: 'sp', title: 'Spanish nouns'}]});
    provide({id: 'remote', label: 'Remote', search: async () => [{id: 'r1', title: 'Spanish verbs', href: '#/deck/es'}, {id: 'r2', title: 'Spanish idioms'}]});
    const p = mk({commands: true});
    p.open('spanish');
    expect(await until(() => heads(p).includes('Decks') && heads(p).includes('Remote'))).to.equal(true);
    expect(titles(p).filter(t => t === 'Spanish verbs')).to.have.length(1, 'the top hit only: Commands and neither source repeat it');
    expect(titles(p)).to.include.members(['Spanish nouns', 'Spanish idioms']);
    type(p, 'kana');
    expect(await until(() => titles(p).includes('Japanese kana'))).to.equal(true);
    await sleep(30);
    expect(titles(p).filter(t => t === 'Japanese kana')).to.have.length(1, 'the Commands row only (no top hit for a mid-title word)');
    const q = mk({sources: ['decks']}); // without commands nothing is dropped
    q.open('spanish');
    expect(await until(() => titles(q).includes('Spanish verbs'))).to.equal(true);
  });

  it('">" narrows to commands, and an empty ">" suggests some', async () => {
    command('t.alpha', {label: 'Alpha run', run() {}});
    provide({id: 'books', label: 'Books', documents: () => [{id: 1, title: 'Alpha book'}]});
    const p = mk({commands: true});
    p.open('alpha');
    expect(await until(() => heads(p).includes('Books'))).to.equal(true);
    type(p, '>alpha');
    expect(await until(() => !heads(p).includes('Books') && titles(p).includes('Alpha run'))).to.equal(true);
    expect(heads(p)).to.deep.equal(['Commands']);
    type(p, '>');
    expect(await until(() => titles(p).length > 0)).to.equal(true);
    expect(heads(p)).to.deep.equal(['Commands']);
  });

  it('closed and opened again in the same turn (before the dialog\'s close event), it still finds commands', async () => {
    cleanup.push(ui.commands.register({name: 't.go', label: 'Go there', run() {}}));
    const p = mk({commands: true, presentation: 'dialog'});
    for (let i = 0; i < 4; i++) {
      p.open('>go there');
      expect(await until(() => titles(p).includes('Go there')), `open ${i + 1}`).to.equal(true);
      p.close(); // the close event is queued: the next open comes first
    }
  });

  it('accepting a command runs it with source "search" and closes; a command row never shows a switch, only its label', async () => {
    const ran = [];
    const on = cell(false);
    cleanup.push(ui.commands.register({name: 't.go', label: 'Go there', run: () => { ran.push('go'); }}));
    cleanup.push(ui.commands.register({name: 't.flag', label: derive([on], v => (v ? 'Unflag it' : 'Flag it')), run: () => { on.update(v => !v); ran.push('flag'); }}));
    ui.commands.addEventListener('invoke', e => ran.push(e.detail.source), {once: true});
    const p = mk({commands: true, presentation: 'dialog'});
    p.open('>flag');
    expect(await until(() => titles(p).includes('Flag it'))).to.equal(true);
    const row = rowsOf(p).find(r => r.textContent.includes('Flag it'));
    expect(row.querySelector('.sw'), 'a command holds no state: no switch').to.equal(null);
    expect(row.hasAttribute('aria-checked')).to.equal(false);
    key(p, 'Enter');
    expect(await until(() => on.getValue() === true), 'it ran').to.equal(true);
    expect(await until(() => !p.isOpen), 'and closed').to.equal(true);
    expect(ui.commands.get('t.flag').label, 'the label follows the app\'s cell').to.equal('Unflag it');
    p.open('>go there');
    expect(await until(() => titles(p).includes('Go there'))).to.equal(true);
    key(p, 'Enter');
    await sleep(30);
    expect(ran).to.include('go');
    expect(ran).to.include('search');
    expect(p.isOpen).to.equal(false);
  });

});

describe('app search: <x3-app-search> and search.open()', () => {
  const mount = (html = '<x3-app-search commands keys=""></x3-app-search>') => {
    const host = document.createElement('div');
    host.innerHTML = `<button id="before">before</button>${html}<button id="after">after</button>`;
    document.body.append(host);
    cleanup.push(() => host.remove());
    return host;
  };

  it('is inline: the field and its results are visible, no dialog, no Tab trap', async () => {
    provide({id: 'a', label: 'A', search: () => [{id: 1, title: 'one'}, {id: 2, title: 'two'}]});
    const host = mount();
    const el = host.querySelector('x3-app-search');
    const p = el.pick;
    expect(p.dialog, 'inline has no dialog').to.equal(null);
    expect(p.input.getRootNode().host.parentElement).to.equal(el);
    type(p, 'o');
    await sleep(20);
    expect(titles(p)).to.deep.equal(['one', 'two']);
    // The shell never handles Tab: not prevented, so focus can leave in both directions.
    expect(key(p, 'Tab').defaultPrevented).to.equal(false);
    expect(key(p, 'Tab', {shiftKey: true}).defaultPrevented).to.equal(false);
    p.input.focus();
    await sendKeys({press: 'Tab'});
    expect(document.activeElement.id, 'real Tab leaves the field').to.equal('after');
    p.input.focus();
    await sendKeys({press: 'Shift+Tab'});
    expect(document.activeElement.id).to.equal('before');
  });

  it('inline is collapsed until focus or typing; Escape and blur collapse; Tab is still free', async () => {
    provide({id: 'a', label: 'A', search: () => [{id: 1, title: 'one'}], minQuery: 0});
    const host = mount();
    const p = host.querySelector('x3-app-search').pick, shown = () => p.list.getBoundingClientRect().height > 0;
    expect(shown(), 'nothing in page flow on connect').to.equal(false);
    p.input.focus();
    await sleep(30);
    expect(shown(), 'focus expands').to.equal(true);
    key(p, 'Escape');
    expect(shown(), 'Escape collapses').to.equal(false);
    p.input.focus();
    type(p, 'o');
    await sleep(30);
    expect(shown(), 'typing expands').to.equal(true);
    await sendKeys({press: 'Tab'});
    await sleep(20);
    expect(document.activeElement.id, 'Tab leaves').to.equal('after');
    expect(shown(), 'blur collapses').to.equal(false);
  });

  it('a hidden inline field hands its key to the palette command when one is loaded', async () => {
    const host = mount('<x3-app-search style="display:none" keys="Mod+Alt+F7"></x3-app-search>');
    let opened = 0;
    command('palette.open', {label: 'Palette', run() { opened++; }});
    await ui.commands.invoke('appSearch.open');
    expect(opened).to.equal(1);
    host.remove();
  });

  it('picking a row fires x3-pick from the element and clears the inline field', async () => {
    provide({id: 'a', label: 'A', search: () => [{id: 1, title: 'one'}]});
    const host = mount('<x3-app-search keys=""></x3-app-search>');
    const el = host.querySelector('x3-app-search');
    const picked = [];
    el.addEventListener('x3-pick', e => picked.push(e.detail));
    type(el.pick, 'o');
    await sleep(20);
    key(el.pick, 'Enter');
    await sleep(20);
    expect(picked.map(d => [d.source, d.row.id])).to.deep.equal([['a', 1]]);
    expect(el.pick.input.value).to.equal('');
  });

  it('`keys` registers a command that focuses the field; removing the element unregisters it', async () => {
    const host = mount('<x3-app-search keys="Mod+Alt+F9" id="finder"></x3-app-search>');
    const el = host.querySelector('x3-app-search');
    expect(ui.commands.has('appSearch.open.finder')).to.equal(true);
    await ui.commands.invoke('appSearch.open.finder');
    expect(el.pick.input.getRootNode().activeElement).to.equal(el.pick.input);
    host.remove();
    expect(ui.commands.has('appSearch.open.finder')).to.equal(false);
    expect(document.querySelectorAll('div[data-x3-surface]').length, 'the pick is disposed with the element').to.equal(0);
  });

  it('two elements with the same name stack: removing the second does not orphan the first', async () => {
    const a = mount('<x3-app-search keys="Mod+Alt+F8"></x3-app-search>');
    const b = mount('<x3-app-search keys="Mod+Alt+F8"></x3-app-search>');
    expect(ui.commands.depth('appSearch.open')).to.equal(2);
    b.remove();
    expect(ui.commands.has('appSearch.open'), 'the first is still live').to.equal(true);
    a.remove();
    expect(ui.commands.has('appSearch.open')).to.equal(false);
  });

  it('presentation="dialog" opens a modal from open(); Escape closes', async () => {
    provide({id: 'a', label: 'A', search: () => [{id: 1, title: 'one'}]});
    const host = mount('<x3-app-search presentation="dialog" keys=""></x3-app-search>');
    const el = host.querySelector('x3-app-search');
    el.open('o');
    expect(el.pick.isOpen).to.equal(true);
    await sleep(20);
    expect(titles(el.pick)).to.deep.equal(['one']);
    await sendKeys({press: 'Escape'});
    expect(await until(() => !el.pick.isOpen)).to.equal(true);
  });

  it('search.open() opens the shared dialog with commands, and again reuses it', async () => {
    command('t.open-me', {label: 'Open me', run() {}});
    await sleep(10);
    const p = search.open('open');
    made.push(p);
    expect(p.isOpen).to.equal(true);
    expect(await until(() => titles(p).includes('Open me'))).to.equal(true);
    p.close();
    await sleep(20);
    expect(search.open('x')).to.equal(p);
    p.close();
  });
});

describe('search: IME', () => {
  it('no source runs mid-composition; one query on the committed text', async () => {
    const seen = [];
    provide({id: 'a', label: 'A', search: t => { seen.push(t); return [{id: 1, title: t}]; }});
    const p = mk();
    p.open();
    await sleep(10);
    seen.length = 0;
    p.input.dispatchEvent(new CompositionEvent('compositionstart', {bubbles: true, composed: true}));
    for (const t of ['に', 'にほ', 'にほん']) {
      p.input.value = t;
      p.input.dispatchEvent(new InputEvent('input', {isComposing: true, bubbles: true, composed: true}));
    }
    await sleep(30);
    expect(seen, 'nothing ran while composing').to.deep.equal([]);
    const input = p.input;
    p.input.value = '日本';
    p.input.dispatchEvent(new CompositionEvent('compositionend', {bubbles: true, composed: true}));
    await sleep(30);
    expect(seen).to.deep.equal(['日本']);
    expect(p.input === input, 'the input was never replaced').to.equal(true);
  });
});

describe('search: round-1 trial fixes', () => {
  const mount = html => {
    const host = document.createElement('div');
    host.innerHTML = `<button id="before">before</button>${html}<button id="after">after</button>`;
    document.body.append(host);
    cleanup.push(() => host.remove());
    return host;
  };

  it('a source that fails after the first rows settled still reads "unavailable" beside them', async () => {
    provide({id: 'lib', label: 'Library', documents: () => books});
    provide({id: 'store', label: 'Store', slowAfter: 40, search: async () => { await sleep(150); throw new Error('offline'); }});
    const p = mk({settle: 30, recents: undefined});
    type(p, 'cafe');
    expect(await until(() => titles(p).includes('Café Society'))).to.equal(true);
    expect(await until(() => p.list.textContent.includes('Store: unavailable (offline)'), 2500)).to.equal(true);
    expect(titles(p), 'the library row did not move').to.deep.equal(['Café Society']);
    expect(heads(p)).to.deep.equal(['Library', 'Store']);
  });

  it('matches one transposition ("tieds" for "tides") and keeps abbreviations ("cfe")', async () => {
    provide({id: 'lib', label: 'Library', documents: () => [{id: 'tides', title: 'The Long Tides'}, {id: 'cafe', title: 'Café Society'}]});
    const p = mk();
    type(p, 'tieds');
    expect(await until(() => titles(p).includes('The Long Tides'))).to.equal(true);
    type(p, 'cfe');
    expect(await until(() => titles(p).includes('Café Society'))).to.equal(true);
  });

  it('the inline field reports aria-expanded and its active option only while it is open', async () => {
    provide({id: 'a', label: 'A', search: () => [{id: 1, title: 'one'}], minQuery: 0});
    const host = mount('<x3-app-search keys=""></x3-app-search>');
    const p = host.querySelector('x3-app-search').pick;
    expect(p.input.getAttribute('aria-expanded')).to.equal('false');
    p.input.focus();
    type(p, 'o');
    await sleep(30);
    expect(p.input.getAttribute('aria-expanded')).to.equal('true');
    expect(p.input.hasAttribute('aria-activedescendant')).to.equal(true);
    document.getElementById('after').focus();
    expect(p.input.getAttribute('aria-expanded')).to.equal('false');
    expect(p.input.hasAttribute('aria-activedescendant')).to.equal(false);
  });

  it('Mod+K from a control, then Escape out of the field, returns focus to that control', async () => {
    provide({id: 'a', label: 'A', search: () => [{id: 1, title: 'one'}], minQuery: 0});
    const host = mount('<x3-app-search keys="Mod+Alt+F8"></x3-app-search><button id="from">from</button>');
    const el = host.querySelector('x3-app-search');
    host.querySelector('#from').focus();
    await ui.commands.invoke('appSearch.open');
    expect(el.pick.input.getRootNode().activeElement).to.equal(el.pick.input);
    type(el.pick, 'o');
    await sleep(20);
    key(el.pick, 'Escape'); // clears
    expect(el.pick.input.value).to.equal('');
    key(el.pick, 'Escape'); // leaves
    expect(document.activeElement, 'back where it was').to.equal(host.querySelector('#from'));
  });

  it('on a compact touch screen a touch on the inline field opens the results as a sheet above the keyboard', async () => {
    const f = document.body.appendChild(document.createElement('iframe'));
    f.style.cssText = 'width:390px;height:600px;border:0';
    cleanup.push(() => f.remove());
    const u = install(f.contentDocument), srch = installSearch(u);
    f.contentWindow.matchMedia = q => ({matches: /coarse/.test(q), addEventListener() {}, removeEventListener() {}});
    cleanup.push(srch.provide({id: 'a', label: 'A', search: () => [{id: 1, title: 'one'}], minQuery: 0}));
    f.contentDocument.body.innerHTML = '<x3-app-search keys=""></x3-app-search>';
    const el = f.contentDocument.querySelector('x3-app-search');
    expect(el.pick.dialog, 'inline by default').to.equal(null);
    const down = new f.contentWindow.MouseEvent('mousedown', {bubbles: true, cancelable: true});
    el.pick.input.dispatchEvent(down);
    expect(down.defaultPrevented, 'the inline field does not take the touch').to.equal(true);
    el.pick.input.dispatchEvent(new f.contentWindow.MouseEvent('click', {bubbles: true}));
    const sheet = el.sheet();
    expect(sheet?.dialog?.open, 'a sheet opened').to.equal(true);
    expect(sheet.dialog.dataset.presentation).to.equal('sheet');
    sheet.close();
    // a fine pointer keeps the inline field
    f.contentWindow.matchMedia = () => ({matches: false});
    const again = new f.contentWindow.MouseEvent('mousedown', {bubbles: true, cancelable: true});
    el.pick.input.dispatchEvent(again);
    expect(again.defaultPrevented).to.equal(false);
    sheet.close();
    el.pick.input.dispatchEvent(new f.contentWindow.MouseEvent('click', {bubbles: true}));
    expect(sheet.dialog.open, 'a fine pointer does not open the sheet').to.equal(false);
    el.remove();
  });
});

describe('search: round-2 trial fixes', () => {
  const deep = () => { let a = document.activeElement; while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement; return a; };
  const shadowOpener = () => {
    const host = document.body.appendChild(document.createElement('div'));
    const btn = host.attachShadow({mode: 'open'}).appendChild(document.createElement('button'));
    btn.textContent = 'opener';
    cleanup.push(() => host.remove());
    return btn;
  };
  const mount = html => {
    const host = document.createElement('div');
    host.innerHTML = html;
    document.body.append(host);
    cleanup.push(() => host.remove());
    return host;
  };

  it('Mod+K from a control inside a shadow root, then Escape, Escape, returns focus to that control', async () => {
    provide({id: 'a', label: 'A', search: () => [{id: 1, title: 'one'}], minQuery: 0});
    const el = mount('<x3-app-search keys="Mod+Alt+F8"></x3-app-search>').querySelector('x3-app-search');
    const btn = shadowOpener();
    btn.focus();
    await ui.commands.invoke('appSearch.open');
    expect(deep()).to.equal(el.pick.input);
    type(el.pick, 'o');
    await sleep(20);
    key(el.pick, 'Escape'); // clears
    expect(el.pick.input.value).to.equal('');
    key(el.pick, 'Escape'); // leaves
    expect(deep(), 'back on the shadow-root opener').to.equal(btn);
  });

  it('the first Escape on an empty inline field closes it, whether or not Mod+K came from a control', async () => {
    provide({id: 'a', label: 'A', search: () => [{id: 1, title: 'one'}], minQuery: 0});
    const el = mount('<x3-app-search keys=""></x3-app-search>').querySelector('x3-app-search');
    el.pick.input.focus();
    expect(el.pick.input.value).to.equal('');
    key(el.pick, 'Escape');
    expect(deep(), 'focus left the field').to.not.equal(el.pick.input);
    expect(el.pick.input.getAttribute('aria-expanded')).to.equal('false');
  });

  it('a dialog search opened from a shadow-root control restores focus on close', async () => {
    provide({id: 'a', label: 'A', search: () => [{id: 1, title: 'one'}], minQuery: 0});
    const btn = shadowOpener();
    btn.focus();
    const p = mk({commands: true, presentation: 'dialog'});
    p.open();
    await until(() => p.dialog.open);
    p.close();
    expect(await until(() => deep() === btn)).to.equal(true);
  });

  it('landscape phone: touching the inline field opens the results as a sheet that stays above the keyboard', async () => {
    const f = document.body.appendChild(document.createElement('iframe'));
    f.style.cssText = 'width:844px;height:390px;border:0';
    cleanup.push(() => f.remove());
    const u = install(f.contentDocument), srch = installSearch(u);
    f.contentWindow.matchMedia = q => ({matches: /coarse/.test(q), addEventListener() {}, removeEventListener() {}});
    cleanup.push(srch.provide({id: 'a', label: 'A', search: () => [{id: 1, title: 'one'}], minQuery: 0}));
    f.contentDocument.body.innerHTML = '<x3-app-search keys=""></x3-app-search>';
    const el = f.contentDocument.querySelector('x3-app-search');
    expect(u.env().compact, 'wide, so not the compact breakpoint').to.equal(false);
    const down = new f.contentWindow.MouseEvent('mousedown', {bubbles: true, cancelable: true});
    el.pick.input.dispatchEvent(down);
    expect(down.defaultPrevented, 'no focus on the inline field').to.equal(true);
    el.pick.input.dispatchEvent(new f.contentWindow.MouseEvent('click', {bubbles: true}));
    const sheet = el.sheet();
    expect(sheet?.dialog?.open, 'a sheet opened').to.equal(true);
    sheet.host.style.setProperty('--x3-keyboard-inset', '190px'); // on the host: the page's own viewport tracker owns the root's
    await sleep(500);
    expect(sheet.dialog.getBoundingClientRect().bottom, 'above the keyboard').to.be.at.most(390 - 190 + 1);
    sheet.close();
    // a tall touch screen (a tablet) keeps the inline field
    f.style.height = '700px';
    const again = new f.contentWindow.MouseEvent('mousedown', {bubbles: true, cancelable: true});
    el.pick.input.dispatchEvent(again);
    expect(again.defaultPrevented).to.equal(false);
    el.remove();
  });
});
