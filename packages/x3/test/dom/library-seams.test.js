// What a library built on x3 uses from it (P5.95): focusTo, uiOf and ui.componentSheet, player labels in the
// language of the element the player is attached for, the busy look of a button, and the scrubber's thumb at either end.
import {expect} from 'chai';
import {executeServerCommand, sendKeys} from '@web/test-runner-commands';
import {install, focusTo, uiOf, i18n} from '../../src/core/index.js';
import {install as installControls} from '../../src/compositions/player-controls/index.js';
import {cell} from '../../src/internal/cells.js';

const ui = install(document);
const controls = installControls(ui);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 3000) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(15); return !!fn(); };
const click = (x, y) => executeServerCommand('mouse', {type: 'click', x: Math.round(x), y: Math.round(y)});
const media = q => executeServerCommand('media', q).catch(() => {});

const made = [];
const mk = (html, parent = document.body) => { const t = document.createElement('template'); t.innerHTML = html.trim(); const el = t.content.firstChild; parent.append(el); made.push(el); return el; };
const shadowed = (lang, html) => {
  const host = mk(`<div${lang ? ` lang="${lang}"` : ''}></div>`), root = host.attachShadow({mode: 'open'});
  root.adoptedStyleSheets = [...ui.css.shadow];
  root.innerHTML = html;
  return {host, root};
};
/** A transport over plain cells, loaded (it has a title and a duration). */
const transport = () => ({
  title: cell('Tone'), duration: cell(100), playing: cell(false), position: cell(0), rate: cell(1),
  play() { this.playing.setValue(true); }, pause() { this.playing.setValue(false); }, seek(s) { this.position.setValue(s); }, setRate(r) { this.rate.setValue(r); },
});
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

describe('uiOf and ui.componentSheet', () => {
  it('finds ui from an element in a shadow root, from the document, and nothing elsewhere', () => {
    const {root} = shadowed(null, '<p><span>x</span></p>');
    expect(uiOf(root.querySelector('span'))).to.equal(ui);
    expect(uiOf(root)).to.equal(ui);
    expect(uiOf(document)).to.equal(ui);
    expect(uiOf(document.implementation.createHTMLDocument('').createElement('p'))).to.equal(null);
    expect(uiOf(null)).to.equal(null);
  });

  it('a component sheet opens with x3 layer order, is shared per text, and beats base inside its root', () => {
    const css = '.card{padding-left:7px}button{color:rgb(1,2,3)}';
    const s = ui.componentSheet(css);
    expect(ui.componentSheet(css)).to.equal(s);
    expect(s.cssRules[0]).to.be.instanceOf(CSSLayerStatementRule);
    expect([...s.cssRules[0].nameList]).to.deep.equal(['x3.norm', 'x3.tokens', 'x3.base']);
    // adopted BEFORE x3's own sheets, the layer order still holds: an app layer declared later ranks above x3.base
    const host = mk('<div></div>'), root = host.attachShadow({mode: 'open'});
    root.adoptedStyleSheets = [s, ui.sheet`@layer app{button{background-color:rgb(4,5,6)}}`, ...ui.css.shadow];
    root.innerHTML = '<div class="card"></div><button class="x3-secondary">b</button>';
    expect(getComputedStyle(root.querySelector('.card')).paddingLeft).to.equal('7px');
    const b = root.querySelector('button');
    expect(getComputedStyle(b).color, 'unlayered component CSS wins').to.equal('rgb(1, 2, 3)');
    expect(getComputedStyle(b).backgroundColor, 'a later layer ranks above x3.base').to.equal('rgb(4, 5, 6)');
  });
});

describe('player labels follow the language of the attached element', () => {
  it('a lang="de" player in an English page, through a shadow root, and back when it is released', async () => {
    const tr = transport(), {host, root} = shadowed('de', '<div><button data-command="player.toggle"></button><x3-player-scrubber></x3-player-scrubber></div>');
    const offBind = ui.commands.bindAll(root);
    const off = controls.attach(tr, {element: root.querySelector('div')});
    try {
      i18n.text(host, t => t('Play'), 'x3.player-controls'); // starts the German load
      await i18n.ready();
      expect(ui.commands.get('player.toggle').label).to.equal('Wiedergabe');
      expect(root.querySelector('button').getAttribute('aria-label')).to.equal('Wiedergabe');
      expect(ui.commands.get('player.seek').label).to.equal('Wiedergabeposition');
      // the scrubber in the same root speaks German too (its own labels follow its own element)
      const sc = root.querySelector('x3-player-scrubber');
      sc.transport = tr;
      await until(() => sc.shadowRoot?.querySelector('.track')?.getAttribute('aria-label') === 'Wiedergabeposition');
      expect(sc.shadowRoot.querySelector('.track').getAttribute('aria-label')).to.equal('Wiedergabeposition');
      // the language changes: refresh, as for any lang change
      host.setAttribute('lang', 'en');
      i18n.refresh();
      expect(ui.commands.get('player.toggle').label).to.equal('Play');
      host.setAttribute('lang', 'de');
      i18n.refresh();
      expect(ui.commands.get('player.toggle').label).to.equal('Wiedergabe');
      sc.transport = null;
    } finally { off(); offBind(); }
    // a document-level attachment: the document's language
    const off2 = controls.attach(tr);
    try { expect(ui.commands.get('player.toggle').label).to.equal('Play'); } finally { off2(); }
  });

  it('an element-only attach keeps the options of the registration', () => {
    const tr = transport();
    const a = controls.attach(tr, {prefix: 'p2', skip: [5, 15]});
    const {root} = shadowed('de', '<div></div>');
    const b = controls.attach(tr, {element: root.firstChild});
    try {
      expect(ui.commands.get('p2.back'), 'still the prefixed registration').to.not.equal(null);
      expect(ui.commands.get('p2.back').label).to.equal('5 Sekunden zurück');
    } finally { b(); a(); }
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

describe('the scrubber thumb fits at both ends', () => {
  for (const dir of ['ltr', 'rtl']) {
    it(`${dir}: the thumb is inside the scrubber at 0, 50 and 100%, the hit target 44 px or more on touch`, async () => {
      // --x3-hit as a coarse pointer (or touch mode) sets it
      const tr = transport(), wrap = mk(`<div dir="${dir}" style="inline-size:320px;padding:0;margin:20px;--x3-hit:2.75rem"><x3-player-scrubber></x3-player-scrubber></div>`);
      const sc = wrap.firstChild;
      sc.transport = tr;
      await until(() => sc.shadowRoot?.querySelector('.knob'));
      const knob = sc.shadowRoot.querySelector('.knob'), track = sc.shadowRoot.querySelector('.track'), rail = sc.shadowRoot.querySelector('.rail');
      const box = sc.getBoundingClientRect();
      expect(track.getBoundingClientRect().height).to.be.at.least(44);
      expect(track.getBoundingClientRect().width, 'the hit target spans the scrubber').to.be.closeTo(box.width, 0.5);
      for (const [at, f] of [[0, 0], [50, 0.5], [100, 1]]) {
        tr.position.setValue(at);
        await until(() => track.style.getPropertyValue('--f') === String(f));
        const k = knob.getBoundingClientRect(), r = rail.getBoundingClientRect();
        expect(k.left, `${at}%: left edge`).to.be.at.least(box.left - 0.5);
        expect(k.right, `${at}%: right edge`).to.be.at.most(box.right + 0.5);
        // time runs left to right in every direction: the thumb's centre is at f along the rail
        expect(k.left + k.width / 2, `${at}%: centre`).to.be.closeTo(r.left + r.width * f, 1);
      }
      // the rail ends half a thumb in from each side
      const k = knob.getBoundingClientRect(), r = rail.getBoundingClientRect();
      expect(r.left - box.left).to.be.closeTo(k.width / 2, 0.5);
      expect(box.right - r.right).to.be.closeTo(k.width / 2, 0.5);
      sc.transport = null;
    });
  }

  it('a click at the rail end seeks to the end, and on the inset before it to 0', async () => {
    const tr = transport(), sc = mk('<div style="inline-size:300px;margin:20px"><x3-player-scrubber></x3-player-scrubber></div>').firstChild;
    sc.transport = tr;
    await until(() => sc.shadowRoot?.querySelector('.rail'));
    const r = sc.shadowRoot.querySelector('.rail').getBoundingClientRect(), y = r.top + r.height / 2, box = sc.getBoundingClientRect();
    await click(r.right, y);
    expect(await until(() => tr.position.getValue() > 99)).to.equal(true);
    await click(box.left + 2, y);
    expect(await until(() => tr.position.getValue() === 0)).to.equal(true);
    await click(r.left + r.width / 2, y);
    expect(await until(() => Math.abs(tr.position.getValue() - 50) < 1)).to.equal(true);
    sc.transport = null;
  });
});
