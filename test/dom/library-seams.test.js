// What a library built on x3 uses from it (P5.95): focusTo, uiOf and `sheet` (P5.111), and the busy look of a button.
import {expect} from 'chai';
import {executeServerCommand, sendKeys} from '@web/test-runner-commands';
import {install, focusTo, uiOf} from '../../src/core/index.js';
import * as x3css from '../../src/core/sheets.js';
import {sheet} from '../../src/core/sheet.js';

const ui = install(document);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 3000) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(15); return !!fn(); };
const click = (x, y) => executeServerCommand('mouse', {type: 'click', x: Math.round(x), y: Math.round(y)});
const media = q => executeServerCommand('media', q).catch(() => {});

const made = [];
const mk = (html, parent = document.body) => { const t = document.createElement('template'); t.innerHTML = html.trim(); const el = t.content.firstChild; parent.append(el); made.push(el); return el; };
const shadowed = (lang, html) => {
  const host = mk(`<div${lang ? ` lang="${lang}"` : ''}></div>`), root = host.attachShadow({mode: 'open'});
  root.adoptedStyleSheets = x3css.SHEETS.map(s => s(ui.doc));
  root.innerHTML = html;
  return {host, root};
};
afterEach(() => { for (const el of made.splice(0)) el.remove(); document.activeElement?.blur?.(); });

describe('focusTo (exported)', () => {
  it('rings only after a key, never with quiet', async () => {
    const a = mk('<button>A</button>'), b = mk('<button>B</button>');
    const [x, y] = [a.getBoundingClientRect().left + 5, a.getBoundingClientRect().top + 5];
    await click(x, y); // the last input is a pointer
    focusTo(b);
    expect(document.activeElement).to.equal(b);
    expect(b.matches(':focus-visible'), 'no ring after a pointer').to.equal(false);
    a.focus();
    await sendKeys({press: 'Shift'}); // the last input is a key
    focusTo(b);
    expect(document.activeElement).to.equal(b);
    // engines without the focusVisible option ring by their own rule: Chromium and Firefox both take the option
    expect(b.matches(':focus-visible'), 'a ring after a key').to.equal(true);
    a.focus();
    focusTo(b, {quiet: true});
    expect(b.matches(':focus-visible'), 'quiet never rings').to.equal(false);
  });
});

describe('uiOf and sheet', () => {
  it('finds ui from an element in a shadow root, from the document, and nothing elsewhere', () => {
    const {root} = shadowed(null, '<p><span>x</span></p>');
    expect(uiOf(root.querySelector('span'))).to.equal(ui);
    expect(uiOf(root)).to.equal(ui);
    expect(uiOf(document)).to.equal(ui);
    expect(uiOf(document.implementation.createHTMLDocument('').createElement('p'))).to.equal(null);
    expect(uiOf(null)).to.equal(null);
  });

  it('a component sheet opens with x3 layer order, is one per document, and beats base inside its root', () => {
    const card = sheet('.card{padding-left:7px}button{color:rgb(1,2,3)}');
    const s = card(document);
    expect(card(document)).to.equal(s);
    expect(s.cssRules[0]).to.be.instanceOf(CSSLayerStatementRule);
    expect([...s.cssRules[0].nameList]).to.deep.equal(['x3.norm', 'x3.tokens', 'x3.base']);
    // adopted BEFORE x3's own sheets, the layer order still holds: an app layer declared later ranks above x3.base
    const host = mk('<div></div>'), root = host.attachShadow({mode: 'open'});
    root.adoptedStyleSheets = [s, sheet`@layer app{button{background-color:rgb(4,5,6)}}`(ui.doc), x3css.norm(ui.doc), x3css.buttons(ui.doc)];
    root.innerHTML = '<div class="card"></div><button class="x3-secondary">b</button>';
    expect(getComputedStyle(root.querySelector('.card')).paddingLeft).to.equal('7px');
    const b = root.querySelector('button');
    expect(getComputedStyle(b).color, 'unlayered component CSS wins').to.equal('rgb(1, 2, 3)');
    expect(getComputedStyle(b).backgroundColor, 'a later layer ranks above x3.base').to.equal('rgb(4, 5, 6)');
  });
});

describe('a busy button', () => {
  afterEach(() => media({forcedColors: 'none', reducedMotion: 'no-preference'}));

  it('is dimmed with a progress cursor, stays focusable, and nothing animates', async () => {
    await media({reducedMotion: 'reduce'});
    for (const role of ['x3-primary', 'x3-secondary', 'x3-quiet', 'x3-danger', 'x3-plain']) {
      const b = mk(`<button class="${role}">Save</button>`);
      const idle = getComputedStyle(b).opacity;
      b.setAttribute('aria-busy', 'true');
      const s = getComputedStyle(b);
      expect(s.cursor, role).to.equal('progress');
      expect(Number(s.opacity), role).to.be.below(Number(idle));
      expect(Number(s.opacity), `${role}: not the disabled look`).to.be.above(0.45);
      expect(b.getAnimations(), `${role}: no animation`).to.have.length(0);
      b.focus();
      expect(document.activeElement, `${role}: focusable`).to.equal(b);
      expect(b.matches(':focus-visible') || b.matches(':focus'), role).to.equal(true);
    }
  });

  it('shows a dashed border in forced colours', async () => {
    const b = mk('<button class="x3-primary" aria-busy="true">Save</button>');
    await media({forcedColors: 'active'});
    expect(getComputedStyle(b).borderTopStyle).to.equal('dashed');
    b.removeAttribute('aria-busy');
    expect(getComputedStyle(b).borderTopStyle).to.equal('solid');
  });

  it("ui.confirm's gated OK is busy while the gate runs", async () => {
    let release;
    const answer = ui.confirm({body: 'Delete?', gate: () => new Promise(r => { release = r; })});
    const yes = await (async () => { await until(() => document.querySelector('dialog[open] button[value=ok]')); return document.querySelector('dialog[open] button[value=ok]'); })();
    yes.click();
    expect(await until(() => yes.getAttribute('aria-busy') === 'true')).to.equal(true);
    expect(getComputedStyle(yes).cursor).to.equal('progress');
    release();
    expect(await answer).to.equal(true);
  });
});
