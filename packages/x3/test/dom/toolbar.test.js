import {expect} from 'chai';
import {sendKeys, executeServerCommand} from '@web/test-runner-commands';
import {install} from '../../src/core/install.js';
import {install as installToolbar} from '../../src/compositions/toolbar/index.js';
import {cell, derive} from '../../src/internal/cells.js';
import * as x3css from '../../src/core/sheets.js';
const own = root => root.adoptedStyleSheets.at(-1); // an element's own sheet comes last

const sleep = ms => new Promise(r => setTimeout(r, ms));
const frames = (n = 3) => new Promise(r => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); });
const until = async (fn, ms = 2000) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(15); return !!fn(); };
const ui = install(document, {dev: true});
const toolbar = installToolbar(ui);

const made = [], offs = [];
afterEach(() => {
  offs.splice(0).forEach(f => f());
  made.splice(0).forEach(e => e.remove());
  document.documentElement.removeAttribute('dir');
  document.activeElement?.blur?.();
});

// Plain 40px buttons so widths are predictable; the bar sits in a wrapper whose width the test controls.
const BTN = (label, extra = '') => `<button type="button" style="inline-size:40px;padding:0" aria-label="${label}" ${extra}>${label[0]}</button>`;
function mount(inner, {width = 600, dir, shadow = false} = {}) {
  const wrap = document.createElement('div');
  wrap.style.cssText = `inline-size:${width}px;position:relative`;
  if (dir) { wrap.dir = dir; document.documentElement.dir = dir; }
  document.body.append(wrap);
  made.push(wrap);
  let root = wrap;
  if (shadow) { root = wrap.attachShadow({mode: 'open'}); root.adoptedStyleSheets = x3css.SHEETS.map(s => s(ui.doc)); }
  const bar = document.createElement('x3-toolbar');
  bar.setAttribute('aria-label', 'Test');
  bar.innerHTML = inner;
  root.append(bar);
  return {wrap, bar, root, resize: async px => { wrap.style.inlineSize = `${px}px`; await frames(5); }};
}
const visible = bar => [...bar.children].filter(c => !c.hidden).map(c => c.getAttribute('aria-label') ?? c.localName);
const moreOf = bar => bar.shadowRoot.querySelector('.more');
const menuOf = bar => bar.shadowRoot.querySelector('x3-menu');
const entries = bar => [...menuOf(bar).children].filter(c => c.className !== 'status').map(c => (c.localName === 'hr' ? '-' : c.textContent.trim()));
const FIVE = BTN('A', 'data-priority="1"') + BTN('B', 'data-priority="5"') + BTN('C', 'data-priority="3"') + BTN('D', 'data-priority="3"') + BTN('E', 'data-priority="4"');
const active = root => (root.activeElement ?? document.activeElement);

describe('@3sln/x3/toolbar: registration', () => {
  it('install(ui) defines the element; the bar adopts its own sheet last and is a labelled toolbar', async () => {
    expect(customElements.get('x3-toolbar')).to.be.a('function');
    expect(installToolbar(ui)).to.equal(toolbar);
    expect(toolbar).to.not.have.property('css');
    const {bar} = mount(FIVE);
    await frames(2);
    expect([...own(bar.shadowRoot).cssRules].some(r => /\.more/.test(r.cssText))).to.equal(true);
    expect(bar.getAttribute('role')).to.equal('toolbar');
    expect(bar.getAttribute('aria-label')).to.equal('Test');
  });

  it('has a coarse-pointer rule giving controls the --x3-hit minimum', () => {
    const {bar} = mount(FIVE);
    const rule = [...own(bar.shadowRoot).cssRules].find(r => r.conditionText?.includes('pointer: coarse') || r.conditionText?.includes('pointer:coarse'));
    expect(rule, 'a (pointer:coarse) media rule').to.be.ok;
    expect(rule.cssText).to.include('--x3-hit');
    expect(rule.cssText).to.include('min-inline-size').and.to.include('min-block-size');
  });
});

describe('@3sln/x3/toolbar: priority overflow', () => {
  it('shows everything and no more button when it fits', async () => {
    const {bar} = mount(FIVE, {width: 600});
    await frames(3);
    expect(visible(bar)).to.deep.equal(['A', 'B', 'C', 'D', 'E']);
    expect(moreOf(bar).hidden).to.equal(true);
    expect(bar.folded).to.have.length(0);
  });

  it('folds lowest priority first, last-in-DOM first among equals, never reordering the visible ones', async () => {
    const m = mount(FIVE, {width: 600});
    await frames(3);
    const seen = [];
    for (const px of [600, 270, 230, 190, 150, 110, 70]) {
      await m.resize(px);
      seen.push([px, m.bar.folded.map(b => b.getAttribute('aria-label')), visible(m.bar)]);
    }
    // order of loss: A(1), then D(3, later in DOM than C), then C(3), then E(4), then B(5)
    const lost = [];
    for (const [, f] of seen) for (const x of f) if (!lost.includes(x)) lost.push(x);
    expect(lost).to.deep.equal(['A', 'D', 'C', 'E', 'B']);
    for (const [, , v] of seen) {
      const dom = ['A', 'B', 'C', 'D', 'E'].filter(x => v.includes(x));
      expect(v, 'visible ones keep DOM order').to.deep.equal(dom);
    }
    // folded sets only grow as the bar shrinks
    for (let i = 1; i < seen.length; i++) for (const x of seen[i - 1][1]) expect(seen[i][1]).to.include(x);
  });

  it('is strict: the first item that does not fit stops the fill, even if a lower one would fit', async () => {
    // B is wide and high priority; the small ones after it must not sneak in once it fails to fit
    const html = BTN('A', 'data-priority="9"') + `<button type="button" aria-label="W" data-priority="8" style="inline-size:200px;padding:0">W</button>` + BTN('C', 'data-priority="1"');
    const m = mount(html, {width: 400});
    await m.resize(150); // A (40) + more fit; W (200) does not; C (40) would fit but must stay folded
    expect(visible(m.bar)).to.deep.equal(['A']);
    expect(m.bar.folded.map(b => b.getAttribute('aria-label'))).to.deep.equal(['W', 'C']);
  });

  it('restores items in the reverse order as the bar grows, and re-folds stably', async () => {
    const m = mount(FIVE, {width: 100});
    await frames(3);
    const a = m.bar.folded.map(b => b.getAttribute('aria-label'));
    await m.resize(600);
    expect(m.bar.folded).to.have.length(0);
    await m.resize(100);
    expect(m.bar.folded.map(b => b.getAttribute('aria-label'))).to.deep.equal(a);
  });

  it('collapses a separator whose neighbour folded, and drops leading and doubled separators', async () => {
    const html = BTN('A', 'data-priority="9"') + '<hr>' + BTN('B', 'data-priority="1"') + '<hr>' + BTN('C', 'data-priority="5"');
    const m = mount(html, {width: 600});
    await frames(3);
    expect([...m.bar.children].filter(c => !c.hidden).map(c => c.localName)).to.deep.equal(['button', 'hr', 'button', 'hr', 'button']);
    for (let w = 220; w >= 80 && !m.bar.folded.length; w -= 5) await m.resize(w); // the widest bar where B folds: A, sep, C and more fit
    expect(await until(() => m.bar.folded.length === 1)).to.equal(true);
    const vis = [...m.bar.children].filter(c => !c.hidden).map(c => c.getAttribute('aria-label') ?? c.localName);
    expect(vis, 'one separator remains between A and C').to.deep.equal(['A', 'hr', 'C']);
  });

  it('pins non-button controls: a select never folds', async () => {
    const html = BTN('A') + BTN('B') + '<select aria-label="Size"><option>1</option></select>';
    const m = mount(html, {width: 600});
    await m.resize(130);
    expect(m.bar.querySelector('select').hidden).to.equal(false);
    expect(m.bar.folded.every(b => b.localName === 'button')).to.equal(true);
  });

  it('leaves an author\'s own hidden item alone', async () => {
    const m = mount(BTN('A') + BTN('B', 'hidden') + BTN('C'), {width: 600});
    await frames(3);
    expect(m.bar.children[1].hidden).to.equal(true);
    await m.resize(60);
    await m.resize(600);
    expect(m.bar.children[1].hidden, 'still the author\'s hidden').to.equal(true);
    expect(visible(m.bar)).to.deep.equal(['A', 'C']);
  });

  it('refresh() re-measures after a priority change; adding a child lays out again', async () => {
    const m = mount(FIVE, {width: 100});
    await frames(3);
    const first = m.bar.folded.length;
    m.bar.querySelector('[aria-label=A]').dataset.priority = '99';
    m.bar.refresh();
    expect(visible(m.bar)).to.include('A');
    await m.resize(600);
    m.bar.insertAdjacentHTML('beforeend', BTN('F'));
    await frames(3);
    expect(visible(m.bar)).to.include('F');
    expect(first).to.be.greaterThan(0);
  });
});

describe('@3sln/x3/toolbar: the overflow menu', () => {
  it('mirrors folded buttons in DOM order with their label and icon, and a click runs the original', async () => {
    const html = '<button type="button" aria-label="Alpha" data-priority="1" style="inline-size:60px;padding:0"><x3-icon key="bold"></x3-icon></button>'
      + BTN('Beta', 'data-priority="1"') + BTN('Gamma', 'data-priority="9"');
    const m = mount(html, {width: 600});
    let ran = 0;
    m.bar.querySelector('[aria-label=Beta]').addEventListener('click', () => ran++);
    await m.resize(90);
    expect(visible(m.bar)).to.deep.equal(['Gamma']);
    expect(entries(m.bar)).to.deep.equal(['Alpha', 'Beta']);
    const first = menuOf(m.bar).querySelector('button');
    expect(first.querySelector('x3-icon').getAttribute('key')).to.equal('bold');
    expect(moreOf(m.bar).getAttribute('aria-label')).to.equal('More actions');
    expect(menuOf(m.bar).getAttribute('aria-label'), 'the menu (and its sheet) carries the toolbar name').to.equal('Test');
    moreOf(m.bar).click();
    expect(await until(() => menuOf(m.bar).open)).to.equal(true);
    expect(await until(() => moreOf(m.bar).getAttribute('aria-expanded') === 'true')).to.equal(true);
    [...menuOf(m.bar).querySelectorAll('button')][1].click();
    expect(ran).to.equal(1);
    expect(await until(() => !menuOf(m.bar).open)).to.equal(true);
    expect(await until(() => moreOf(m.bar).getAttribute('aria-expanded') === 'false')).to.equal(true);
  });

  it('renders a toggle as a menuitemcheckbox that follows aria-pressed, and shows disabled', async () => {
    const m = mount(BTN('Bold', 'aria-pressed="true" data-priority="1"') + BTN('Keep', 'data-priority="9"'), {width: 600});
    await m.resize(70);
    const item = menuOf(m.bar).querySelector('button');
    expect(item.getAttribute('role')).to.equal('menuitemcheckbox');
    expect(item.getAttribute('aria-checked')).to.equal('true');
    m.bar.querySelector('[aria-label=Bold]').setAttribute('aria-pressed', 'false');
    m.bar.querySelector('[aria-label=Bold]').disabled = true;
    moreOf(m.bar).click(); // state is re-read when the menu opens
    expect(await until(() => menuOf(m.bar).open)).to.equal(true);
    expect(await until(() => item.getAttribute('aria-checked') === 'false')).to.equal(true);
    expect(item.disabled).to.equal(true);
  });

  it('renders a choice button (<button value>) as a menuitemradio', async () => {
    const m = mount(BTN('Left', 'value="left" aria-pressed="true" data-priority="1"') + BTN('Keep', 'data-priority="9"'), {width: 600});
    await m.resize(70);
    const item = menuOf(m.bar).querySelector('button');
    expect(item.getAttribute('role')).to.equal('menuitemradio');
    expect(item.getAttribute('aria-checked')).to.equal('true');
  });

  it('puts a separator between entries whose separator folded', async () => {
    const html = BTN('A', 'data-priority="1"') + '<hr>' + BTN('B', 'data-priority="1"') + BTN('K', 'data-priority="9"');
    const m = mount(html, {width: 600});
    await m.resize(100);
    expect(entries(m.bar)).to.deep.equal(['A', '-', 'B']);
  });

  it('opens inside the viewport from a bar inside a shadow root', async () => {
    const m = mount(FIVE, {width: 100, shadow: true});
    await frames(3);
    moreOf(m.bar).click();
    expect(await until(() => menuOf(m.bar).open)).to.equal(true);
    await frames(3);
    const r = menuOf(m.bar).getBoundingClientRect();
    expect(r.left >= -1 && r.right <= innerWidth + 1 && r.top >= -1 && r.bottom <= innerHeight + 1).to.equal(true);
  });
});

describe('@3sln/x3/toolbar: shared commands', () => {
  const N = n => `tbt.${n}`;
  const HTML = `<button type="button" data-command="${N('bold')}" data-priority="1" style="inline-size:60px;padding:0"><x3-icon key="bold"></x3-icon></button>`
    + `<button type="button" data-command="${N('save')}" data-priority="9" style="inline-size:40px;padding:0"><x3-icon key="download"></x3-icon></button>`;
  function setup() {
    const state = {bold: cell(false), runs: 0, locked: cell(false), label: cell('Bold')};
    offs.push(ui.commands.register([
      {name: N('bold'), label: state.label, disabled: derive([state.locked], l => l && 'Locked'), run: () => { state.runs++; state.bold.setValue(!state.bold.getValue()); }},
      {name: N('save'), label: 'Save', run: () => {}},
    ]));
    // Bold is content state: the app sets aria-pressed on its own button from its own cell
    state.press = b => { const paint = () => b.setAttribute('aria-pressed', String(state.bold.getValue())); paint(); offs.push(state.bold.onDirty(paint)); };
    return state;
  }

  it('binds data-command buttons; the folded entry runs the same command and follows the app\'s own pressed state', async () => {
    const state = setup();
    const m = mount(HTML, {width: 600});
    await frames(3);
    const orig = m.bar.querySelector(`[data-command="${N('bold')}"]`);
    expect(orig.hasAttribute('aria-pressed'), 'the command holds no state to reflect').to.equal(false);
    state.press(orig);
    expect(orig.getAttribute('aria-label'), 'label comes from the command').to.equal('Bold');
    expect(orig.getAttribute('aria-pressed')).to.equal('false');
    await m.resize(100);
    expect(m.bar.folded).to.deep.equal([orig]);
    const entry = menuOf(m.bar).querySelector('button');
    expect(entry.textContent.trim()).to.equal('Bold');
    expect(entry.getAttribute('aria-checked')).to.equal('false');
    moreOf(m.bar).click();
    expect(await until(() => menuOf(m.bar).open)).to.equal(true);
    entry.click(); // runs the original, which invokes the command once
    expect(await until(() => state.runs === 1)).to.equal(true);
    expect(state.bold.getValue()).to.equal(true);
    expect(await until(() => orig.getAttribute('aria-pressed') === 'true' && entry.getAttribute('aria-checked') === 'true'), 'state shows in both').to.equal(true);
    // an invocation from elsewhere (an API call or a key) repaints both too
    await ui.commands.invoke(N('bold'));
    expect(await until(() => orig.getAttribute('aria-pressed') === 'false' && entry.getAttribute('aria-checked') === 'false')).to.equal(true);
    expect(state.runs).to.equal(2);
    state.locked.setValue(true);
    expect(await until(() => orig.getAttribute('aria-disabled') === 'true' && entry.getAttribute('aria-disabled') === 'true')).to.equal(true);
    expect(entry.getAttribute('aria-description')).to.equal('Locked');
  });

  it('a button bound by the app (bindAll) works the same, and removing the bar unbinds its own', async () => {
    const state = setup();
    const m = mount(HTML.replaceAll('data-command', 'data-cmd'), {width: 600});
    offs.push(ui.commands.bind(m.bar.firstElementChild, N('bold')));
    await m.resize(70);
    expect(menuOf(m.bar).querySelector('button').textContent.trim()).to.equal('Bold');
    const own = mount(HTML, {width: 600});
    await frames(3);
    const b = own.bar.firstElementChild;
    own.wrap.remove();
    await frames(2);
    expect(b.getAttribute('aria-label')).to.equal('Bold');
    state.label.setValue('Strong');
    await frames(2);
    expect(b.getAttribute('aria-label'), 'unbound once removed: no longer repainted').to.equal('Bold');
  });
});

describe('@3sln/x3/toolbar: roving tabindex and arrow keys', () => {
  const four = () => BTN('A') + BTN('B') + BTN('C') + BTN('D');

  it('is one tab stop: the first control is tabbable and the rest are not', async () => {
    const m = mount(four());
    await frames(3);
    expect([...m.bar.children].map(c => c.tabIndex)).to.deep.equal([0, -1, -1, -1]);
    m.wrap.insertAdjacentHTML('beforebegin', '<button id="before">x</button>');
    made.push(m.wrap.previousElementSibling);
    m.wrap.insertAdjacentHTML('afterend', '<button id="after">y</button>');
    made.push(m.wrap.nextElementSibling);
    document.getElementById('before').focus();
    await sendKeys({press: 'Tab'});
    expect(active(document)).to.equal(m.bar.children[0]);
    await sendKeys({press: 'Tab'});
    expect(active(document).id, 'Tab leaves the bar').to.equal('after');
    await sendKeys({press: 'Shift+Tab'});
    expect(active(document)).to.equal(m.bar.children[0]);
  });

  it('arrows move and wrap, Home and End jump, and the last focused control is the tab stop', async () => {
    const m = mount(four());
    await frames(3);
    const [a, b, c, d] = m.bar.children;
    a.focus();
    await sendKeys({press: 'ArrowRight'});
    expect(active(document)).to.equal(b);
    await sendKeys({press: 'End'});
    expect(active(document)).to.equal(d);
    await sendKeys({press: 'ArrowRight'});
    expect(active(document), 'wraps').to.equal(a);
    await sendKeys({press: 'ArrowLeft'});
    expect(active(document)).to.equal(d);
    await sendKeys({press: 'Home'});
    expect(active(document)).to.equal(a);
    c.focus();
    expect([...m.bar.children].map(x => x.tabIndex)).to.deep.equal([-1, -1, 0, -1]);
  });

  it('reverses the arrows in RTL', async () => {
    const m = mount(four(), {dir: 'rtl'});
    await frames(3);
    const [a, b, , d] = m.bar.children;
    a.focus();
    await sendKeys({press: 'ArrowLeft'});
    expect(active(document), 'ArrowLeft is forward in rtl').to.equal(b);
    await sendKeys({press: 'ArrowRight'});
    expect(active(document)).to.equal(a);
    await sendKeys({press: 'ArrowRight'});
    expect(active(document), 'wraps backwards').to.equal(d);
  });

  it('includes the more button, ArrowDown opens its menu, and arrows inside the menu do not rove the bar', async () => {
    const m = mount(FIVE, {width: 100});
    await frames(3);
    const more = moreOf(m.bar);
    const vis = [...m.bar.children].filter(c => !c.hidden);
    vis.at(-1).focus();
    await sendKeys({press: 'ArrowRight'});
    expect(m.bar.shadowRoot.activeElement).to.equal(more);
    expect(more.tabIndex).to.equal(0);
    await sendKeys({press: 'ArrowDown'});
    expect(await until(() => menuOf(m.bar).open)).to.equal(true);
    await frames(2);
    await sendKeys({press: 'ArrowDown'});
    expect(menuOf(m.bar).contains(m.bar.shadowRoot.activeElement) || m.bar.shadowRoot.activeElement?.parentNode === menuOf(m.bar)).to.equal(true);
    await sendKeys({press: 'Escape'});
    expect(await until(() => !menuOf(m.bar).open)).to.equal(true);
  });

  it('moves focus to more when the focused control folds', async () => {
    const m = mount(FIVE, {width: 600});
    await frames(3);
    const a = m.bar.querySelector('[aria-label=A]');
    a.focus();
    await m.resize(100);
    expect(a.hidden).to.equal(true);
    expect(m.bar.shadowRoot.activeElement).to.equal(moreOf(m.bar));
  });

  it('lets a select keep its arrow keys and stay in the tab order', async () => {
    const m = mount(BTN('A') + '<select aria-label="S"><option>1</option><option>2</option></select>' + BTN('B'));
    await frames(3);
    const sel = m.bar.querySelector('select');
    expect(sel.tabIndex).to.equal(0);
    sel.focus();
    await sendKeys({press: 'ArrowDown'});
    expect(active(document), 'the select keeps focus on arrows').to.equal(sel);
    m.bar.children[0].focus();
    await sendKeys({press: 'ArrowRight'});
    expect(active(document), 'arrows reach the select').to.equal(sel);
    await sendKeys({press: 'ArrowRight'});
    expect(active(document), 'arrows move on from the select').to.equal(m.bar.children[2]);
  });
});

describe('@3sln/x3/toolbar: dev guidance', () => {
  it('warns once when more than 7 actions are visible, and never enforces it', async () => {
    const warned = [];
    const was = console.warn;
    console.warn = (...a) => warned.push(String(a[0]));
    try {
      const html = Array.from({length: 9}, (_, i) => BTN(`Item${i}`)).join('');
      const m = mount(html, {width: 900});
      await frames(3);
      m.bar.refresh();
      expect(visible(m.bar)).to.have.length(9);
      expect(warned.filter(w => w.includes('x3-toolbar'))).to.have.length(1);
    } finally { console.warn = was; }
  });
});

describe('@3sln/x3/toolbar: CSS-hidden children, disabled entries, event', () => {
  it('skips children hidden by CSS and bubbles x3-overflow composed', async () => {
    const st = document.createElement('style');
    st.textContent = '.gone{display:none!important}';
    document.head.append(st);
    try {
      let ev; document.addEventListener('x3-overflow', e => { ev ??= e; }, {once: true});
      const m = mount(BTN('A') + BTN('B', 'class="gone"') + BTN('C') + BTN('D') + BTN('E'), {width: 150});
      await frames(4);
      expect(m.bar.folded.some(b => b.classList.contains('gone'))).to.equal(false);
      expect(ev?.composed).to.equal(true);
      expect(ev?.bubbles).to.equal(true);
    } finally { st.remove(); }
  });

  it('keeps its tab stop on a rendered item when the first one is hidden (CSS), and moves it when that changes', async () => {
    const st = document.createElement('style');
    st.textContent = '.gone{display:none!important}';
    document.head.append(st);
    try {
      const before = document.createElement('button'), after = document.createElement('button');
      const m = mount(BTN('A', 'class="gone"') + BTN('B') + BTN('C'), {width: 400});
      m.wrap.before(before); m.wrap.after(after);
      offs.push(() => { before.remove(); after.remove(); });
      await frames(4);
      const tabbable = () => [...m.bar.children].filter(c => c.getAttribute('tabindex') === '0' && c.checkVisibility()).map(c => c.getAttribute('aria-label'));
      expect(tabbable(), 'the hidden first item holds no stop').to.deep.equal(['B']);
      before.focus();
      await sendKeys({press: 'Tab'});
      expect(active(m.root).getAttribute('aria-label'), 'Tab lands in the toolbar').to.equal('B');
      m.bar.children[0].classList.remove('gone');
      m.bar.children[1].classList.add('gone');
      m.bar.children[2].classList.add('gone');
      active(m.root).blur();
      m.bar.refresh();
      await frames(3);
      expect(tabbable(), 'a hidden active item hands the stop on').to.deep.equal(['A']);
    } finally { st.remove(); }
  });

  it('renders a disabled overflow entry dimmed with its reason', async () => {
    const m = mount(BTN('A', 'data-priority="9"') + BTN('B', 'aria-disabled="true" aria-description="Nope"') + BTN('C'), {width: 60});
    await frames(4);
    const e = [...menuOf(m.bar).children].find(c => c.textContent.includes('B'));
    expect(e, 'folded entry').to.be.ok;
    expect(e.getAttribute('aria-description')).to.equal('Nope');
    expect(e.querySelector('.why').textContent, 'the reason is not a second line').to.equal('');
    expect(e.getAttribute('data-tip'), 'it is the desktop tooltip').to.equal('Nope');
    expect(getComputedStyle(e.querySelector('.t > :first-child')).opacity, 'the label is dimmed').to.equal('0.5');
  });
});


// --- trial round 1 ---------------------------------------------------------------------------------------------
const SIX = ['U', 'R', 'B', 'I', 'C', 'Q', 'L', 'M'].map((l, i) => BTN(l, `data-priority="${6 - i}"`)).join('') + '<select aria-label="Size" style="inline-size:96px"><option>Body</option></select>';
const foldedOf = bar => bar.folded.map(b => b.getAttribute('aria-label'));
const overflows = bar => { const log = []; bar.addEventListener('x3-overflow', () => log.push(performance.now())); return log; };
const rectIn = (inner, outer) => { const a = inner.getBoundingClientRect(), b = outer.getBoundingClientRect(); return a.left >= b.left - 0.5 && a.right <= b.right + 0.5; };

describe('@3sln/x3/toolbar: folds in real layouts', () => {
  for (const [name, outerCss, paneCss] of [
    ['a grid auto track', 'display:grid;grid-template-columns:auto', ''],
    ['a grid item with min-width:auto', 'display:grid', 'min-inline-size:auto'],
    ['a percentage-width parent', '', 'inline-size:90%'],
    ['an auto-width block in a flex column', 'display:flex;flex-direction:column', ''],
  ]) {
    for (const w of [390, 320, 280]) {
      it(`${name} at ${w}px: the bar stays inside its container, folds, and More is inside the bar`, async () => {
        const host = document.createElement('div');
        host.style.cssText = `inline-size:${w}px;${outerCss}`;
        host.innerHTML = `<div class="pane" style="${paneCss}"><x3-toolbar aria-label="T">${SIX}</x3-toolbar></div>`;
        document.body.append(host);
        made.push(host);
        const bar = host.querySelector('x3-toolbar');
        await frames(4);
        expect(bar.getBoundingClientRect().width, 'bar no wider than the container').to.be.at.most(w + 0.5);
        expect(host.scrollWidth, 'the page does not scroll sideways').to.be.at.most(w);
        expect(bar.folded.length, 'something folded').to.be.greaterThan(0);
        expect(moreOf(bar).hidden).to.equal(false);
        expect(rectIn(moreOf(bar), bar), 'More inside the bar').to.equal(true);
        for (const k of bar.children) if (!k.hidden) expect(rectIn(k, bar), `${k.getAttribute('aria-label')} inside the bar`).to.equal(true);
        moreOf(bar).click();
        expect(await until(() => menuOf(bar).open)).to.equal(true);
      });
    }
  }

  it('does not oscillate at a fixed width near the boundary', async () => {
    // all items need 8*40 + 96 + 8 gaps = 448; sweep widths around that, with an auto-width grid parent
    for (const w of [430, 440, 446, 448, 450, 456]) {
      const host = document.createElement('div');
      host.style.cssText = `inline-size:${w}px;display:grid`;
      host.innerHTML = `<div><x3-toolbar aria-label="T">${SIX}</x3-toolbar></div>`;
      document.body.append(host);
      made.push(host);
      const bar = host.querySelector('x3-toolbar'), log = overflows(bar);
      await frames(6);
      const settled = log.length, n = foldedOf(bar).join();
      await sleep(500);
      expect(log.length, `no x3-overflow while at rest at ${w}px`).to.equal(settled);
      expect(foldedOf(bar).join()).to.equal(n);
    }
  });

  it('a stepped shrink folds exactly as a fresh bar at that width does, and refolds on a widen', async () => {
    const m = mount(SIX, {width: 560});
    await frames(3);
    const fresh = async w => { const f = mount(SIX, {width: w}); await frames(4); const r = foldedOf(f.bar); f.wrap.remove(); return r; };
    for (const w of [520, 460, 440, 400, 340, 300, 250, 200, 160, 120, 90]) {
      await m.resize(w);
      expect(foldedOf(m.bar), `${w}px`).to.deep.equal(await fresh(w));
      if (m.bar.folded.length) expect(rectIn(moreOf(m.bar), m.bar), `More inside the bar at ${w}px`).to.equal(true);
    }
    for (const w of [160, 250, 340, 420, 520]) {
      await m.resize(w);
      expect(foldedOf(m.bar), `back up at ${w}px`).to.deep.equal(await fresh(w));
    }
  });

  it('the pinned select shrinks to fit its value before More leaves the bar; below that it goes into More', async () => {
    const m = mount(SIX.replace('<option>Body</option>', '<option>Body</option><option>Heading</option>').replace(' style="inline-size:96px"', ''), {width: 560});
    const sel = m.bar.querySelector('select');
    await m.resize(130);
    expect(m.bar.folded, 'the buttons folded').to.have.length.at.least(8);
    expect(rectIn(moreOf(m.bar), m.bar), 'More inside the bar').to.equal(true);
    await m.resize(60);
    expect(sel.hidden).to.equal(true);
    expect(m.bar.folded).to.include(sel);
    expect(rectIn(moreOf(m.bar), m.bar)).to.equal(true);
  });
});

describe('@3sln/x3/toolbar: round 2', () => {
  const rows = bar => [...menuOf(bar).querySelectorAll(':scope>button')];
  const srcOf = (bar, row) => bar.folded[rows(bar).indexOf(row)];

  it('with More open, a resize that changes the folded set keeps focus on the same source row', async () => {
    const m = mount(SIX, {width: 300});
    await frames(4);
    moreOf(m.bar).focus();
    await sendKeys({press: 'ArrowDown'});
    expect(await until(() => menuOf(m.bar).open)).to.equal(true);
    await sendKeys({press: 'End'});
    const target = srcOf(m.bar, m.bar.shadowRoot.activeElement), before = m.bar.folded.length;
    expect(target).to.be.ok;
    await m.resize(200);
    expect(m.bar.folded.length, 'the folded set grew').to.be.greaterThan(before);
    const at = m.bar.shadowRoot.activeElement;
    expect(at, 'focus is on a menu row, not the page').to.be.ok;
    expect(srcOf(m.bar, at)).to.equal(target);
    await sendKeys({press: 'ArrowUp'});
    expect(m.bar.shadowRoot.activeElement, 'the menu still answers arrows').to.not.equal(at);
  });

  it('if the focused source leaves More but More stays, focus goes to its button and the menu closes', async () => {
    const m = mount(SIX, {width: 200});
    await frames(4);
    moreOf(m.bar).focus();
    await sendKeys({press: 'ArrowDown'});
    expect(await until(() => menuOf(m.bar).open)).to.equal(true);
    await sendKeys({press: 'Home'});
    const target = srcOf(m.bar, m.bar.shadowRoot.activeElement); // the first folded button: first to return
    for (let w = 200; w <= 480 && m.bar.folded.includes(target); w += 10) await m.resize(w);
    expect(m.bar.folded.includes(target)).to.equal(false);
    expect(moreOf(m.bar).hidden, 'More is still there').to.equal(false);
    expect(active(document)).to.equal(target);
    expect(await until(() => !menuOf(m.bar).open)).to.equal(true);
  });

  it('an unavailable row dims its label and icon only; the reason and the ring stay at full strength', async () => {
    const m = mount(BTN('Undo', 'aria-disabled="true" aria-description="Nothing to undo" data-priority="1"') + BTN('Keep', 'data-priority="9"'), {width: 60});
    await frames(4);
    moreOf(m.bar).focus();
    await sendKeys({press: 'ArrowDown'});
    expect(await until(() => menuOf(m.bar).open)).to.equal(true);
    const row = rows(m.bar)[0];
    expect(row.getAttribute('aria-description')).to.equal('Nothing to undo');
    expect(getComputedStyle(row).opacity).to.equal('1');
    expect(getComputedStyle(row.querySelector('.t > :first-child')).opacity).to.equal('0.5');
  });

  it('the visible reason is hidden from the accessibility tree (the description carries it once)', async () => {
    const m = mount(BTN('Undo', 'aria-disabled="true" aria-description="Nothing to undo" data-priority="1"') + BTN('Keep', 'data-priority="9"'), {width: 60});
    await frames(4);
    const row = rows(m.bar)[0];
    expect(row.querySelector('.why').getAttribute('aria-hidden')).to.equal('true');
    expect(row.getAttribute('aria-description')).to.equal('Nothing to undo');
  });

  it('an unavailable row is one line; pressing it shows the reason in the menu status line and it keeps its place', async () => {
    const m = mount(BTN('Undo', 'aria-disabled="true" aria-description="Nothing to undo" data-priority="1"') + BTN('Redo', 'data-priority="2"') + BTN('Keep', 'data-priority="9"'), {width: 60});
    await frames(4);
    moreOf(m.bar).focus();
    await sendKeys({press: 'ArrowDown'});
    expect(await until(() => menuOf(m.bar).open)).to.equal(true);
    const [row, next] = rows(m.bar);
    expect(row.textContent.trim(), 'one line: the label only').to.equal('Undo');
    expect(row.getBoundingClientRect().height, 'same height as an available row').to.be.closeTo(next.getBoundingClientRect().height, 1);
    const st = menuOf(m.bar).querySelector('.status');
    expect(st.textContent).to.equal('');
    row.click();
    expect(st.textContent).to.equal('Nothing to undo');
    expect(menuOf(m.bar).open, 'pressing a dimmed row keeps the menu open').to.equal(true);
    next.focus(); next.click();
    expect(await until(() => !menuOf(m.bar).open)).to.equal(true);
  });

  it('a group separator paints a gap, not a rule; the hr keeps its element and orientation', async () => {
    const m = mount(BTN('A') + '<hr>' + BTN('B'), {width: 600});
    await frames(3);
    const hr = m.bar.querySelector('hr'), cs = getComputedStyle(hr), [a, b] = m.bar.querySelectorAll('button');
    expect(cs.borderInlineStartWidth).to.equal('0px');
    expect(hr.getAttribute('aria-orientation')).to.equal('vertical');
    const root = parseFloat(getComputedStyle(document.documentElement).fontSize);
    expect(b.getBoundingClientRect().left - a.getBoundingClientRect().right, 'the gap is space-3').to.be.closeTo(.75 * root, 1.5);
  });

  it('a bar in a flex row without flex: 1 keeps More visible and warns once', async () => {
    const calls = [], orig = console.warn;
    console.warn = (...a) => calls.push(a.join(' '));
    try {
      const wrap = document.createElement('div');
      wrap.style.cssText = 'display:flex;inline-size:600px';
      wrap.innerHTML = '<span>Label</span><x3-toolbar aria-label="Flex">' + FIVE + '</x3-toolbar>';
      document.body.append(wrap);
      made.push(wrap);
      const bar = wrap.querySelector('x3-toolbar');
      await frames(5);
      expect(bar.getBoundingClientRect().width, 'never below More').to.be.greaterThan(30);
      expect(moreOf(bar).hidden).to.equal(false);
      expect(rectIn(moreOf(bar), bar)).to.equal(true);
      bar.refresh(); await frames(2);
      expect(calls.filter(c => c.includes('flex: 1'))).to.have.length(1);
      bar.style.flex = '1'; await frames(5);
      expect(bar.folded.length, 'with flex: 1 the buttons show').to.equal(0);
    } finally { console.warn = orig; }
  });

  it('at the narrowest widths More stays inside the bar; the field keeps a readable width or hides', async () => {
    const m = mount(SIX, {width: 560});
    const sel = m.bar.querySelector('select');
    for (const w of [200, 130, 110, 90, 70, 50]) {
      await m.resize(w);
      expect(rectIn(moreOf(m.bar), m.bar), `More inside the bar at ${w}px`).to.equal(true);
      expect(sel.hidden || sel.getBoundingClientRect().width >= 60, `select readable or hidden at ${w}px`).to.equal(true);
    }
    expect(sel.hidden).to.equal(true);
    await m.resize(400);
    expect(sel.hidden, 'comes back').to.equal(false);
  });

  it('separators are vertical to assistive technology; an author value stays', async () => {
    const m = mount(BTN('A') + '<hr>' + BTN('B') + '<hr aria-orientation="horizontal">' + BTN('C'), {width: 600});
    await frames(3);
    const hrs = m.bar.querySelectorAll('hr');
    expect(hrs[0].getAttribute('aria-orientation')).to.equal('vertical');
    expect(hrs[1].getAttribute('aria-orientation')).to.equal('horizontal');
  });
});

describe('@3sln/x3/toolbar: round 3', () => {
  const SEL = '<select aria-label="Text size"><option>Body</option><option>Large</option><option>Heading one</option></select>';
  const rowsOf = bar => [...menuOf(bar).querySelectorAll(':scope>button')];
  const subOf = row => row.nextElementSibling;
  const textW = (el, text) => { const c = getComputedStyle(el), g = document.createElement('canvas').getContext('2d'); g.font = `${c.fontStyle} ${c.fontWeight} ${c.fontSize} ${c.fontFamily}`; return g.measureText(text).width; };

  it('a select that cannot keep its value readable moves into More as a submenu of radio rows, and choosing one changes the select', async () => {
    const m = mount(BTN('A', 'data-priority="1"') + BTN('B', 'data-priority="9"') + SEL, {width: 600});
    const sel = m.bar.querySelector('select');
    await frames(3);
    expect(sel.hidden).to.equal(false);
    await m.resize(60);
    expect(sel.hidden, 'folded').to.equal(true);
    expect(m.bar.folded).to.include(sel);
    expect(moreOf(m.bar).hidden).to.equal(false);
    const row = rowsOf(m.bar).find(r => r.textContent.includes('Text size'));
    expect(row, 'the select is an entry named by its aria-label').to.be.ok;
    expect(row.getAttribute('aria-haspopup')).to.equal('menu');
    expect(row.querySelector('.why').textContent, 'shows the current value').to.equal('Body');
    await executeServerCommand('mouse', {type: 'move', x: 2, y: innerHeight - 2}); // a pointer resting over a row would take focus from the keyboard
    moreOf(m.bar).focus();
    moreOf(m.bar).click();
    expect(await until(() => menuOf(m.bar).open)).to.equal(true);
    const radios = [...subOf(row).children];
    expect(radios.map(r => r.getAttribute('role'))).to.deep.equal(['menuitemradio', 'menuitemradio', 'menuitemradio']);
    expect(radios.map(r => r.getAttribute('aria-checked'))).to.deep.equal(['true', 'false', 'false']);
    const events = [];
    for (const t of ['input', 'change']) sel.addEventListener(t, () => events.push(t));
    expect(await until(() => m.bar.shadowRoot.activeElement === rowsOf(m.bar)[0]), 'the open menu focused its first row').to.equal(true);
    row.focus();
    await sendKeys({press: 'Enter'});
    expect(await until(() => subOf(row).open)).to.equal(true);
    expect(m.bar.shadowRoot.activeElement, 'focus enters the submenu on the current value').to.be.oneOf(radios);
    await sendKeys({press: 'End'});
    await sendKeys({press: 'Enter'});
    expect(sel.value).to.equal('Heading one');
    expect(events).to.deep.equal(['input', 'change']);
    expect(await until(() => !menuOf(m.bar).open), 'the menu closes').to.equal(true);
    expect(m.bar.shadowRoot.activeElement ?? document.activeElement, 'focus goes back to More').to.equal(moreOf(m.bar));
    moreOf(m.bar).click();
    expect(await until(() => menuOf(m.bar).open)).to.equal(true);
    expect(rowsOf(m.bar).find(r => r.textContent.includes('Text size')).querySelector('.why').textContent).to.equal('Heading one');
    expect([...subOf(row).children].map(r => r.getAttribute('aria-checked'))).to.deep.equal(['false', 'false', 'true']);
  });

  it('a select is never shown narrower than its selected text; it folds into More instead', async () => {
    const m = mount(BTN('A', 'data-priority="1"') + SEL, {width: 600});
    const sel = m.bar.querySelector('select');
    await frames(3);
    const need = textW(sel, 'Body'), nat = sel.getBoundingClientRect().width;
    let shrunk = false;
    for (let w = 220; w >= 40; w -= 10) {
      await m.resize(w);
      expect(rectIn(moreOf(m.bar), m.bar) || moreOf(m.bar).hidden, `More inside at ${w}px`).to.equal(true);
      if (sel.hidden) { expect(m.bar.folded, `a hidden select is in More at ${w}px`).to.include(sel); continue; }
      if (sel.getBoundingClientRect().width < nat - 1) shrunk = true;
      expect(sel.getBoundingClientRect().width, `select at ${w}px keeps its value`).to.be.at.least(need + 8);
    }
    expect(shrunk, 'it did shrink on the way').to.equal(true);
    expect(sel.hidden).to.equal(true);
  });

  it('the bar keeps its height when only More is left', async () => {
    const m = mount(BTN('A', 'data-priority="1"') + '<select aria-label="S" style="block-size:56px"><option>Body</option></select>', {width: 600});
    await frames(3);
    const h = m.bar.getBoundingClientRect().height;
    expect(h).to.be.at.least(56);
    await m.resize(10);
    expect(m.bar.folded).to.have.length(2);
    expect(m.bar.getBoundingClientRect().height).to.equal(h);
  });

  it('a disabled quiet button dims by colour, so its focus ring keeps full strength', async () => {
    const m = mount('<button type="button" class="x3-quiet" aria-label="Redo" aria-disabled="true" aria-description="Nothing to redo">R</button><button type="button" class="x3-quiet" aria-label="Bold">B</button>', {width: 600});
    await frames(3);
    const [off, on] = m.bar.querySelectorAll('button');
    expect(getComputedStyle(off).opacity).to.equal('1');
    const before = document.createElement('button');
    m.wrap.prepend(before);
    before.focus();
    await sendKeys({press: 'Tab'}); // real keyboard focus, so the ring shows
    expect(document.activeElement).to.equal(off);
    const cs = getComputedStyle(off);
    expect(cs.outlineStyle).to.equal('solid');
    expect(parseFloat(cs.outlineWidth)).to.be.at.least(2);
    expect(cs.opacity, 'the ring is not faded with the label').to.equal('1');
    expect(getComputedStyle(off).color, 'the label and icon are dimmed').to.not.equal(getComputedStyle(on).color);
    expect(getComputedStyle(on).opacity).to.equal('1');
  });

  it('rows rebuilt while More is open keep role=menuitem', async () => {
    const m = mount(SIX, {width: 300});
    await frames(4);
    moreOf(m.bar).focus();
    await sendKeys({press: 'ArrowDown'});
    expect(await until(() => menuOf(m.bar).open)).to.equal(true);
    await m.resize(200);
    expect(rowsOf(m.bar).length).to.be.greaterThan(0);
    expect(rowsOf(m.bar).map(r => r.getAttribute('role')).every(r => /^menuitem/.test(r)), 'every row has a menu role').to.equal(true);
  });

  it('choosing a command that disables itself (Undo) closes the menu and focus returns to More', async () => {
    const can = cell(true);
    offs.push(ui.commands.register([{name: 'tb3.undo', label: 'Undo', disabled: derive([can], c => !c && 'Nothing to undo'), run: () => can.setValue(false)}]));
    const m = mount(BTN('Undo', 'data-command="tb3.undo" data-priority="1"') + BTN('Other', 'data-priority="8"') + BTN('Keep', 'data-priority="9"'), {width: 100});
    await frames(4);
    expect(m.bar.folded[0].getAttribute('aria-label')).to.equal('Undo');
    moreOf(m.bar).focus();
    await sendKeys({press: 'ArrowDown'});
    expect(await until(() => menuOf(m.bar).open)).to.equal(true);
    await sendKeys({press: 'Home'});
    await sendKeys({press: 'Enter'});
    expect(await until(() => can.getValue() === false), 'it ran').to.equal(true);
    expect(await until(() => !menuOf(m.bar).open), 'the menu closed').to.equal(true);
    expect(m.bar.shadowRoot.activeElement ?? document.activeElement).to.equal(moreOf(m.bar));
  });

  it('Tab into the toolbar lands on the remembered control, including More, even with a field before it', async () => {
    const m = mount(BTN('A', 'data-priority="1"') + BTN('B', 'data-priority="9"') + '<select aria-label="S" style="inline-size:60px"><option>1</option></select>', {width: 120});
    const before = document.createElement('button');
    before.textContent = 'before';
    m.wrap.prepend(before);
    await frames(4);
    const sel = m.bar.querySelector('select');
    expect(moreOf(m.bar).hidden, 'More shows').to.equal(false);
    expect(sel.hidden, 'the select shows').to.equal(false);
    moreOf(m.bar).focus();
    before.focus();
    await sendKeys({press: 'Tab'});
    expect(m.bar.shadowRoot.activeElement, 'forward Tab lands on More').to.equal(moreOf(m.bar));
    await sendKeys({press: 'Shift+Tab'});
    expect(document.activeElement, 'the field is still in the tab order from More').to.equal(sel);
    sel.blur(); before.focus();
    await sendKeys({press: 'Tab'});
    expect(m.bar.shadowRoot.activeElement, 'and More is still the remembered stop').to.equal(moreOf(m.bar));
  });

  it('typeahead in More reaches unavailable rows as the arrows do, and a submenu keeps its own keys', async () => {
    const m = mount(BTN('Undo', 'aria-disabled="true" aria-description="Nothing to undo" data-priority="1"') + BTN('Redo', 'aria-disabled="true" aria-description="Nothing to redo" data-priority="2"') + BTN('Italic', 'data-priority="3"') + BTN('Keep', 'data-priority="9"') + SEL, {width: 120});
    await frames(4);
    moreOf(m.bar).focus();
    await sendKeys({press: 'ArrowDown'});
    expect(await until(() => menuOf(m.bar).open)).to.equal(true);
    const label = () => m.bar.shadowRoot.activeElement?.textContent.trim();
    await sendKeys({press: 'r'});
    expect(label()).to.match(/^Redo/);
    await sleep(700);
    await sendKeys({press: 'u'});
    expect(label()).to.match(/^Undo/);
    await sleep(700);
    await sendKeys({press: 'i'});
    expect(label()).to.match(/^Italic/);
  });
});
