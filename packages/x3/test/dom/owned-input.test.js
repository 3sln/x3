// ownInput (core/owned-input.js): a field rendered from a store that answers late keeps what the person types.
import {expect} from 'chai';
import {sendKeys} from '@web/test-runner-commands';
import {ownInput} from '../../src/core/owned-input.js';
import {cell} from '../../src/internal/cells.js';
import {install} from '../../src/core/install.js';
import {install as installFields} from '../../src/compositions/adaptive-fields/index.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 3000) => {
  const t = performance.now();
  while (!fn() && performance.now() - t < ms) await sleep(10);
  return !!fn();
};

// A store that applies each action after a random 0-50 ms round trip, in the order the actions were sent (as a
// store behind one connection does), and tells its query; a query listener renders the field from it.
function slowStore(initial = '') {
  const value = cell(initial),
    queue = [];
  let at = 0;
  // a timer can fire a moment before an earlier one due at the same time: each delivers everything queued up to it
  const due = item => {
    while (queue.length) {
      const next = queue.shift();
      value.setValue(next.v);
      if (next === item) break;
    }
  };
  return {
    value,
    get busy() {
      return queue.length > 0;
    },
    dispatch(v) {
      at = Math.max(at, performance.now() + Math.random() * 50);
      const item = {v};
      queue.push(item);
      setTimeout(() => {
        if (queue.includes(item)) due(item);
      }, at - performance.now());
    },
  };
}

const mount = (tag = 'input', type = 'text') => {
  const el = document.createElement(tag);
  if (tag === 'input') el.type = type;
  document.body.append(el);
  return el;
};

// type `text` into the focused field at about 5 ms per key, while unrelated renders re-send the store's value
async function typeSlowly(el, ctl, store, text) {
  el.focus();
  const rerender = setInterval(() => ctl.set(store.value.getValue()), 3);
  try {
    for (const ch of text) {
      await sendKeys({type: ch});
      await sleep(5);
    }
  } finally {
    clearInterval(rerender);
  }
}

describe('ownInput', () => {
  afterEach(() => document.body.replaceChildren());

  for (const [tag, type, text] of [
    ['input', 'text', 'The quick brown fox jumps over 13 lazy dogs.'],
    ['input', 'search', 'owned input search'],
    ['input', 'email', 'someone@example.org'],
    ['input', 'url', 'https://example.org/a?b=c'],
    ['input', 'tel', '+44 20 7946 0958'],
    ['input', 'number', '1234567.25'],
    ['textarea', null, 'Several words in a textarea.'],
  ]) {
    it(`${tag}${type ? `[type=${type}]` : ''}: typing at 5 ms per key against a 0-50 ms store keeps the exact text`, async () => {
      const el = mount(tag, type),
        store = slowStore(),
        edits = [];
      const ctl = ownInput(el, {
        onEdit: v => {
          edits.push(v);
          store.dispatch(v);
        },
      });
      const off = store.value.onDirty(() => ctl.set(store.value.getValue()));
      ctl.set(store.value.getValue());
      await typeSlowly(el, ctl, store, text);
      expect(el.value).to.equal(text);
      expect(await until(() => !store.busy)).to.equal(true);
      await sleep(20);
      expect(el.value).to.equal(text);
      expect(store.value.getValue()).to.equal(text);
      expect(edits.at(-1)).to.equal(text);
      expect(ctl.value.getValue()).to.equal(text);
      off();
      ctl.dispose();
    });
  }

  it('the stale value rendered mid-typing is never written back (commit-only store)', async () => {
    const el = mount(),
      store = slowStore('start'),
      commits = [];
    const ctl = ownInput(el, {
      onCommit: v => {
        commits.push(v);
        store.dispatch(v);
      },
    });
    const off = store.value.onDirty(() => ctl.set(store.value.getValue()));
    ctl.set(store.value.getValue());
    el.focus();
    el.setSelectionRange(5, 5);
    await typeSlowly(el, ctl, store, ' and more');
    expect(el.value).to.equal('start and more');
    expect(commits).to.deep.equal([]);
    await sendKeys({press: 'Enter'});
    expect(commits).to.deep.equal(['start and more']);
    el.blur();
    expect(commits).to.have.length(1); // unchanged since the commit
    expect(await until(() => store.value.getValue() === 'start and more')).to.equal(true);
    expect(el.value).to.equal('start and more');
    off();
    ctl.dispose();
  });

  it('commits on blur, on Enter in a one-line field, on flush; Enter in a textarea is a new line', async () => {
    const commits = [];
    const el = mount(),
      ctl = ownInput(el, {onCommit: v => commits.push(v)});
    el.focus();
    await sendKeys({type: 'ab'});
    ctl.flush();
    await sendKeys({type: 'c'});
    await sendKeys({press: 'Enter'});
    await sendKeys({type: 'd'});
    el.blur();
    ctl.flush(); // nothing new
    expect(commits).to.deep.equal(['ab', 'abc', 'abcd']);
    ctl.dispose();
    const ta = mount('textarea'),
      tcommits = [],
      tctl = ownInput(ta, {onCommit: v => tcommits.push(v)});
    ta.focus();
    await sendKeys({type: 'x'});
    await sendKeys({press: 'Enter'});
    expect(tcommits).to.deep.equal([]);
    ta.blur();
    expect(tcommits).to.deep.equal(['x\n']);
    tctl.dispose();
  });

  it('IME: nothing is written or sent while composing; a held external value lands after compositionend', () => {
    const el = mount(),
      edits = [];
    const ctl = ownInput(el, {onEdit: v => edits.push(v)});
    ctl.set('hi ');
    el.focus();
    el.setSelectionRange(3, 3);
    el.dispatchEvent(new CompositionEvent('compositionstart', {data: ''}));
    el.value = 'hi n';
    el.dispatchEvent(
      new InputEvent('input', {inputType: 'insertCompositionText', data: 'n', isComposing: true}),
    );
    ctl.set('from elsewhere');
    el.value = 'hi ni';
    el.dispatchEvent(
      new InputEvent('input', {inputType: 'insertCompositionText', data: 'ni', isComposing: true}),
    );
    expect(el.value).to.equal('hi ni');
    expect(edits).to.deep.equal([]);
    ctl.flush(); // no commit mid-composition either
    // Chromium's order: the last input (still composing), then compositionend
    el.value = 'hi 你';
    el.dispatchEvent(
      new InputEvent('input', {inputType: 'insertCompositionText', data: '你', isComposing: true}),
    );
    el.dispatchEvent(new CompositionEvent('compositionend', {data: '你'}));
    expect(edits).to.deep.equal(['hi 你']);
    expect(el.value).to.equal('from elsewhere');
    ctl.dispose();
  });

  it('IME: an echo of an earlier edit held during composition is dropped; Firefox order sends one edit', () => {
    const el = mount(),
      edits = [];
    const ctl = ownInput(el, {onEdit: v => edits.push(v)});
    el.focus();
    el.value = 'a';
    el.dispatchEvent(new InputEvent('input', {inputType: 'insertText', data: 'a'}));
    el.dispatchEvent(new CompositionEvent('compositionstart', {data: ''}));
    el.value = 'ak';
    el.dispatchEvent(
      new InputEvent('input', {inputType: 'insertCompositionText', data: 'k', isComposing: true}),
    );
    ctl.set('a'); // the store answers the first edit, late
    el.value = 'aか';
    // Firefox's order: compositionend, then an input that is no longer composing
    el.dispatchEvent(new CompositionEvent('compositionend', {data: 'か'}));
    el.dispatchEvent(new InputEvent('input', {inputType: 'insertCompositionText', data: 'か'}));
    expect(el.value).to.equal('aか');
    expect(edits).to.deep.equal(['a', 'aか']);
    ctl.dispose();
  });

  it('an external change while focused updates the field and keeps the caret where the text around it stayed', () => {
    const el = mount(),
      ctl = ownInput(el);
    ctl.set('hello world');
    el.focus();
    el.setSelectionRange(5, 5); // after "hello"
    ctl.set('hello brave world'); // changed after the caret
    expect(el.value).to.equal('hello brave world');
    expect([el.selectionStart, el.selectionEnd]).to.deep.equal([5, 5]);
    ctl.set('oh, hello brave world'); // changed before the caret: it keeps its distance from the end
    expect([el.selectionStart, el.selectionEnd]).to.deep.equal([9, 9]);
    el.setSelectionRange(4, 9); // "hello" selected
    ctl.set('oh, hello there'); // changed after the selection
    expect([el.selectionStart, el.selectionEnd]).to.deep.equal([4, 9]);
    el.setSelectionRange(12, 12); // inside "there"
    ctl.set('oh, hello'); // the text around the caret went: it goes to the end of the change
    expect([el.selectionStart, el.selectionEnd]).to.deep.equal([9, 9]);
    expect(ctl.value.getValue()).to.equal('oh, hello');
    ctl.dispose();
  });

  it('an external change to the same value is a no-op', () => {
    const el = mount(),
      ctl = ownInput(el);
    let writes = 0;
    const proto = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
    Object.defineProperty(el, 'value', {
      get() {
        return proto.get.call(this);
      },
      set(v) {
        writes++;
        proto.set.call(this, v);
      },
      configurable: true,
    });
    ctl.set('same');
    expect(writes).to.equal(1);
    el.focus();
    el.setSelectionRange(2, 3);
    let dirty = 0;
    const off = ctl.value.onDirty(() => dirty++);
    ctl.set('same');
    ctl.set('same');
    expect(writes).to.equal(1);
    expect(dirty).to.equal(0);
    expect([el.selectionStart, el.selectionEnd]).to.deep.equal([2, 3]);
    // the person changed it: re-rendering the store's unchanged value leaves the draft alone
    proto.set.call(el, 'sam');
    el.dispatchEvent(new InputEvent('input', {inputType: 'deleteContentBackward'}));
    ctl.set('same');
    expect(el.value).to.equal('sam');
    expect(writes).to.equal(1);
    off();
    ctl.dispose();
  });

  it('dispose removes the listeners', () => {
    const el = mount(),
      calls = [];
    const ctl = ownInput(el, {
      onEdit: v => calls.push(['edit', v]),
      onCommit: v => calls.push(['commit', v]),
    });
    let dirty = 0;
    ctl.value.onDirty(() => dirty++);
    ctl.dispose();
    el.focus();
    el.value = 'x';
    el.dispatchEvent(new InputEvent('input', {inputType: 'insertText', data: 'x'}));
    el.dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter', bubbles: true}));
    el.dispatchEvent(new Event('change'));
    el.dispatchEvent(new CompositionEvent('compositionstart'));
    el.blur();
    expect(calls).to.deep.equal([]);
    expect(dirty).to.equal(0);
  });

  it('works inside a shadow root', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    const root = host.attachShadow({mode: 'open'}),
      el = document.createElement('input');
    root.append(el);
    const ctl = ownInput(el);
    ctl.set('abcdef');
    el.focus();
    el.setSelectionRange(2, 2);
    ctl.set('abcdefgh');
    expect([el.selectionStart, el.selectionEnd]).to.deep.equal([2, 2]);
    ctl.dispose();
  });
});

describe('adaptive fields: text and number controls are owned', () => {
  const ui = install(document),
    fl = installFields(ui);
  afterEach(() => document.body.replaceChildren());

  it('a slow store neither loses typing nor stays stale', async () => {
    const store = slowStore('Ada'),
      ac = new AbortController();
    const el = fl.control(
      {id: 'name', label: 'Name', type: 'text'},
      {cell: store.value, set: v => store.dispatch(v), surface: 'preferences', signal: ac.signal},
    );
    document.body.append(el);
    const input = el.localName === 'input' ? el : el.querySelector('input');
    expect(input.value).to.equal('Ada');
    input.focus();
    input.setSelectionRange(3, 3);
    for (const ch of ' Lovelace') {
      await sendKeys({type: ch});
      await sleep(5);
    }
    store.value.setValue('Ada'); // a render with the unchanged stored value
    expect(input.value).to.equal('Ada Lovelace');
    await sendKeys({press: 'Enter'});
    expect(await until(() => store.value.getValue() === 'Ada Lovelace')).to.equal(true);
    store.value.setValue('Grace'); // changed elsewhere while focused
    expect(input.value).to.equal('Grace');
    ac.abort();
  });
});
