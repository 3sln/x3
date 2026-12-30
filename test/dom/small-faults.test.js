// Small things apps ran into on 0.4.0: a sheet's handle and its unseen Close, what Back and Escape reach just after a menu
// opens, where the focus goes after a press, sizes an app sets, and places without `style` attributes.
import {expect} from 'chai';
import {sendKeys, sendMouse, resetMouse} from '@web/test-runner-commands';
import {install} from '../../src/core/install.js';
import {install as installSelect} from '../../src/compositions/select/index.js';
import {install as installToast} from '../../src/compositions/toast/index.js';
import {install as installPick} from '../../src/compositions/pick/index.js';
import {install as installChart, chart} from '../../src/compositions/chart/index.js';
import {install as installApp} from '../../src/compositions/install-app/index.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 2500) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(15); return !!fn(); };
const ui = install(document);
const made = [];
afterEach(async () => { for (const f of made.splice(0).reverse()) f(); await resetMouse(); });
const put = html => { const d = document.createElement('div'); d.innerHTML = html; document.body.append(d); made.push(() => d.remove()); return d; };
const press = async el => { const r = el.getBoundingClientRect(); await sendMouse({type: 'click', position: [Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2)]}); };

describe('a sheet', () => {
  it('shows its handle 6 px below its edge, in a dialog and in a popover', async () => {
    const d = put('<dialog aria-label="Sheet"><p>Words</p><button data-close>Close</button></dialog><x3-popover label="Card" presentation="sheet"><p>x</p></x3-popover>');
    ui.dialog(d.firstChild).show({presentation: 'sheet'});
    const grip = d.querySelector('.x3-grip'), of = g => { const s = getComputedStyle(g, '::before'); return [s.marginTop, s.top, s.height, s.position]; };
    expect(grip.getBoundingClientRect().top - d.firstChild.getBoundingClientRect().top).to.be.closeTo(0, 1);
    expect(of(grip)).to.deep.equal(['6px', 'auto', '4px', 'static']);
    d.firstChild.close();
    const pop = d.querySelector('x3-popover');
    pop.show();
    expect(of(pop.shadowRoot.querySelector('.grip'))).to.deep.equal(['6px', 'auto', '4px', 'static']);
    pop.hide();
  });
  it('a popover, a menu and a pick have an unseen Close at the end as a sheet, and none otherwise', async () => {
    const d = put('<x3-menu presentation="sheet"><button>One</button></x3-menu><x3-popover label="Card" presentation="popover"><p>x</p></x3-popover>'), [menu, pop] = d.children;
    menu.show();
    const end = menu.shadowRoot.querySelector('.end');
    expect([end.textContent, end.checkVisibility(), end.getBoundingClientRect().width]).to.deep.equal(['Close', true, 1]);
    end.click();
    expect(menu.open).to.equal(false);
    pop.show({x: 100, y: 100});
    expect(pop.shadowRoot.querySelector('.end').checkVisibility()).to.equal(false);
    pop.hide();
    const p = installPick(ui).create({presentation: 'sheet', sources: [{id: 'a', label: 'A', run: () => [{id: '1', title: 'One'}]}]});
    made.push(() => p.dispose());
    p.open();
    const last = p.dialog.lastElementChild;
    expect([last.localName, last.textContent, last.checkVisibility()]).to.deep.equal(['button', 'Close', true]);
    const g = p.dialog.querySelector('.x3-grip').getBoundingClientRect(), box = p.dialog.getBoundingClientRect();
    expect([g.left, g.width], 'its handle is in the middle').to.deep.equal([box.left, box.width]);
    last.click();
    expect(p.isOpen).to.equal(false);
  });
});

describe('just after a menu opens', () => {
  it('one step back closes it', () => {
    const d = put('<button>Open</button><x3-menu><button>One</button></x3-menu>'), m = d.lastChild;
    m.show(d.firstChild);
    expect([ui.layers.blocking, ui.layers.top === m, ui.layers.back(), m.open]).to.deep.equal([true, true, true, false]);
    expect(ui.layers.back()).to.equal(false);
  });
  it('Escape closes it, also while the tooltip of its button shows', async () => {
    const d = put('<button aria-label="More" style="position:fixed;left:200px;top:200px"><i></i></button><x3-menu><button>One</button></x3-menu>'), [b, m] = d.children, tip = () => document.querySelector('x3-tooltip:popover-open');
    await sendKeys({press: 'Shift'});
    b.focus({focusVisible: true});
    expect(await until(tip)).to.equal(true);
    m.show(b);
    b.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true, cancelable: true, composed: true}));
    expect(m.open).to.equal(false);
    // with nothing open the tooltip takes it
    b.blur();
    await sendKeys({press: 'Shift'});
    b.focus({focusVisible: true});
    expect(await until(tip)).to.equal(true);
    const e = new KeyboardEvent('keydown', {key: 'Escape', bubbles: true, cancelable: true, composed: true});
    b.dispatchEvent(e);
    expect([e.defaultPrevented, tip()]).to.deep.equal([true, null]);
  });
});

describe('the focus after a press', () => {
  it('a dialog opened by a press that gave nothing the focus (Safari) gives it to what was pressed', async () => {
    const d = put('<button>Open</button><dialog aria-label="Name"><button data-close>Close</button></dialog>'), [b, dlg] = d.children;
    b.addEventListener('mousedown', e => e.preventDefault());
    b.addEventListener('click', () => ui.dialog(dlg).show());
    document.activeElement?.blur();
    await press(b);
    expect([dlg.open, document.activeElement !== b]).to.deep.equal([true, true]);
    await sendKeys({press: 'Escape'});
    expect(await until(() => document.activeElement === b)).to.equal(true);
  });
  it('a press on a toast\'s button leaves it where it was, on what is no field too', async () => {
    const d = put('<main tabindex="-1">Page</main>'), main = d.firstChild, t = installToast(ui);
    let ran = 0, lost = 0;
    main.focus();
    main.addEventListener('blur', () => { lost++; });
    t.show('Removed', {action: {label: 'Undo', run: () => { ran++; }}});
    const region = document.querySelector('x3-toasts');
    await until(() => region?.shadowRoot.querySelector('.t button'));
    await sleep(400);
    await press([...region.shadowRoot.querySelectorAll('.t button')].find(b => b.textContent === 'Undo'));
    await sleep(50);
    expect([ran, lost, document.activeElement === main]).to.deep.equal([1, 0, true]);
  });
});

describe('sizes', () => {
  it('an icon-only button is square, and takes the size an app sets', () => {
    const d = put('<button class="x3-quiet" aria-label="Add"><x3-icon key="add"></x3-icon></button><button class="x3-quiet" aria-label="Add" style="inline-size:36px;block-size:36px;min-block-size:0"><x3-icon key="add"></x3-icon></button>');
    const [a, b] = [...d.children].map(x => x.getBoundingClientRect());
    expect(a.width).to.equal(a.height);
    expect([b.width, b.height]).to.deep.equal([36, 36]);
  });
  it('a select with a long label keeps to an auto grid track; where there is room, and in a box that fits its content, it is as wide as the label', async () => {
    installSelect(ui);
    const html = `<x3-select aria-label="Deck"><option>${'A very long deck name '.repeat(5)}</option></x3-select>`;
    const d = put(`<form style="display:grid;inline-size:300px">${html}</form><div style="inline-size:2000px">${html}</div><div style="display:inline-flex">${html}</div>`);
    await sleep(60);
    const [grid, wide, fit] = [...d.querySelectorAll('x3-select')].map(s => s.getBoundingClientRect().width);
    expect(grid).to.equal(300);
    expect(wide).to.be.within(400, 1500);
    expect(fit).to.equal(wide);
  });
  it('a text breaks its lines the same whether one may write in it or not', () => {
    const p = put('<p contenteditable="false">Words</p><p>Words</p>').firstChild, wrap = () => getComputedStyle(p).textWrapStyle ?? getComputedStyle(p).textWrap;
    const was = wrap();
    p.contentEditable = 'true';
    expect(wrap()).to.equal(was);
  });
});

describe('a strict content policy', () => {
  const page = async (csp, script) => {
    const f = document.createElement('iframe');
    f.srcdoc = `<!doctype html><html lang="en"><head>${csp}<title>x</title></head><body><div id="at"></div></body></html>`;
    const loaded = new Promise(r => f.addEventListener('load', r, {once: true}));
    document.body.append(f);
    made.push(() => f.remove());
    await loaded;
    return script(f.contentDocument, f.contentWindow);
  };
  const CSP = '<meta http-equiv="Content-Security-Policy" content="style-src \'self\'">';
  it('a chart puts its marks in their places', () => page(CSP, (doc, win) => {
    const refused = [];
    doc.addEventListener('securitypolicyviolation', e => refused.push(e.violatedDirective));
    const s = new win.CSSStyleSheet();
    s.replaceSync('@layer x3.norm, x3.tokens, x3.base;');
    doc.adoptedStyleSheets = [s];
    const u = install(doc);
    installChart(u);
    const c = chart(doc.querySelector('#at'), {label: 'A "b" style="x"', x: ['a', 'b', 'c'], series: [{label: 'S', values: [1, 3, 2]}]});
    made.push(() => { c.dispose(); u.dispose(); });
    expect([doc.querySelector('style[data-x3-order]'), doc.querySelector('.x3-chart-x span:last-child').style.insetInlineStart]).to.deep.equal([null, '100%']);
    expect(doc.querySelector('figcaption strong').textContent).to.equal('A "b" style="x"');
    return sleep(50).then(() => expect(refused).to.deep.equal([]));
  }));
});

it('the install steps follow what the app says while they are open, and a value still to come is no yes', () => {
  const cellOf = v => { const l = new Set(); return {has: v !== undefined, v: v ?? {pending: true}, onDirty(f) { l.add(f); return () => l.delete(f); }, getValue() { return this.v; }, hasValue() { return this.has; }, set(x) { this.has = true; this.v = x; for (const f of l) f(); }, l}; };
  const f = document.createElement('iframe');
  document.body.append(f);
  made.push(() => f.remove());
  const done = cellOf(), text = cellOf('Save A first'), doc = f.contentDocument, u = install(doc), d = installApp(u, {platform: 'ios-safari', name: 'Tally', before: {text, label: 'Save', run() {}, done}});
  made.push(() => { d.dispose(); u.dispose(); });
  const said = d.show();
  return (async () => {
    await until(() => doc.querySelector('dialog[open]'));
    const now = () => [...doc.querySelectorAll('dialog [data-now]')].map(x => x.localName);
    expect(now()).to.include('p').and.not.include('ol');
    text.set('Save B first');
    expect(doc.querySelector('dialog').textContent).to.include('Save B first');
    done.set(true);
    expect(now()).to.include('ol');
    doc.querySelector('dialog').close();
    await said;
    expect([done.l.size, text.l.size]).to.deep.equal([0, 0]);
  })();
});
