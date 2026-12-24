// P5.111 (D611): granular sheets. Each x3 shadow root adopts exactly the core sheets it renders (no shared bundle, nothing on
// `ui`), and the guarantees hold where a root adopts them: `[hidden]` beats a role class's display, the keyboard focus ring
// draws. The per-file lists are checked statically too (test/node/shadow-sheets.test.mjs).
import {expect} from 'chai';
import {install} from '../../src/core/install.js';
import * as x3css from '../../src/core/sheets.js';
import {install as installToolbar} from '../../src/compositions/toolbar/index.js';
import {install as installSelect} from '../../src/compositions/select/index.js';
import {install as installTable} from '../../src/compositions/table/index.js';
import {install as installToast} from '../../src/compositions/toast/index.js';
import {cell} from '../../src/internal/cells.js';

const ui = install(document);
const drivers = {toolbar: installToolbar(ui), select: installSelect(ui), table: installTable(ui), toast: installToast(ui)};
const frames = (n = 2) => new Promise(r => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); });
const made = [];
afterEach(() => { for (const el of made.splice(0)) el.remove(); });
const add = el => { document.body.append(el); made.push(el); return el; };
const NAMES = Object.keys(x3css).filter(k => x3css.SHEETS.includes(x3css[k]));
// the core sheets a root adopted, by name (its own sheets left out)
const named = root => root.adoptedStyleSheets.map(s => NAMES.find(n => x3css[n](document) === s)).filter(Boolean);

const ROOTS = {
  'x3-popover': {make: () => add(document.createElement('x3-popover')), want: ['norm', 'focus', 'grip']},
  'x3-menu': {make: () => add(document.createElement('x3-menu')), want: ['norm', 'focus', 'grip']},
  'x3-command-keybinding': {make: () => add(document.createElement('x3-command-keybinding')), want: ['norm', 'kbd']},
  'x3-toolbar': {make: () => { const b = document.createElement('x3-toolbar'); b.setAttribute('aria-label', 'T'); b.innerHTML = '<button>a</button>'; return add(b); },
    want: ['norm', 'states', 'focus', 'kbd', 'buttons', 'hidden', 'menu']},
  'x3-select': {make: () => { const s = document.createElement('x3-select'); s.options = [{value: 'a', label: 'A'}]; return add(s); }, want: ['norm', 'states', 'focus', 'fields', 'hidden']},
  'x3-table': {make: () => { const t = document.createElement('x3-table'); Object.assign(t, {columns: [{key: 'n', label: 'Name'}], rows: cell([{id: 1, n: 'x'}])}); return add(t); },
    want: ['norm', 'density', 'states', 'focus', 'buttons', 'fields', 'hidden', 'menu'], own: 2}, // its own and the row menu's (`row`)
};

describe('granular sheets: what each x3 root adopts', () => {
  for (const [tag, {make, want, own = 1}] of Object.entries(ROOTS)) {
    it(`${tag} adopts exactly ${want.join(', ')}, in SHEETS order, then its own`, async () => {
      const el = make();
      await frames();
      expect(named(el.shadowRoot)).to.deep.equal(want);
      expect(el.shadowRoot.adoptedStyleSheets.slice(0, want.length), 'the core sheets come first').to.deep.equal(want.map(n => x3css[n](document)));
      expect(el.shadowRoot.adoptedStyleSheets.length, 'then its own').to.equal(want.length + own);
    });
  }

  it('the toast region adopts the reset and its own sheet only', async () => {
    drivers.toast.show('Saved');
    await frames();
    const region = drivers.toast.region;
    expect(named(region.shadowRoot)).to.deep.equal(['norm']);
    expect(region.shadowRoot.adoptedStyleSheets.length).to.equal(2);
  });

  it('a menu inside a toolbar is styled by the toolbar root\'s menu sheet', async () => {
    const bar = ROOTS['x3-toolbar'].make();
    await frames();
    expect(bar.shadowRoot.querySelector('x3-menu')).to.exist;
    expect(bar.shadowRoot.adoptedStyleSheets).to.include(x3css.menu(document));
  });
});

describe('granular sheets: the guarantees hold in each root that adopts them', () => {
  const ROLE_HIDDEN = '<button class="x3-quiet" hidden>h</button><span class="x3-secondary" hidden>s</span>';
  for (const [tag, {make, want}] of Object.entries(ROOTS)) {
    if (!want.includes('hidden')) continue;
    it(`${tag}: [hidden] beats a role class's display`, async () => {
      const el = make();
      await frames();
      const probe = document.createElement('div');
      probe.innerHTML = ROLE_HIDDEN;
      el.shadowRoot.append(probe);
      for (const x of probe.children) expect(getComputedStyle(x).display, x.className).to.equal('none');
    });
  }
  for (const [tag, {make, want}] of Object.entries(ROOTS)) {
    if (!want.includes('focus')) continue;
    it(`${tag}: a keyboard-focused control draws the focus ring`, async () => {
      const el = make();
      await frames();
      const b = document.createElement('button');
      b.textContent = 'f';
      el.shadowRoot.append(b);
      if (el.matches('[popover]')) el.showPopover?.();
      await frames();
      b.focus({focusVisible: true});
      expect(b.matches(':focus-visible')).to.equal(true);
      expect(getComputedStyle(b).outlineStyle).to.equal('solid');
      expect(getComputedStyle(b).outlineWidth).to.equal('2px');
      if (el.matches('[popover]')) el.hidePopover?.();
    });
  }

  it('a root without the hidden sheet loses [hidden] to a role class, which is why the roots that toggle hidden adopt it', async () => {
    const host = add(document.createElement('div')), root = host.attachShadow({mode: 'open'});
    root.adoptedStyleSheets = [x3css.norm(root), x3css.buttons(root)];
    root.innerHTML = ROLE_HIDDEN;
    expect(getComputedStyle(root.firstElementChild).display).to.equal('inline-flex');
    root.adoptedStyleSheets = [x3css.norm(root), x3css.buttons(root), x3css.hidden(root)];
    expect(getComputedStyle(root.firstElementChild).display).to.equal('none');
  });

  it('a root without the focus sheet draws the UA ring, not x3\'s', async () => {
    const host = add(document.createElement('div')), root = host.attachShadow({mode: 'open'});
    root.adoptedStyleSheets = [x3css.norm(root)];
    root.innerHTML = '<button>f</button>';
    const b = root.firstElementChild;
    b.focus({focusVisible: true});
    expect(b.matches(':focus-visible')).to.equal(true);
    const ring = () => [getComputedStyle(b).outlineStyle, getComputedStyle(b).outlineOffset];
    expect(ring()).to.not.deep.equal(['solid', '2px']);
    root.adoptedStyleSheets = [x3css.norm(root), x3css.focus(root)];
    expect(ring()).to.deep.equal(['solid', '2px']);
  });
});

describe('granular sheets: nothing shared', () => {
  it('ui carries no sheets and no composition driver returns a css field', () => {
    for (const k of ['css', 'sheet', 'componentSheet']) expect(ui, k).to.not.have.property(k);
    for (const [n, d] of Object.entries(drivers)) expect(d, n).to.not.have.property('css');
  });
  it('SHEETS is frozen', () => {
    expect(Object.isFrozen(x3css.SHEETS)).to.equal(true);
    expect(() => { x3css.SHEETS.push(x3css.norm); }).to.throw(TypeError);
  });
});
