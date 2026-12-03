import {expect} from 'chai';
import {sendKeys} from '@web/test-runner-commands';
import {install} from '../../src/core/install.js';
import {install as installToolbar} from '../../src/compositions/toolbar/index.js';
import {spine} from './spine.js';
import {cell, derive} from '../../src/internal/cells.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const frames = (n = 3) => new Promise(r => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); });
const until = async (fn, ms = 2000) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(15); return !!fn(); };
const ui = install(document);
const sp = spine(ui);
const toolbar = installToolbar(ui, {commands: sp.commands});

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
  if (shadow) { root = wrap.attachShadow({mode: 'open'}); root.adoptedStyleSheets = [ui.css.norm, ui.css.base]; }
  const bar = document.createElement('x3ui-toolbar');
  bar.setAttribute('aria-label', 'Test');
  bar.innerHTML = inner;
  root.append(bar);
  return {wrap, bar, root, resize: async px => { wrap.style.inlineSize = `${px}px`; await frames(5); }};
}
const visible = bar => [...bar.children].filter(c => !c.hidden).map(c => c.getAttribute('aria-label') ?? c.localName);
const moreOf = bar => bar.shadowRoot.querySelector('.more');
const menuOf = bar => bar.shadowRoot.querySelector('x3ui-menu');
const entries = bar => [...menuOf(bar).children].map(c => (c.localName === 'hr' ? '-' : c.textContent.trim()));
const FIVE = BTN('A', 'data-priority="1"') + BTN('B', 'data-priority="5"') + BTN('C', 'data-priority="3"') + BTN('D', 'data-priority="3"') + BTN('E', 'data-priority="4"');
const active = root => (root.activeElement ?? document.activeElement);

describe('@3sln/ui/toolbar: registration', () => {
  it('install(ui) defines the element and returns its sheet; the bar adopts it and is a labelled toolbar', async () => {
    expect(customElements.get('x3ui-toolbar')).to.be.a('function');
    expect(toolbar.css.toolbar).to.be.instanceOf(CSSStyleSheet);
    expect(installToolbar(ui, {commands: sp.commands})).to.equal(toolbar);
    expect('toolbar' in ui.css).to.equal(false);
    const {bar} = mount(FIVE);
    await frames(2);
    expect(bar.shadowRoot.adoptedStyleSheets.includes(toolbar.css.toolbar)).to.equal(true);
    expect(bar.getAttribute('role')).to.equal('toolbar');
    expect(bar.getAttribute('aria-label')).to.equal('Test');
  });

  it('has a coarse-pointer rule giving controls the --x3-hit minimum', () => {
    const rule = [...toolbar.css.toolbar.cssRules].find(r => r.conditionText?.includes('pointer: coarse') || r.conditionText?.includes('pointer:coarse'));
    expect(rule, 'a (pointer:coarse) media rule').to.be.ok;
    expect(rule.cssText).to.include('--x3-hit');
    expect(rule.cssText).to.include('min-inline-size').and.to.include('min-block-size');
  });
});

describe('@3sln/ui/toolbar: priority overflow', () => {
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
    await m.resize(150); // A, sep, C and more fit; B does not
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

describe('@3sln/ui/toolbar: the overflow menu', () => {
  it('mirrors folded buttons in DOM order with their label and icon, and a click runs the original', async () => {
    const html = '<button type="button" aria-label="Alpha" data-priority="1" style="inline-size:60px;padding:0"><x3ui-icon key="bold"></x3ui-icon></button>'
      + BTN('Beta', 'data-priority="1"') + BTN('Gamma', 'data-priority="9"');
    const m = mount(html, {width: 600});
    let ran = 0;
    m.bar.querySelector('[aria-label=Beta]').addEventListener('click', () => ran++);
    await m.resize(90);
    expect(visible(m.bar)).to.deep.equal(['Gamma']);
    expect(entries(m.bar)).to.deep.equal(['Alpha', 'Beta']);
    const first = menuOf(m.bar).querySelector('button');
    expect(first.querySelector('x3ui-icon').getAttribute('key')).to.equal('bold');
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

describe('@3sln/ui/toolbar: shared commands', () => {
  const N = n => `tbt.${n}`;
  const HTML = `<button type="button" data-command="${N('bold')}" data-priority="1" style="inline-size:60px;padding:0"><x3ui-icon key="bold"></x3ui-icon></button>`
    + `<button type="button" data-command="${N('save')}" data-priority="9" style="inline-size:40px;padding:0"><x3ui-icon key="download"></x3ui-icon></button>`;
  function setup() {
    const state = {bold: cell(false), runs: 0, locked: cell(false)};
    offs.push(sp.commands.register([
      {name: N('bold'), label: 'Bold', kind: 'toggle', value: state.bold, disabled: derive([state.locked], l => l && 'Locked'), run: v => { state.runs++; state.bold.setValue(v); }},
      {name: N('save'), label: 'Save', run: () => {}},
    ]));
    return state;
  }

  it('binds data-command buttons; the folded entry and the button share one command and its state', async () => {
    const state = setup();
    const m = mount(HTML, {width: 600});
    await frames(3);
    const orig = m.bar.querySelector(`[data-command="${N('bold')}"]`);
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
    await sp.commands.invoke(N('bold'));
    expect(await until(() => orig.getAttribute('aria-pressed') === 'false' && entry.getAttribute('aria-checked') === 'false')).to.equal(true);
    expect(state.runs).to.equal(2);
    state.locked.setValue(true);
    expect(await until(() => orig.getAttribute('aria-disabled') === 'true' && entry.getAttribute('aria-disabled') === 'true')).to.equal(true);
    expect(entry.getAttribute('aria-description')).to.equal('Locked');
  });

  it('a button bound by the app (bindAll) works the same, and removing the bar unbinds its own', async () => {
    setup();
    const m = mount(HTML.replaceAll('data-command', 'data-cmd'), {width: 600});
    offs.push(sp.commands.bind(m.bar.firstElementChild, N('bold')));
    await m.resize(70);
    expect(menuOf(m.bar).querySelector('button').textContent.trim()).to.equal('Bold');
    const own = mount(HTML, {width: 600});
    await frames(3);
    const b = own.bar.firstElementChild;
    own.wrap.remove();
    await frames(2);
    await sp.commands.invoke(N('bold'));
    await frames(2);
    expect(b.getAttribute('aria-pressed'), 'unbound once removed: no longer repainted').to.equal('false');
  });
});

describe('@3sln/ui/toolbar: roving tabindex and arrow keys', () => {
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

describe('@3sln/ui/toolbar: dev guidance', () => {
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
      expect(warned.filter(w => w.includes('x3ui-toolbar'))).to.have.length(1);
    } finally { console.warn = was; }
  });
});

describe('@3sln/ui/toolbar: CSS-hidden children, disabled entries, event', () => {
  it('skips children hidden by CSS and bubbles x3ui-overflow composed', async () => {
    const st = document.createElement('style');
    st.textContent = '.gone{display:none!important}';
    document.head.append(st);
    try {
      let ev; document.addEventListener('x3ui-overflow', e => { ev ??= e; }, {once: true});
      const m = mount(BTN('A') + BTN('B', 'class="gone"') + BTN('C') + BTN('D') + BTN('E'), {width: 150});
      await frames(4);
      expect(m.bar.folded.some(b => b.classList.contains('gone'))).to.equal(false);
      expect(ev?.composed).to.equal(true);
      expect(ev?.bubbles).to.equal(true);
    } finally { st.remove(); }
  });

  it('renders a disabled overflow entry dimmed with its reason', async () => {
    const m = mount(BTN('A', 'data-priority="9"') + BTN('B', 'aria-disabled="true" aria-description="Nope"') + BTN('C'), {width: 60});
    await frames(4);
    const e = [...menuOf(m.bar).children].find(c => c.textContent.includes('B'));
    expect(e, 'folded entry').to.be.ok;
    expect(e.getAttribute('aria-description')).to.equal('Nope');
    expect(e.querySelector('.why').textContent, 'the reason is visible as secondary text').to.equal('Nope');
    expect(getComputedStyle(e.querySelector('.t > :first-child')).opacity, 'the label is dimmed').to.equal('0.5');
  });
});


// --- trial round 1 ---------------------------------------------------------------------------------------------
const SIX = ['U', 'R', 'B', 'I', 'C', 'Q', 'L', 'M'].map((l, i) => BTN(l, `data-priority="${6 - i}"`)).join('') + '<select aria-label="Size" style="inline-size:96px"><option>Body</option></select>';
const foldedOf = bar => bar.folded.map(b => b.getAttribute('aria-label'));
const overflows = bar => { const log = []; bar.addEventListener('x3ui-overflow', () => log.push(performance.now())); return log; };
const rectIn = (inner, outer) => { const a = inner.getBoundingClientRect(), b = outer.getBoundingClientRect(); return a.left >= b.left - 0.5 && a.right <= b.right + 0.5; };

describe('@3sln/ui/toolbar: folds in real layouts', () => {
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
        host.innerHTML = `<div class="pane" style="${paneCss}"><x3ui-toolbar aria-label="T">${SIX}</x3ui-toolbar></div>`;
        document.body.append(host);
        made.push(host);
        const bar = host.querySelector('x3ui-toolbar');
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
      host.innerHTML = `<div><x3ui-toolbar aria-label="T">${SIX}</x3ui-toolbar></div>`;
      document.body.append(host);
      made.push(host);
      const bar = host.querySelector('x3ui-toolbar'), log = overflows(bar);
      await frames(6);
      const settled = log.length, n = foldedOf(bar).join();
      await sleep(500);
      expect(log.length, `no x3ui-overflow while at rest at ${w}px`).to.equal(settled);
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

  it('the pinned select shrinks before More leaves the bar', async () => {
    const m = mount(SIX, {width: 560});
    await m.resize(100); // every button folded; the 96px select plus More do not fit in 100px
    expect(m.bar.folded).to.have.length(8);
    expect(rectIn(moreOf(m.bar), m.bar)).to.equal(true);
    expect(m.bar.querySelector('select').getBoundingClientRect().width).to.be.below(96);
  });
});

describe('@3sln/ui/toolbar: focus when More goes away', () => {
  it('focus on More moves to the last control, never the page', async () => {
    const m = mount(SIX, {width: 200});
    await frames(4);
    moreOf(m.bar).focus();
    await m.resize(600);
    expect(moreOf(m.bar).hidden).to.equal(true);
    const at = active(document);
    expect(at, 'not the body').to.not.equal(document.body);
    expect(at, 'the last button').to.equal(m.bar.children[7]);
    await sendKeys({press: 'ArrowLeft'});
    expect(active(document), 'arrows keep working').to.not.equal(document.body);
  });

  it('with the menu open, focus goes to the button that was focused in the menu, and the menu closes', async () => {
    const m = mount(SIX, {width: 200});
    await frames(4);
    moreOf(m.bar).focus();
    await sendKeys({press: 'ArrowDown'});
    expect(await until(() => menuOf(m.bar).open)).to.equal(true);
    await sendKeys({press: 'ArrowDown'});
    const entry = m.bar.shadowRoot.activeElement, idx = [...menuOf(m.bar).querySelectorAll(':scope>button')].indexOf(entry);
    expect(idx).to.be.greaterThan(-1);
    const target = m.bar.folded[idx];
    await m.resize(600);
    expect(active(document)).to.equal(target);
    expect(await until(() => !menuOf(m.bar).open)).to.equal(true);
    await frames(3);
    expect(active(document), 'focus stays on the button after the menu closed').to.equal(target);
  });
});

describe('@3sln/ui/toolbar: folded shortcuts', () => {
  it('a menu row shows the shortcut hint and aria-keyshortcuts (platform names, not Mod)', async () => {
    const html = BTN('Bold', 'aria-keyshortcuts="Control+B Meta+B" data-priority="1"') + BTN('Keep', 'data-priority="9"');
    const m = mount(html, {width: 70});
    await frames(4);
    const row = menuOf(m.bar).querySelector('button');
    expect(row.getAttribute('aria-keyshortcuts')).to.equal('Control+B Meta+B');
    const kbd = row.querySelector('kbd');
    expect(kbd, 'a hint').to.be.ok;
    expect(kbd.textContent).to.match(/B/);
    expect(kbd.textContent).to.not.match(/Mod|Control|Meta/);
    expect(kbd.getAttribute('aria-hidden')).to.equal('true');
  });

  it('works with the commands driver: folded commands show their bound keys', async () => {
    offs.push(sp.commands.register([{name: 'tb.key', label: 'Keyed', keys: ['Mod+Shift+Y'], run() {}}]));
    const m = mount(BTN('Z', 'data-command="tb.key" data-priority="1"') + BTN('Keep', 'data-priority="9"'), {width: 70});
    await frames(4);
    const row = menuOf(m.bar).querySelector('button');
    expect(row.getAttribute('aria-keyshortcuts')).to.match(/Shift\+(Meta|Control)\+Y|(Meta|Control)\+Shift\+Y/);
    expect(row.querySelector('kbd').textContent).to.match(/Y/);
  });
});

describe('@3sln/ui/toolbar: the disabled reason is visible', () => {
  const DIS = BTN('Undo', 'aria-disabled="true" aria-description="Nothing to undo" data-priority="1"') + BTN('Redo', 'data-priority="2"') + BTN('Keep', 'data-priority="9"');

  it('the tooltip text carries the reason while unavailable and drops it when available', async () => {
    const m = mount(DIS, {width: 600});
    await frames(3);
    const undo = m.bar.querySelector('[aria-label=Undo]');
    expect(undo.getAttribute('data-tip')).to.equal('Undo — Nothing to undo');
    undo.removeAttribute('aria-disabled'); undo.removeAttribute('aria-description');
    m.bar.refresh();
    expect(undo.hasAttribute('data-tip')).to.equal(false);
  });

  it('in More the disabled row shows the reason, is reachable by arrows, and cannot be activated', async () => {
    let ran = 0;
    offs.push(sp.commands.register([{name: 'tb.dis', label: 'Undo', disabled: 'Nothing to undo', run: () => ran++}]));
    const m = mount(BTN('Undo', 'data-command="tb.dis" data-priority="1"') + BTN('Redo', 'data-priority="2"') + BTN('Keep', 'data-priority="9"'), {width: 100});
    await frames(4);
    const rows = () => [...menuOf(m.bar).querySelectorAll(':scope>button')];
    const undoRow = rows().find(r => r.textContent.includes('Undo'));
    expect(undoRow.querySelector('.why').textContent).to.equal('Nothing to undo');
    expect(getComputedStyle(undoRow.querySelector('.why')).display).to.not.equal('none');
    moreOf(m.bar).focus();
    await sendKeys({press: 'ArrowDown'});
    expect(await until(() => menuOf(m.bar).open)).to.equal(true);
    const seen = [];
    for (let i = 0; i < rows().length; i++) { seen.push(m.bar.shadowRoot.activeElement); await sendKeys({press: 'ArrowDown'}); }
    expect(seen, 'arrows visit the unavailable row').to.include(undoRow);
    undoRow.focus();
    await sendKeys({press: 'Enter'});
    await frames(3);
    expect(ran, 'never runs').to.equal(0);
    expect(menuOf(m.bar).open, 'stays open').to.equal(true);
    await sendKeys({press: 'End'});
    expect(m.bar.shadowRoot.activeElement).to.equal(rows().at(-1));
    await sendKeys({press: 'Home'});
    expect(m.bar.shadowRoot.activeElement).to.equal(rows()[0]);
  });
});

describe('@3sln/ui/toolbar: arrows past the select, menu layout', () => {
  it('ArrowRight, ArrowLeft, Home and End leave a select; Up and Down stay with it', async () => {
    const m = mount(BTN('A') + BTN('B', 'data-priority="9"') + BTN('C', 'data-priority="5"') + '<select aria-label="S" style="inline-size:50px"><option>1</option><option>2</option></select>', {width: 150});
    await frames(4);
    const sel = m.bar.querySelector('select');
    sel.focus();
    await sendKeys({press: 'ArrowDown'});
    expect(active(document)).to.equal(sel);
    await sendKeys({press: 'ArrowRight'});
    expect(m.bar.shadowRoot.activeElement, 'forward from the select reaches More').to.equal(moreOf(m.bar));
    sel.focus();
    await sendKeys({press: 'Home'});
    expect(active(document)).to.equal(m.bar.children[1]);
    sel.focus();
    await sendKeys({press: 'End'});
    expect(m.bar.shadowRoot.activeElement).to.equal(moreOf(m.bar));
    sel.focus();
    await sendKeys({press: 'ArrowLeft'});
    expect(active(document)).to.equal(m.bar.children[1]);
  });

  it('plain and checkable rows share one text column, and the sheet has a header label', async () => {
    const html = BTN('Plain', 'data-priority="1"') + BTN('Toggle', 'aria-pressed="true" data-priority="2"') + BTN('Keep', 'data-priority="9"');
    const m = mount(html, {width: 100});
    await frames(4);
    moreOf(m.bar).click();
    expect(await until(() => menuOf(m.bar).open)).to.equal(true);
    const lefts = [...menuOf(m.bar).querySelectorAll('.t')].map(t => Math.round(t.getBoundingClientRect().left));
    expect(lefts).to.have.length(2);
    expect(lefts[0], 'labels start on one edge').to.equal(lefts[1]);
    expect(menuOf(m.bar).getAttribute('label')).to.equal('Test');
  });

  it('has contain: inline-size on the host', () => {
    const bar = mount(BTN('A')).bar;
    expect(getComputedStyle(bar).contain).to.include('inline-size');
  });
});

describe('@3sln/ui/toolbar: round 2', () => {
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
    expect(row.querySelector('.why').textContent).to.equal('Nothing to undo');
    expect(getComputedStyle(row).opacity).to.equal('1');
    expect(getComputedStyle(row.querySelector('.why')).opacity).to.equal('1');
    expect(getComputedStyle(row.querySelector('.t > :first-child')).opacity).to.equal('0.5');
  });

  it('the visible reason is hidden from the accessibility tree (the description carries it once)', async () => {
    const m = mount(BTN('Undo', 'aria-disabled="true" aria-description="Nothing to undo" data-priority="1"') + BTN('Keep', 'data-priority="9"'), {width: 60});
    await frames(4);
    const row = rows(m.bar)[0];
    expect(row.querySelector('.why').getAttribute('aria-hidden')).to.equal('true');
    expect(row.getAttribute('aria-description')).to.equal('Nothing to undo');
  });

  it('a bar in a flex row without flex: 1 keeps More visible and warns once in development', async () => {
    const calls = [], orig = console.warn;
    console.warn = (...a) => calls.push(a.join(' '));
    try {
      const wrap = document.createElement('div');
      wrap.style.cssText = 'display:flex;inline-size:600px';
      wrap.innerHTML = '<span>Label</span><x3ui-toolbar aria-label="Flex">' + FIVE + '</x3ui-toolbar>';
      document.body.append(wrap);
      made.push(wrap);
      const bar = wrap.querySelector('x3ui-toolbar');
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
