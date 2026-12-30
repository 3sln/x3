// One dismissal convention per medium (less UI): the grip is a real button, Escape and Back step back inside a surface
// before they close it, a dialog with unsaved input ignores the scrim, and the controls the convention removes are gone.
// Back is the platform's CloseWatcher, feature-detected: those cases skip where the engine has none (Firefox today).
import {expect} from 'chai';
import {executeServerCommand, sendKeys} from '@web/test-runner-commands';
import {install} from '../../src/core/install.js';
import {backStep} from '../../src/internal/back.js';
import {install as installKeymap} from '../../src/compositions/keymap/index.js';
import {install as installFeedback} from '../../src/compositions/feedback/index.js';
import * as x3css from '../../src/core/sheets.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const frames = (n = 3) => new Promise(r => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); });
const until = async (fn, ms = 2500) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(15); return !!fn(); };
const mouse = (type, x, y) => executeServerCommand('mouse', {type, x, y});
const click = async (x, y) => { await mouse('move', x, y); await mouse('down', x, y); await mouse('up', x, y); };
const HAS_CLOSE_WATCHER = 'CloseWatcher' in window;

const ui = install(document);
const made = [];
const mk = html => {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  const el = t.content.firstElementChild;
  document.body.append(el);
  made.push(el);
  return el;
};
afterEach(() => {
  for (const d of document.querySelectorAll('dialog[open]')) d.close();
  while (made.length) made.pop().remove();
});

/** Collect every CloseWatcher the page makes from now on (requestClose() is the platform's own Back / close request). */
function watchers() {
  const Real = window.CloseWatcher, made = [];
  window.CloseWatcher = class extends Real { constructor(...a) { super(...a); made.push(this); } };
  return Object.assign(made, {restore() { window.CloseWatcher = Real; }});
}

describe('the grip is for a finger alone', () => {
  it('a dialog sheet: hidden from assistive technology, never focused, 44px; the sheet itself takes the focus; a tap closes it', async function () {
    this.retries(2); // real input
    const d = mk('<dialog aria-label="Sheet"><p>x</p><input id="in"></dialog>');
    let p = ui.dialog(d).show({presentation: 'sheet'});
    await frames(6);
    const g = d.querySelector('.x3-grip');
    expect(g.getAttribute('aria-hidden')).to.equal('true');
    expect(g.getBoundingClientRect().height).to.be.at.least(44);
    expect(document.activeElement, 'the sheet, not its field').to.equal(d);
    g.focus();
    expect(document.activeElement, 'not focusable').to.equal(d);
    await sendKeys({press: 'Tab'});
    expect(document.activeElement.id).to.equal('in');
    await sendKeys({press: 'Escape'});
    expect(await p).to.equal('');
    p = ui.dialog(d).show({presentation: 'sheet'});
    await frames(8);
    const r = d.querySelector('.x3-grip').getBoundingClientRect();
    await click(r.left + r.width / 2, r.top + 12); // the bar's strip: the lower part of the box lies under the content
    expect(await p).to.equal('');
  });

  it('autofocus in a sheet still takes it', async () => {
    const d = mk('<dialog aria-label="Sheet"><button>a</button><input id="in" autofocus></dialog>');
    ui.dialog(d).show({presentation: 'sheet'});
    expect(document.activeElement.id).to.equal('in');
    d.close();
  });

  it('a popover sheet and a menu sheet: the same, in the shadow root', async function () {
    this.retries(2);
    const pop = mk('<x3-popover presentation="sheet" label="Pick one"><p style="padding:1rem">content</p></x3-popover>');
    pop.show();
    await frames(8);
    const g = pop.shadowRoot.querySelector('.grip');
    expect(g.getAttribute('aria-hidden')).to.equal('true');
    expect(g.getBoundingClientRect().height).to.be.at.least(44);
    g.focus();
    expect(pop.shadowRoot.activeElement).to.equal(null);
    const r = g.getBoundingClientRect();
    await click(r.left + r.width / 2, r.top + 12);
    expect(await until(() => !pop.open)).to.equal(true);
    const menu = mk('<x3-menu presentation="sheet" label="Actions"><button>One</button></x3-menu>');
    menu.show();
    await frames(8);
    menu.shadowRoot.querySelector('.grip').click();
    expect(await until(() => !menu.open)).to.equal(true);
  });

  it('a popover with no sheet has no grip to reach (display none: out of the tab order)', async () => {
    const pop = mk('<x3-popover presentation="popover" label="x"><p>content</p></x3-popover>');
    pop.show({x: 100, y: 100});
    await frames(4);
    expect(getComputedStyle(pop.shadowRoot.querySelector('.grip')).display).to.equal('none');
  });
});

describe('confirm is a centred alert', () => {
  it('on a phone-width screen it has no grip and no sheet', async () => {
    const f = document.createElement('iframe');
    f.style.cssText = 'width:390px;height:600px;border:0';
    document.body.append(f);
    made.push(f);
    const u = install(f.contentDocument);
    const ok = u.confirm({title: 'Delete?'});
    await until(() => f.contentDocument.querySelector('dialog[open]'));
    const d = f.contentDocument.querySelector('dialog[open]');
    expect(d.dataset.presentation).to.equal('dialog');
    expect(d.querySelector('.x3-grip')).to.equal(null);
    d.close('');
    expect(await ok).to.equal(false);
  });
});

describe('a dialog with unsaved input ignores the scrim', () => {
  it('while dirty() is true a press on the scrim does nothing; Escape still closes; clean again, the scrim closes', async function () {
    this.retries(2);
    let dirty = true;
    const d = mk('<dialog style="inline-size:300px"><textarea></textarea></dialog>');
    let p = ui.dialog(d, {dirty: () => dirty}).show({presentation: 'dialog'});
    await frames(6);
    expect(await until(() => d.getAttribute('closedby') === 'closerequest')).to.equal(true);
    await click(4, 4); // on the scrim
    await sleep(250);
    expect(d.open, 'the scrim press kept it open').to.equal(true);
    await sendKeys({press: 'Escape'});
    expect(await p).to.equal('');
    // typing clean again lets the scrim close it
    dirty = false;
    p = ui.dialog(d, {dirty: () => dirty}).show({presentation: 'dialog'});
    await frames(6);
    d.querySelector('textarea').dispatchEvent(new Event('input', {bubbles: true}));
    expect(await until(() => d.getAttribute('closedby') === 'any')).to.equal(true);
    await click(4, 4);
    expect(await p).to.equal('');
  });

  it('the feedback composer on desktop closes on a press outside and keeps the draft', async function () {
    this.retries(2);
    const fb = installFeedback(ui, {submit: async () => {}, capture: false});
    try {
      await fb.open();
      const d = fb.surface;
      d.querySelector('textarea').value = 'half a thought';
      d.querySelector('textarea').dispatchEvent(new Event('input', {bubbles: true}));
      await click(4, 4);
      expect(await until(() => !d.matches(':popover-open')), 'light dismiss').to.equal(true);
      await fb.open();
      expect(d.querySelector('textarea').value, 'the draft stays').to.equal('half a thought');
    } finally { fb.dispose(); }
  });
});

describe('the removed controls are gone', () => {
  const find = (root, text) => [...root.querySelectorAll('button')].find(b => b.textContent.trim() === text);

  it('feedback: no Cancel, no close button, no "Send another", no field label; the box has a placeholder', async () => {
    const fb = installFeedback(ui, {submit: async () => {}, capture: false});
    try {
      await fb.open();
      const d = fb.surface;
      expect([...d.querySelectorAll('.x3fb-head button')], 'no buttons by the hidden title').to.have.length(0);
      expect([...d.querySelectorAll('.x3fb-top > button')].map(b => b.getAttribute('aria-label')), 'only ⋯, at the end of the chip row').to.deep.equal(['More actions']);
      expect(d.querySelector('label'), 'no field label').to.equal(null);
      expect(d.querySelector('textarea').placeholder).to.equal('Write your feedback…');
      expect(d.textContent).to.not.include('Tell us more');
      expect(find(d, 'Send another')).to.equal(undefined);
      expect(find(d, 'Cancel'), 'no Cancel').to.equal(undefined);
    } finally { fb.dispose(); }
  });

  it('keymap editor: Done (secondary) in the header; the panel has no Done; the filter has the search icon', async () => {
    const km = installKeymap(ui);
    const off = ui.bindings.bind({id: 'less.a', keys: 'Alt+Shift+9', label: 'Less A', group: 'Less', run() {}});
    try {
      const done = km.edit();
      await until(() => document.querySelector('dialog[open] x3-keymap-editor'));
      const d = document.querySelector('dialog[open]'), ed = d.querySelector('x3-keymap-editor');
      await ed.ready; await frames(4);
      const head = find(d, 'Done');
      expect(head, 'the header button').to.be.ok;
      expect(head.className).to.equal('x3-secondary');
      expect(find(d, 'Close'), 'no Close').to.equal(undefined);
      expect(ed.shadowRoot.querySelector('.ff .si[key=search]'), 'search icon in the filter').to.be.ok;
      ed.shadowRoot.querySelector('.k').click();
      await frames(3);
      const pan = ed.shadowRoot.querySelector('.pan');
      expect(pan).to.be.ok;
      expect([...pan.querySelectorAll('button')].map(b => b.textContent.trim()), 'the chip toggles the panel: no Done in it').to.not.include('Done');
      d.close();
      await done;
    } finally { off(); km.dispose(); }
  });

  it('keymap editor on a phone sheet: the grip is visible above the pinned search row', async () => {
    const km = installKeymap(ui);
    const offs = [];
    for (let i = 0; i < 30; i++) offs.push(ui.bindings.bind({id: `grip.${i}`, keys: `Alt+Shift+${i % 10}`, label: `Row ${i}`, group: 'Grip', run() {}}));
    try {
      const done = km.edit();
      await until(() => document.querySelector('dialog[open] x3-keymap-editor'));
      const d = document.querySelector('dialog[open]');
      await d.querySelector('x3-keymap-editor').ready; await frames(4);
      if (d.dataset.presentation === 'sheet') { // the sheet only on a compact screen; the desktop run has no grip to place
        const g = d.querySelector('.x3-grip'), title = d.querySelector('x3-keymap-editor').shadowRoot.querySelector('.ff');
        d.scrollTop = 200; await frames(3);
        expect(g.getBoundingClientRect().bottom, 'the grip stays above the search row').to.be.at.most(title.getBoundingClientRect().top + 1);
        expect(g.getBoundingClientRect().top).to.be.at.least(d.getBoundingClientRect().top - 1);
      } else expect(d.querySelector('.x3-grip')?.offsetHeight ?? 0, 'no grip on a desktop dialog').to.equal(0);
      d.close();
      await done;
    } finally { offs.forEach(o => o()); km.dispose(); }
  });
});

describe('Escape steps back inside a surface before it closes the surface', () => {
  it('keymap: Escape closes an open panel first, then the dialog', async () => {
    const km = installKeymap(ui);
    const off = ui.bindings.bind({id: 'esc.a', keys: 'Alt+Shift+8', label: 'Esc A', group: 'Esc', run() {}});
    try {
      const done = km.edit();
      await until(() => document.querySelector('dialog[open] x3-keymap-editor'));
      const d = document.querySelector('dialog[open]'), ed = d.querySelector('x3-keymap-editor');
      await ed.ready; await frames(4);
      ed.shadowRoot.querySelector('.k').click();
      await until(() => ed.shadowRoot.querySelector('.pan'));
      await until(() => ed.shadowRoot.activeElement?.closest?.('.pan'));
      await sendKeys({press: 'Escape'});
      expect(await until(() => !ed.shadowRoot.querySelector('.pan')), 'the panel closed').to.equal(true);
      expect(d.open, 'the dialog stayed').to.equal(true);
      await sendKeys({press: 'Escape'});
      expect(await until(() => !d.open), 'the second Escape closes it').to.equal(true);
      await done;
    } finally { off(); km.dispose(); }
  });
});

describe('Back (CloseWatcher) steps back inside a surface', function () {
  before(function () { if (!HAS_CLOSE_WATCHER) this.skip(); });

  it('backStep holds one watcher while a level is open; a close request steps once; levels stack', () => {
    const w = watchers();
    try {
      const log = [];
      const a = backStep(window, () => log.push('a')), b = backStep(window, () => log.push('b'));
      a.set(true); b.set(true);
      a.set(true); // already holding one
      expect(w).to.have.length(2);
      b.watcher.requestClose();
      expect(log, 'the newest level steps first').to.deep.equal(['b']);
      expect(b.watcher, 'a closed watcher is let go').to.equal(null);
      a.set(false);
      expect(a.watcher, 'a level that ended by itself lets its watcher go').to.equal(null);
      a.dispose(); b.dispose();
    } finally { w.restore(); }
  });

  it('without CloseWatcher backStep does nothing and never throws', () => {
    const none = backStep({}, () => { throw new Error('never'); });
    none.set(true);
    expect(none.watcher).to.equal(null);
    none.set(false); none.dispose();
  });

  it('keymap: a close request closes the open panel, not the dialog; the next one closes the dialog', async () => {
    const km = installKeymap(ui);
    const off = ui.bindings.bind({id: 'back.a', keys: 'Alt+Shift+7', label: 'Back A', group: 'Back', run() {}});
    const w = watchers();
    try {
      const done = km.edit();
      await until(() => document.querySelector('dialog[open] x3-keymap-editor'));
      const d = document.querySelector('dialog[open]'), ed = d.querySelector('x3-keymap-editor');
      await ed.ready; await frames(4);
      const before = w.length;
      ed.shadowRoot.querySelector('.k').click();
      await until(() => ed.shadowRoot.querySelector('.pan'));
      expect(w.length, 'the panel took a watcher').to.be.above(before);
      w.at(-1).requestClose();
      expect(await until(() => !ed.shadowRoot.querySelector('.pan')), 'Back closed the panel').to.equal(true);
      expect(d.open, 'and left the dialog').to.equal(true);
      d.close();
      await done;
    } finally { off(); km.dispose(); w.restore(); }
  });

  it('preferences: on a narrow screen a close request leaves a pushed group for the list', async () => {
    const offDef = ui.prefs.define([
      {id: 'bk.a', label: 'Alpha', group: 'One', type: 'toggle', default: false},
      {id: 'bk.b', label: 'Beta', group: 'Two', type: 'toggle', default: false},
    ]);
    const host = mk('<div style="inline-size:320px"><x3-preferences></x3-preferences></div>');
    const el = host.firstChild;
    const w = watchers();
    try {
      await el.ready;
      const $ = s => el.shadowRoot.querySelector(s);
      await frames(3);
      expect(await until(() => $('.cols').dataset.view === 'list')).to.equal(true);
      [...el.shadowRoot.querySelectorAll('.grp')].find(b => b.dataset.g === 'Two').click();
      await until(() => $('.cols').dataset.view === 'group');
      expect(w.length, 'the pushed group took a watcher').to.be.at.least(1);
      w.at(-1).requestClose();
      expect(await until(() => $('.cols').dataset.view === 'list'), 'Back returned to the list').to.equal(true);
    } finally { offDef(); w.restore(); }
  });

  it('feedback capture session: Back collapses the previews first, then ends the session (never the page)', async () => {
    const png = () => new Promise(r => { const c = document.createElement('canvas'); c.width = c.height = 8; c.toBlob(b => r(new File([b], 's.png', {type: 'image/png'}))); });
    const session = {async capture() { return png(); }, stop() { session.stopped = (session.stopped ?? 0) + 1; }};
    const fb = installFeedback(ui, {submit: async () => {}, capture: session});
    const w = watchers();
    try {
      await fb.open();
      const d = fb.surface;
      d.querySelector('.x3fb-box > button').click();
      [...d.querySelectorAll('x3-menu > button')].find(b => b.textContent.trim() === 'Capture app view').click();
      const bar = await until(() => document.querySelector('[data-x3-top]:popover-open .x3fb-bar')) && document.querySelector('.x3fb-bar');
      const review = bar.querySelector('[aria-controls]'), shutter = [...bar.querySelectorAll('button')].find(b => b.textContent.trim() === 'Capture');
      shutter.click();
      await until(() => !review.disabled);
      expect([...bar.querySelectorAll('button')].some(b => b.textContent.trim() === 'Hide previews'), 'no Hide previews').to.equal(false);
      review.click();
      expect(bar.querySelector('.x3fb-gal').hidden).to.equal(false);
      w.at(-1).requestClose();
      expect(await until(() => bar.querySelector('.x3fb-gal').hidden), 'the first Back closed the previews').to.equal(true);
      expect(bar.isConnected, 'and the session went on').to.equal(true);
      expect(await until(() => w.length >= 2)).to.equal(true);
      w.at(-1).requestClose();
      expect(await until(() => !bar.isConnected), 'the second Back ended the session').to.equal(true);
      expect(session.stopped).to.be.at.least(1);
    } finally { fb.dispose(); w.restore(); }
  });
});

describe('preferences: less on the screen', () => {
  const real = window.matchMedia;
  afterEach(() => { window.matchMedia = real; });
  const view = async (width, attrs = '') => {
    const host = mk(`<div style="inline-size:${width}px"><x3-preferences ${attrs}></x3-preferences></div>`);
    const el = host.firstChild;
    await el.ready; await frames(3);
    return {el, $: s => el.shadowRoot.querySelector(s), $$: s => [...el.shadowRoot.querySelectorAll(s)]};
  };

  it('no link icon, no "Changed", a store\'s "where" only where it differs, and the filter is an icon with a placeholder and a name', async () => {
    const offDef = ui.prefs.define([
      {id: 'lu.a', label: 'Alpha', group: 'Less', type: 'toggle', default: false, link: '/x'},
      {id: 'lu.b', label: 'Beta', group: 'Less', type: 'toggle', default: false},
    ]);
    try {
      const v = await view(700, 'group="Less"');
      expect(v.$$('.row .go')).to.have.length(0);
      await ui.prefs.set('lu.a', true);
      await until(() => v.$('.row[data-id="lu.a"] .meta.on .reset'));
      expect(v.$('.row[data-id="lu.a"]').textContent).to.not.include('Changed');
      expect(v.$$('.where'), 'no where line: every preference is in the default scope').to.have.length(0);
      const f = v.$('.filter');
      expect(f.getAttribute('placeholder')).to.equal('Filter preferences');
      expect(f.getAttribute('aria-label')).to.equal('Filter preferences');
      expect(v.$('.flab x3-icon.si[key=search]'), 'the select\'s filter style').to.be.ok;
      expect(v.$('.flab > span'), 'no visible label').to.equal(null);
    } finally { offDef(); }
  });

  it('a pushed group\'s back button reads "Preferences" and is named "Back to Preferences"', async () => {
    const offDef = ui.prefs.define({id: 'lu.c', label: 'Gamma', group: 'Less', type: 'toggle', default: false});
    try {
      const v = await view(320);
      const b = v.$('.back');
      expect(b.textContent.trim()).to.equal('Preferences');
      expect(b.getAttribute('aria-label')).to.equal('Back to Preferences');
    } finally { offDef(); }
  });

  it('the Keyboard shortcuts row waits for a keyboard: hidden on a touch-only device until a key is seen', async () => {
    window.matchMedia = q => (/any-pointer/.test(q) ? {matches: false, media: q, addEventListener() {}, removeEventListener() {}} : real.call(window, q));
    const km = installKeymap(ui); // a fresh keymap: no hardware key seen yet
    const offDef = ui.prefs.define({id: 'lu.d', label: 'Delta', group: 'Less', type: 'toggle', default: false});
    try {
      expect(km.keyboard).to.equal(false);
      const v = await view(320);
      const has = () => v.$$('.grp').some(b => b.textContent.includes('Keyboard shortcuts'));
      expect(has(), 'no keyboard seen').to.equal(false);
      document.body.dispatchEvent(new KeyboardEvent('keydown', {key: 'Tab', bubbles: true, composed: true}));
      expect(km.keyboard, 'the keymap saw a hardware key').to.equal(true);
      expect(await until(has), 'a key was used').to.equal(true);
    } finally { offDef(); km.dispose(); }
  });
});

describe('the base sheet', () => {
  it('turns the tap highlight off for ui\'s own elements, even where the norm sheet is not installed', async () => {
    const f = document.createElement('iframe');
    document.body.append(f);
    made.push(f);
    install(f.contentDocument, {sheets: x3css.SHEETS.filter(s => s !== x3css.norm)});
    f.contentDocument.body.innerHTML = '<button class="x3-quiet" id="b">x</button><x3-menu id="m"></x3-menu>';
    await frames(2);
    const css = n => getComputedStyle(f.contentDocument.getElementById(n)).getPropertyValue('-webkit-tap-highlight-color');
    const probe = f.contentDocument.createElement('i');
    probe.style.cssText = '-webkit-tap-highlight-color:transparent';
    f.contentDocument.body.append(probe);
    const transparent = getComputedStyle(probe).getPropertyValue('-webkit-tap-highlight-color');
    if (!transparent) return; // an engine without the property reports nothing: nothing to check
    expect(css('b')).to.equal(transparent);
    expect(css('m')).to.equal(transparent);
  });
});
