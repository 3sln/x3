// Focus rings (P5.70): a ring shows only for keyboard focus. Every surface opened with a real mouse leaves nothing matching
// `:focus-visible` (the nook's menu, its options, a tile's long-press card, a dialog, a sheet, a tour); opened from the keyboard,
// the control that takes focus rings. Containers focused to be read out never ring. Real mouse and keys, Chromium and Firefox.
import {expect} from 'chai';
import {executeServerCommand, sendKeys} from '@web/test-runner-commands';
import {install} from '../../src/core/install.js';
import {focusTo} from '../../src/core/focus.js';
import {install as installNook} from '../../src/compositions/nook/index.js';
import {tour} from '../../src/compositions/tour/index.js';
import {overlay} from '../../src/internal/overlay.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 3000) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(15); return !!fn(); };
const ui = install(document, {app: 'ring'});
const nook = installNook(ui);
const K = id => `x3:v1:app:ring:preferences:nook.${id}`;
localStorage.setItem(K('hinted'), 'true');
ui.commands.register([
  {name: 'r.play', label: 'Play', icon: 'play', group: 'Playback', quick: 90, run() {}},
  {name: 'r.dark', label: 'Dark', icon: 'dark', group: 'Display', run() {}},
]);

/** Everything that matches :focus-visible, through shadow roots. */
const ringed = () => {
  const out = [];
  const walk = root => { for (const el of root.querySelectorAll('*')) { if (el.matches(':focus-visible')) out.push(el.localName + (el.className ? `.${String(el.className).split(' ')[0]}` : '')); if (el.shadowRoot) walk(el.shadowRoot); } };
  walk(document);
  return out;
};
const active = () => { let a = document.activeElement; while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement; return a; };
const click = (x, y, button = 'left') => executeServerCommand('mouse', {type: 'click', x: Math.round(x), y: Math.round(y), button});
const centre = el => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
/** A point on the handle's visible part (the circle is mostly off screen). */
const onHandle = h => { const r = h.firstChild.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }; // the mark: the visible part's centre (the dot's, or the circle's)

const made = [];
const mk = html => { const t = document.createElement('template'); t.innerHTML = html.trim(); const el = t.content.firstChild; document.body.append(el); made.push(el); return el; };
afterEach(async () => {
  for (const d of document.querySelectorAll('dialog[open]')) d.close();
  for (const el of made.splice(0)) el.remove();
  await executeServerCommand('mouse', {type: 'move', x: 1, y: 1});
});

describe('focus rings: only for the keyboard', function () {
  this.timeout(20000);

  it('focusTo rings after a key, not after a press, and never on a quiet container', async () => {
    const b = mk('<button type="button" style="position:fixed;left:20px;top:20px">B</button>'), c = mk('<div tabindex="-1">box</div>'), d = mk('<button type="button">D</button>');
    await click(...centre(b));
    focusTo(c);
    expect(c.matches(':focus-visible'), 'a container after a press').to.equal(false);
    focusTo(d);
    expect(d.matches(':focus-visible'), 'a control after a press').to.equal(false);
    await sendKeys({press: 'Shift'});
    focusTo(b);
    expect(b.matches(':focus-visible'), 'a control after a key').to.equal(true);
    focusTo(c, {quiet: true});
    expect(c.matches(':focus-visible'), 'a quiet container, even after a key').to.equal(false);
  });

  it('the nook menu, its options and a tile\'s long-press card, opened with the mouse, ring nothing; from the keyboard the tile rings', async () => {
    const app = mk('<button type="button" style="position:fixed;left:20px;top:20px">App</button>');
    const f = mk('<x3-nook-frame app="ring" always style="display:block;block-size:100vh"><main></main></x3-nook-frame>');
    await until(() => f.handle);
    const h = f.handle;
    // keyboard first, so the browser's own rule (the new focus inherits the old one's ring) would ring what a click opens
    app.focus();
    await sendKeys({press: 'Shift'});
    await click(...onHandle(h));
    const menu = () => f.root.querySelector('x3-popover.menu');
    expect(await until(() => menu()?.open && f.root.activeElement?.classList.contains('tile')), 'the menu focused a tile').to.equal(true);
    await sleep(50);
    expect(ringed(), 'menu opened with the mouse').to.deep.equal([]);
    // the tile's long-press card (a right-click)
    const tile = [...menu().querySelectorAll('.groups .tile')].find(t => t.dataset.name === 'r.dark');
    await click(...centre(tile), 'right');
    const card = () => menu().querySelector('x3-menu');
    expect(await until(() => card()?.open), 'the card opened').to.equal(true);
    await sleep(50);
    expect(ringed(), 'card opened with the mouse').to.deep.equal([]);
    f.close();
    await until(() => !menu().open);
    // the options (a right-click on the handle)
    await click(...onHandle(h), 'right');
    const opts = () => [...f.root.children].find(e => e.localName === 'x3-menu');
    expect(await until(() => opts()?.open), 'the options opened').to.equal(true);
    await sleep(50);
    expect(ringed(), 'options opened with the mouse').to.deep.equal([]);
    await sendKeys({press: 'Escape'});
    await until(() => !opts()?.open);
    // from the keyboard: Enter on the handle opens the menu with a ringed tile
    h.focus();
    await sendKeys({press: 'Enter'});
    expect(await until(() => menu().open && f.root.activeElement?.classList.contains('tile')), 'opened from the keyboard').to.equal(true);
    expect(active().matches(':focus-visible'), 'the focused tile rings').to.equal(true);
    f.close();
  });

  it('a sheet keeps focus that its content took before the open settled (the toggle lands a task after show)', async () => {
    const pop = mk('<x3-popover presentation="sheet" label="Sheet"><input type="text"></x3-popover>');
    pop.show();
    expect(pop.open).to.equal(true);
    const input = pop.querySelector('input');
    input.focus(); // content that shows at once and focuses itself, before the toggle event runs opened()
    expect(active()).to.equal(input);
    expect(await until(() => pop.matches(':popover-open'))).to.equal(true);
    await new Promise(r => pop.addEventListener('x3-open', r, {once: true}));
    expect(active(), 'the content keeps focus').to.equal(input);
    pop.hide();
  });

  it('a dialog, a sheet and a tour opened with the mouse ring nothing', async () => {
    const go = mk('<button type="button" style="position:fixed;left:20px;top:20px">Open</button>');
    const dlg = mk('<dialog><p>Text</p><button type="button" data-close>OK</button></dialog>');
    go.onclick = () => ui.dialog(dlg).show({presentation: 'dialog'});
    go.focus();
    await sendKeys({press: 'Shift'}); // the last input was a key: the browser alone would carry the ring over
    await click(...centre(go));
    expect(await until(() => dlg.open)).to.equal(true);
    await sleep(50);
    expect(ringed(), 'dialog').to.deep.equal([]);
    dlg.close();
    const pop = mk('<x3-popover presentation="sheet" label="Sheet"><p>Sheet</p><button type="button">Act</button></x3-popover>');
    go.onclick = () => pop.show(go);
    await click(...centre(go));
    expect(await until(() => pop.open)).to.equal(true);
    await sleep(50);
    expect(active(), 'the sheet took focus').to.equal(pop);
    expect(ringed(), 'sheet').to.deep.equal([]);
    pop.hide();
    const t = tour(ui, {id: `ring${Date.now()}`, steps: [{id: 'a', title: 'A', text: 'Step', target: go}]});
    go.onclick = () => t.start();
    await click(...centre(go));
    const callout = () => overlay(ui).element?.querySelector('[data-x3-tour]')?.shadowRoot?.querySelector('.x3tour-callout');
    expect(await until(() => callout() && !callout().hidden)).to.equal(true);
    await sleep(50);
    expect(ringed(), 'tour').to.deep.equal([]);
    t.stop();
  });
});
