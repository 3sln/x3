import {expect} from 'chai';
import {sendKeys, setViewport, executeServerCommand} from '@web/test-runner-commands';
import {install} from '../../src/core/install.js';
import {install as installFeedback} from '../../src/compositions/feedback/index.js';
import {install as installToast} from '../../src/compositions/toast/index.js';
import {handleShare} from '../../src/compositions/feedback/share.js';
import {cell} from '../../src/internal/cells.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 2000) => {
  const start = performance.now();
  do {
    if (await fn()) return true;
    await sleep(15);
  } while (performance.now() - start < ms);
  return false;
};

const ui = install(document);
const drivers = [];
// `at`: the anchor to open at (none: the top-centre fallback)
const make = async (o = {}, at) => {
  const reports = [];
  const fb = installFeedbackOnce(o, reports);
  drivers.push(fb);
  await fb.open({anchor: at});
  return {fb, reports, d: fb.surface};
};
// each test needs its own driver: dispose the previous one (a second install returns the first)
function installFeedbackOnce(o, reports) {
  return installFeedback(ui, {submit: async r => { reports.push(r); }, capture: false, ...o});
}
const DB = `x3:v1:app:${ui.app}:feedback`;
const wipe = () => new Promise(r => { const q = indexedDB.deleteDatabase(DB); q.onsuccess = q.onerror = () => r(); setTimeout(r, 1500); });
const rawDraft = (draft) => new Promise((resolve, reject) => {
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => r.result.createObjectStore('draft');
  r.onsuccess = () => { const t = r.result.transaction('draft', 'readwrite'); draft ? t.objectStore('draft').put(draft, 'draft') : t.objectStore('draft').get('draft').onsuccess = e => resolve(e.target.result); t.oncomplete = () => { r.result.close(); resolve(); }; };
  r.onerror = () => reject(r.error);
});
const stored = () => new Promise((resolve, reject) => {
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => r.result.createObjectStore('draft');
  r.onsuccess = () => { const q = r.result.transaction('draft').objectStore('draft').get('draft'); q.onsuccess = () => { r.result.close(); resolve(q.result ?? null); }; };
  r.onerror = () => reject(r.error);
});
beforeEach(wipe);
afterEach(async () => {
  while (drivers.length) drivers.pop().dispose();
  document.documentElement.removeAttribute('lang');
  await sleep(30);
  await wipe();
});

const file = (name, type = 'text/plain', size = 4) => new File([new Uint8Array(size)], name, {type});
const pickInto = async (input, ...files) => {
  const dt = new DataTransfer();
  files.forEach(f => dt.items.add(f));
  input.files = dt.files;
  input.dispatchEvent(new Event('change', {bubbles: true}));
  await sleep(20);
};
const png = (name = 'a.png') => {
  const c = document.createElement('canvas');
  c.width = c.height = 8;
  return new Promise(r => c.toBlob(b => r(new File([b], name, {type: 'image/png'}))));
};
const $ = (d, s) => d.querySelector(s);
const btn = (d, text) => [...d.querySelectorAll('button')].find(b => b.textContent.trim() === text || b.getAttribute('aria-label') === text);
const inputs = d => d.querySelectorAll('input[type=file]'); // [files, images]
const bar = () => document.querySelector('.x3fb-bar');
const shown = d => d.matches(':popover-open');
const box = d => $(d, 'textarea');
const plus = d => $(d, '.x3fb-box > button:first-child');
const sendBtn = d => $(d, '.x3fb-send');
const more = d => $(d, '.x3fb-top > button');
const menuOf = d => $(d, 'x3-menu');
const attErr = d => $(d, '[id$="-ae"]');
const formErr = d => $(d, '[id$="-fe"]');
const names = d => [...$(d, '.x3fb-files').children].map(li => li.title);
// Success is shown after the draft transaction commits.
const waitForSend = async d => {
  expect(await until(() => !sendBtn(d).hasAttribute('aria-busy')), 'the send finishes').to.equal(
    true,
  );
};
const send = async d => {
  sendBtn(d).click();
  await waitForSend(d);
};
// The real visual viewport can still dispatch resize after setViewport resolves.
function mockKeyboard(surface, {h, vh}) {
  surface.style.setProperty('--x3-keyboard-inset', `${h - vh}px`);
  surface.style.setProperty('--x3-vv-height', `${vh}px`);
}
const type = (d, v) => { box(d).value = v; box(d).dispatchEvent(new Event('input')); };
/** What (+) offers: the menu's items, or null when it runs a lone choice directly (the menu does not open). */
const offered = d => {
  const m = menuOf(d), lone = d.querySelectorAll('input[type=file]');
  const real = [...lone].map(i => i.click);
  lone.forEach(i => { i.click = () => {}; }); // a lone picker would open the browser's file chooser
  try {
    plus(d).click();
    if (!m.open) return null;
    const out = [...m.querySelectorAll(':scope > button, :scope > hr')].map(b => (b.localName === 'hr' ? '-' : b.textContent.trim()));
    m.hide();
    return out;
  } finally { lone.forEach((i, n) => { i.click = real[n]; }); }
};
/** Run the (+) choice named `label` (from its menu, or the lone choice (+) runs itself). */
const choose = (d, label) => {
  plus(d).click();
  const m = menuOf(d);
  if (!m.open) return;
  const item = [...m.querySelectorAll(':scope > button')].find(b => b.textContent.trim() === label);
  expect(item, `the (+) menu offers ${label}`).to.be.ok;
  item.click();
};

// A capture session double: `capture({signal, name})` answers a PNG, or rejects with the given error name.
function session({fail, hold} = {}) {
  const s = {calls: [], stopped: 0, shotAttr: [], async capture(o) {
    s.calls.push(o);
    s.shotAttr.push(document.documentElement.hasAttribute('data-x3fb-shot'));
    if (hold) await hold;
    if (fail) throw new DOMException('x', fail);
    return png(o.name);
  }, stop() { s.stopped++; }};
  return s;
}

describe('@3sln/x3/feedback', () => {
  it('opens a composer named "Feedback": one box with a neutral placeholder, (+) and Send, focus in the box; no Cancel and no title paragraph', async () => {
    const {d} = await make();
    expect(shown(d)).to.equal(true);
    expect(d.localName).to.equal('x3-popover');
    expect(document.getElementById(d.getAttribute('aria-labelledby')).textContent).to.equal('Feedback');
    expect(box(d).placeholder).to.equal('Write your feedback…');
    expect(document.getElementById(box(d).getAttribute('aria-labelledby')).textContent, 'the box is named by the header').to.equal('Feedback');
    expect(plus(d).getAttribute('aria-label')).to.equal('Add attachment');
    expect(sendBtn(d).getAttribute('aria-label')).to.equal('Send feedback');
    expect(await until(() => document.activeElement === box(d))).to.equal(true);
    expect(btn(d, 'Cancel'), 'no Cancel').to.equal(undefined);
    expect([...d.querySelectorAll('p:not(:empty):not([role])')].filter(p => p.checkVisibility()), 'no title paragraph or hint').to.have.length(0);
    expect($(d, '.x3fb-kinds').hidden, 'no kinds unless the app defines them').to.equal(true);
    expect(more(d).hidden, 'no ⋯ without a draft').to.equal(true);
  });

  it('refuses an empty message: the box is invalid, described by an alert, focused, and nothing is submitted', async () => {
    const {d, reports} = await make();
    expect(sendBtn(d).getAttribute('aria-disabled'), 'Send is disabled while the message is empty').to.equal('true');
    await send(d);
    const t = box(d), err = document.getElementById(t.getAttribute('aria-describedby'));
    expect(reports).to.have.length(0);
    expect(t.getAttribute('aria-invalid')).to.equal('true');
    expect(err.getAttribute('role')).to.equal('alert');
    expect(err.textContent).to.equal('Please describe your feedback.');
    expect(document.activeElement).to.equal(t);
    type(d, 'x');
    expect(t.hasAttribute('aria-invalid')).to.equal(false);
    expect(sendBtn(d).getAttribute('aria-disabled'), 'enabled once there is a message').to.equal('false');
  });

  it('submits {type, message, attachments, context}, then shows the thanks state, named by its heading, with focus on it', async () => {
    const {d, reports} = await make({context: {build: '7'}});
    type(d, '  It breaks  ');
    await pickInto(inputs(d)[0], file('log.txt'));
    await send(d);
    expect(reports).to.have.length(1);
    const r = reports[0];
    expect(r.type, 'no kinds: no type').to.equal(null);
    expect(r.message).to.equal('It breaks');
    expect(r.attachments.map(a => [a.kind, a.file.name])).to.deep.equal([['file', 'log.txt']]);
    expect(r.context).to.deep.equal({build: '7'});
    expect($(d, '.x3fb-ok').hidden).to.equal(false);
    expect($(d, 'form').hidden).to.equal(true);
    expect(document.activeElement.tagName).to.equal('H2');
    expect(document.getElementById(d.getAttribute('aria-labelledby'))).to.equal(document.activeElement);
    expect(document.activeElement.textContent).to.equal('Thank you for the feedback.');
    btn(d, 'Done').click();
    expect(await until(() => !shown(d))).to.equal(true);
  });

  describe('a notice', () => {
    const ACK = `x3:v1:app:${ui.app}:preferences:ack.feedback.notice`;
    const ask = () => document.querySelector('dialog[open]');
    beforeEach(() => localStorage.removeItem(ACK));
    afterEach(() => localStorage.removeItem(ACK));

    it('asks on the first send only (not on open), then sends with the acceptance in the context; never asks again', async () => {
      const {fb, d, reports} = await make({notice: {text: 'Reports go to the support team.', version: 3}});
      await sleep(60);
      expect(ask(), 'not on open').to.equal(null);
      type(d, 'It breaks');
      sendBtn(d).click();
      expect(await until(ask)).to.be.ok;
      expect(ask().textContent).to.include('Reports go to the support team.');
      expect(reports, 'nothing sent before the answer').to.have.length(0);
      [...ask().querySelectorAll('button')].find(b => b.textContent === 'Agree').click();
      expect(await until(() => reports.length === 1)).to.equal(true);
      await waitForSend(d);
      const hash = JSON.parse(localStorage.getItem(ACK)).hash;
      expect(hash).to.match(/^[0-9a-f]{64}$/);
      expect(reports[0].context.notice).to.deep.equal({id: 'feedback.notice', version: 3, hash});
      expect(reports[0].context.url, 'the default context stays').to.equal(location.href);
      btn(d, 'Done').click();
      await until(() => !shown(d));
      await fb.open();
      type(d, 'Again');
      await send(d);
      expect(await until(() => reports.length === 2)).to.equal(true);
      expect(ask(), 'never asks again').to.equal(null);
      expect(reports[1].context.notice).to.deep.equal({id: 'feedback.notice', version: 3, hash});
    });

    it('declining sends nothing and keeps the draft; the next send asks again', async () => {
      const {d, reports} = await make({notice: {text: 'Reports go to the support team.'}});
      type(d, 'Keep me');
      sendBtn(d).click();
      expect(await until(ask)).to.be.ok;
      [...ask().querySelectorAll('button')].find(b => b.textContent === 'Cancel').click();
      await until(() => !ask());
      await sleep(60);
      expect(reports).to.have.length(0);
      expect(box(d).value).to.equal('Keep me');
      expect(shown(d), 'the composer stays open').to.equal(true);
      expect(localStorage.getItem(ACK)).to.equal(null);
      sendBtn(d).click();
      expect(await until(ask), 'asks again').to.be.ok;
      [...ask().querySelectorAll('button')].find(b => b.textContent === 'Agree').click();
      expect(await until(() => reports.length === 1)).to.equal(true);
      expect(reports[0].message).to.equal('Keep me');
    });
  });

  it('the default context is the page address, title, language and window size', async () => {
    const {d, reports} = await make();
    type(d, 'hi');
    await send(d);
    const c = reports[0].context;
    expect(c.url).to.equal(location.href);
    expect(c.viewport.width).to.equal(innerWidth);
    expect(c.time).to.be.a('string');
  });

  it('with a toast driver, success closes the composer and toasts instead', async () => {
    const toast = installToast(ui);
    const {d} = await make({toast});
    type(d, 'hi');
    await send(d);
    expect(shown(d)).to.equal(false);
    expect(await until(() => toast.region?.shadowRoot.querySelector('.t'))).to.be.ok;
    expect(toast.region.shadowRoot.querySelector('.msg').textContent).to.equal('Thanks, your feedback was sent.');
    toast.clear();
  });

  it('a failed submit keeps the draft and attachments, says so in an alert above the box, and can be retried', async () => {
    let fail = true;
    const sent = [];
    const {d} = await make({submit: async r => { sent.push(r); if (fail) throw new Error('Server is down'); }});
    type(d, 'keep me');
    await pickInto(inputs(d)[0], file('a.log'));
    await send(d);
    const err = formErr(d);
    expect(err.getAttribute('role')).to.equal('alert');
    expect(err.textContent).to.equal('Could not send feedback: Server is down. Your draft is still here.');
    expect(err.getBoundingClientRect().bottom, 'above the box').to.be.at.most($(d, '.x3fb-box').getBoundingClientRect().top + 1);
    expect(document.activeElement).to.equal(err);
    expect(box(d).value).to.equal('keep me');
    expect(names(d)).to.deep.equal(['a.log']);
    expect(sendBtn(d).getAttribute('aria-disabled')).to.equal('false');
    fail = false;
    await send(d);
    expect(sent).to.have.length(2);
    expect($(d, '.x3fb-ok').hidden).to.equal(false);
  });

  it('never submits twice while sending: Send shows progress and ignores presses', async () => {
    let release, calls = 0;
    const {d} = await make({submit: () => { calls++; return new Promise(r => { release = r; }); }});
    type(d, 'hi');
    sendBtn(d).click();
    const b = sendBtn(d);
    expect(b.getAttribute('aria-disabled')).to.equal('true');
    expect(b.getAttribute('aria-busy'), 'progress').to.equal('true');
    expect(getComputedStyle(b).cursor, 'the busy look').to.equal('progress');
    expect(getComputedStyle(b, '::before').content, 'a spinner').to.not.equal('none');
    expect($(d, 'form').getAttribute('aria-busy')).to.equal('true');
    b.click(); $(d, 'form').requestSubmit(); await sleep(20);
    expect(calls).to.equal(1);
    release();
    await waitForSend(d);
    expect($(d, '.x3fb-ok').hidden).to.equal(false);
  });

  it('Mod+Enter sends; Enter alone adds a line', async () => {
    const {d, reports} = await make();
    box(d).focus();
    await sendKeys({type: 'first'});
    await sendKeys({press: 'Enter'});
    await sendKeys({type: 'second'});
    expect(box(d).value).to.equal('first\nsecond');
    expect(reports).to.have.length(0);
    expect(sendBtn(d).getAttribute('aria-keyshortcuts')).to.equal('Control+Enter Meta+Enter');
    await sendKeys({press: navigator.platform.startsWith('Mac') ? 'Meta+Enter' : 'Control+Enter'});
    expect(await until(() => reports.length === 1)).to.equal(true);
    expect(reports[0].message).to.equal('first\nsecond');
  });

  it('uninstalling aborts an outstanding submit and removes the composer', async () => {
    let signal;
    const {fb, d} = await make({submit: (r, o) => { signal = o.signal; return new Promise(() => {}); }});
    type(d, 'hi');
    sendBtn(d).click();
    expect(signal.aborted).to.equal(false);
    fb.dispose();
    expect(signal.aborted).to.equal(true);
    expect(d.isConnected).to.equal(false);
  });

  it('Escape closes it and keeps the draft for the next opening', async () => {
    const {fb, d} = await make();
    type(d, 'half written');
    await pickInto(inputs(d)[0], file('a.log'));
    box(d).focus();
    await sendKeys({press: 'Escape'});
    expect(await until(() => !shown(d))).to.equal(true);
    await fb.open();
    expect(shown(d)).to.equal(true);
    expect(box(d).value).to.equal('half written');
    expect(names(d)).to.deep.equal(['a.log']);
    expect(await until(() => document.activeElement === box(d))).to.equal(true);
  });

  describe('the box', () => {
    const lines = n => Array.from({length: n}, (_, i) => `line ${i + 1}`).join('\n');
    it('grows with each line, then scrolls at about 40% of the visible height above the keyboard', async () => {
      const root = document.documentElement;
      root.style.setProperty('--x3-vv-height', '500px');
      try {
        const {d} = await make();
        const t = box(d), h1 = t.getBoundingClientRect().height;
        type(d, lines(3));
        await sleep(30);
        const h3 = t.getBoundingClientRect().height;
        expect(h3, 'three lines are taller than one').to.be.greaterThan(h1 + 20);
        expect(t.scrollHeight, 'no scrolling yet').to.be.at.most(t.clientHeight + 1);
        type(d, lines(40));
        await sleep(30);
        const h = t.getBoundingClientRect().height;
        expect(h, 'capped').to.be.at.most(500 * 0.4 + 1);
        expect(h).to.be.at.least(500 * 0.4 - 30);
        expect(t.scrollHeight, 'then it scrolls').to.be.greaterThan(t.clientHeight + 20);
        type(d, 'short');
        await sleep(30);
        expect(t.getBoundingClientRect().height, 'shrinks back').to.be.at.most(h1 + 1);
      } finally { root.style.removeProperty('--x3-vv-height'); }
    });

    it('a keyboard inset caps it to 40% of what is above the keyboard', async () => {
      const root = document.documentElement;
      root.style.setProperty('--x3-keyboard-inset', `${innerHeight - 300}px`);
      try {
        const {d} = await make();
        type(d, lines(40));
        await sleep(30);
        expect(box(d).getBoundingClientRect().height).to.be.at.most(300 * 0.4 + 1);
      } finally { root.style.removeProperty('--x3-keyboard-inset'); }
    });

    it('the rest of the composer does not move while it grows: the header and the chips keep their place', async () => {
      const {d} = await make({types: [{value: 'bug', label: 'Bug'}]});
      await Promise.all(d.getAnimations().map(a => a.finished.catch(() => {})));
      type(d, 'x');
      const before = [more(d), $(d, '.x3fb-kinds')].map(e => e.getBoundingClientRect().top);
      type(d, lines(4));
      await sleep(80);
      const after = [more(d), $(d, '.x3fb-kinds')].map(e => e.getBoundingClientRect().top);
      expect(after).to.deep.equal(before);
    });
  });

  describe('(+)', () => {
    it('offers exactly the supported choices, each with an icon and a label', async () => {
      const {d} = await make({capture: session()});
      expect(offered(d)).to.deep.equal(['Capture app view', 'File']);
      plus(d).click();
      const items = [...menuOf(d).querySelectorAll(':scope > button')];
      expect(items.map(b => b.querySelector('x3-icon')?.getAttribute('key'))).to.deep.equal(['cast', 'file']);
      expect(plus(d).getAttribute('aria-expanded')).to.equal('true');
      menuOf(d).hide();
      expect(await until(() => plus(d).getAttribute('aria-expanded') === 'false')).to.equal(true);
    });

    it('without screen capture the lone File choice runs directly (an image is just a file on a desktop)', async () => {
      const {d} = await make();
      expect(offered(d)).to.equal(null);
      const opened = [];
      inputs(d).forEach((i, n) => { i.click = () => opened.push(n ? 'images' : 'files'); });
      plus(d).click();
      expect(opened).to.deep.equal(['files']);
    });

    it('a lone choice runs directly: with attachments off, (+) starts the capture session', async () => {
      const {d} = await make({capture: session(), attachments: false});
      expect(offered(d)).to.equal(null);
      expect(bar(), 'the session started from the press').to.be.ok;
      btn(bar(), 'Done').click();
    });

    it('with nothing to attach there is no (+)', async () => {
      const {d} = await make({attachments: false});
      expect(plus(d).hidden).to.equal(true);
    });

    it('File opens the file picker; there is no Screenshot choice on a desktop', async () => {
      const {d} = await make({capture: session()});
      const opened = [];
      inputs(d).forEach((i, n) => { i.click = () => opened.push(n ? 'images' : 'files'); });
      choose(d, 'File');
      expect(opened).to.deep.equal(['files']);
      expect(offered(d)).to.not.include('Screenshot');
      expect(inputs(d)[1].accept).to.equal('image/*');
    });

    it('capture is offered by feature detection: no getDisplayMedia, no Capture app view', async () => {
      const had = Object.getOwnPropertyDescriptor(navigator, 'mediaDevices');
      Object.defineProperty(navigator, 'mediaDevices', {configurable: true, value: {}});
      try {
        const {d} = await make({capture: undefined, types: []});
        expect(offered(d), 'only File is left: it runs directly').to.equal(null);
      } finally { had ? Object.defineProperty(navigator, 'mediaDevices', had) : delete navigator.mediaDevices; }
    });
  });

  describe('attachments', () => {
    it('show as a strip above the box: thumbnails for images, an icon and the name for files; removing one moves focus on and revokes its URL', async () => {
      const revoked = [], real = URL.revokeObjectURL;
      URL.revokeObjectURL = u => { revoked.push(u); real.call(URL, u); };
      try {
        const {d, reports} = await make();
        await pickInto(inputs(d)[1], await png('shot.png'));
        await pickInto(inputs(d)[0], file('notes.txt'));
        const strip = $(d, '.x3fb-files'), items = [...strip.children];
        expect(strip.getBoundingClientRect().bottom, 'above the box').to.be.at.most($(d, '.x3fb-box').getBoundingClientRect().top + 1);
        expect(names(d)).to.deep.equal(['shot.png', 'notes.txt']);
        expect(items[0].querySelector('img').src).to.match(/^blob:/);
        expect(items[0].querySelector('img').alt).to.equal('shot.png');
        expect(items[1].querySelector('img')).to.equal(null);
        expect(items[1].querySelector('x3-icon').getAttribute('key')).to.equal('file');
        expect(items[1].textContent).to.equal('notes.txt');
        const rm = items[0].querySelector('button');
        expect(rm.getAttribute('aria-label')).to.equal('Remove shot.png');
        rm.click();
        expect(revoked).to.have.length(1);
        expect(document.activeElement).to.equal(items[1].querySelector('button'));
        items[1].querySelector('button').click();
        expect(document.activeElement, 'the last one: back to the box').to.equal(box(d));
        await pickInto(inputs(d)[0], file('notes.txt'));
        type(d, 'x');
        await send(d);
        expect(reports[0].attachments.map(a => [a.kind, a.file.name])).to.deep.equal([['file', 'notes.txt']]);
      } finally { URL.revokeObjectURL = real; }
    });

    it('the strip scrolls sideways when full, and keeps its own horizontal scroll', async () => {
      const {d} = await make({maxFiles: 9});
      await pickInto(inputs(d)[0], ...Array.from({length: 8}, (_, i) => file(`a-long-file-name-${i}.log`)));
      const strip = $(d, '.x3fb-files'), cs = getComputedStyle(strip);
      expect(strip.scrollWidth, 'more than fits').to.be.greaterThan(strip.clientWidth);
      expect(cs.overflowX).to.equal('auto');
      expect(cs.touchAction).to.equal('pan-x');
      expect(cs.overscrollBehaviorInline ?? cs.overscrollBehaviorX).to.equal('contain');
      expect(d.getBoundingClientRect().width, 'the composer keeps its width').to.be.at.most(24 * 16 + 1);
      expect(strip.lastElementChild.getBoundingClientRect().right, 'the newest is scrolled into view').to.be.at.most(strip.getBoundingClientRect().right + 1);
    });

    it('each × is a 24px circle with a hit area of at least 44px', async () => {
      const {d} = await make();
      await pickInto(inputs(d)[1], await png('shot.png'));
      const rm = $(d, '.x3fb-x'), r = rm.getBoundingClientRect(), hit = getComputedStyle(rm, '::after');
      expect(r.width).to.be.at.least(23.5);
      expect(r.width - 2 * parseFloat(hit.left)).to.be.at.least(44);
    });

    it('an image from the image picker is a screenshot', async () => {
      const {d, reports} = await make();
      await pickInto(inputs(d)[1], await png());
      type(d, 'x');
      await send(d);
      expect(reports[0].attachments[0].kind).to.equal('screenshot');
    });

    it('stops at the limit and says why in the strip, and refuses a file over the size limit but keeps the rest', async () => {
      const {d} = await make({maxFiles: 2, maxFileBytes: 1024});
      await pickInto(inputs(d)[0], file('a'), file('big', 'text/plain', 4096), file('b'), file('c'));
      expect(names(d)).to.deep.equal(['a', 'b']);
      const err = attErr(d);
      expect(err.previousElementSibling, 'the message sits with the strip').to.equal($(d, '.x3fb-files'));
      expect(err.getAttribute('role')).to.equal('alert');
      expect(err.textContent).to.equal('Too large: big. Over the 2-file limit: c.');
      await pickInto(inputs(d)[0], file('d'));
      expect(err.textContent).to.equal('Not added: d, over the limit of 2 files.');
      for (const e of [...$(d, '.x3fb-files').querySelectorAll('button')]) e.click();
      await pickInto(inputs(d)[0], file('big2', 'text/plain', 4096));
      expect(err.textContent).to.match(/big2 is too large/);
    });

    it('passes the picked files through attach() and stages what it returns; a failure is shown', async () => {
      const seen = [];
      let fail = false;
      const {d} = await make({attach: async (files, {signal}) => { seen.push([files.length, signal instanceof AbortSignal]); if (fail) throw new Error('Upload failed'); return [file('uploaded.txt')]; }});
      await pickInto(inputs(d)[0], file('a'), file('b'));
      expect(seen).to.deep.equal([[2, true]]);
      expect(names(d)).to.deep.equal(['uploaded.txt']);
      fail = true;
      await pickInto(inputs(d)[0], file('c'));
      expect(attErr(d).textContent).to.equal('Upload failed');
    });

    it('Screenshot takes images only: a file of another kind is refused with the reason and nothing is added', async () => {
      const {d} = await make();
      await pickInto(inputs(d)[1], file('notes.txt'), await png('ok.png'));
      expect(names(d)).to.deep.equal(['ok.png']);
      expect(attErr(d).textContent).to.equal('notes.txt is not an image. Add it as a file instead.');
      await pickInto(inputs(d)[0], file('notes.txt'));
      expect(names(d)).to.have.length(2);
    });

    it('uninstalling revokes the preview URLs', async () => {
      const revoked = [], real = URL.revokeObjectURL;
      URL.revokeObjectURL = u => { revoked.push(u); real.call(URL, u); };
      try {
        const {fb, d} = await make();
        await pickInto(inputs(d)[1], await png('a.png'), await png('b.png'));
        fb.dispose();
        expect(revoked).to.have.length(2);
      } finally { URL.revokeObjectURL = real; }
    });

    it('while files are prepared (+) is busy but keeps focus, and focus lost meanwhile returns to it', async () => {
      let release;
      const {d} = await make({attach: files => new Promise(r => { release = () => r(files); })});
      plus(d).focus();
      await pickInto(inputs(d)[1], await png('one.png'));
      expect(plus(d).getAttribute('aria-disabled')).to.equal('true');
      expect(document.activeElement).to.equal(plus(d));
      plus(d).blur();
      release(); await sleep(30);
      expect(plus(d).getAttribute('aria-disabled')).to.equal('false');
      expect(document.activeElement).to.equal(plus(d));
      expect($(d, '[role=status]').textContent).to.equal('Added: one.png.');
    });

    it('removing an attachment is announced by name', async () => {
      const {d} = await make();
      await pickInto(inputs(d)[0], file('a.log'), file('b.log'));
      d.querySelector('button[aria-label="Remove a.log"]').click();
      expect($(d, '[role=status]').textContent).to.equal('a.log removed.');
      expect(names(d)).to.deep.equal(['b.log']);
    });

    it('the grouped limit message names every reason for one pick, once; several oversize files are listed together', async () => {
      const {d} = await make({maxFiles: 3, maxFileBytes: 1024});
      await pickInto(inputs(d)[0], file('a'), file('b'));
      await pickInto(inputs(d)[0], file('c'), file('big.mov', 'text/plain', 4096), file('d.png'), file('e.png'));
      expect(attErr(d).textContent).to.equal('Too large: big.mov. Over the 3-file limit: d.png, e.png.');
      for (const e of [...$(d, '.x3fb-files').querySelectorAll('button')]) e.click();
      await pickInto(inputs(d)[0], file('x', 'text/plain', 4096), file('y', 'text/plain', 4096));
      expect(attErr(d).textContent).to.equal('Too large: x, y.');
    });
  });

  describe('kinds', () => {
    const KINDS = [{value: 'bug', label: 'Bug', placeholder: 'What happened?'}, {value: 'idea', label: tr => tr('Idea'), placeholder: 'What would make this better?'}, {value: 'other', label: 'Other'}];

    it('are a single-select chip row above the strip and the box; none is chosen unless the app sets a default', async () => {
      const {d, reports} = await make({types: KINDS});
      const row = $(d, '.x3fb-kinds'), chips = [...row.querySelectorAll('button')];
      expect(row.hidden).to.equal(false);
      expect(row.getAttribute('role')).to.equal('group');
      expect(row.getAttribute('aria-label')).to.equal('What kind of feedback?');
      expect(d.querySelector('input[type=radio], fieldset'), 'not radio buttons in a fieldset').to.equal(null);
      expect(chips.map(c => c.textContent)).to.deep.equal(['Bug', 'Idea', 'Other']);
      expect(chips.map(c => c.getAttribute('aria-pressed'))).to.deep.equal(['false', 'false', 'false']);
      expect(row.getBoundingClientRect().bottom).to.be.at.most($(d, '.x3fb-box').getBoundingClientRect().top);
      expect(box(d).placeholder, 'the neutral placeholder').to.equal('Write your feedback…');
      chips[0].click();
      expect(chips.map(c => c.getAttribute('aria-pressed'))).to.deep.equal(['true', 'false', 'false']);
      expect(box(d).placeholder).to.equal('What happened?');
      chips[1].click();
      expect(chips.map(c => c.getAttribute('aria-pressed'))).to.deep.equal(['false', 'true', 'false']);
      expect(box(d).placeholder).to.equal('What would make this better?');
      chips[2].click();
      expect(box(d).placeholder, 'a kind without its own placeholder').to.equal('Write your feedback…');
      chips[2].click();
      expect(chips.map(c => c.getAttribute('aria-pressed')), 'pressing the chosen chip again clears the kind').to.deep.equal(['false', 'false', 'false']);
      type(d, 'no kind');
      await send(d);
      expect(reports[0].type, 'a kind is not required').to.equal(null);
    });

    it('the app default is chosen at first and after a send; the chosen kind is in the report', async () => {
      const {d, reports} = await make({types: [KINDS[0], {...KINDS[1], default: true}]});
      const chips = [...$(d, '.x3fb-kinds').querySelectorAll('button')];
      expect(chips.map(c => c.getAttribute('aria-pressed'))).to.deep.equal(['false', 'true']);
      expect(box(d).placeholder).to.equal('What would make this better?');
      chips[0].click();
      type(d, 'broken');
      await send(d);
      expect(reports[0].type).to.equal('bug');
      btn(d, 'Done').click();
      await until(() => !shown(d));
      await drivers.at(-1).open();
      expect(chips.map(c => c.getAttribute('aria-pressed'))).to.deep.equal(['false', 'true']);
    });

    it('the kind is part of the draft', async () => {
      const a = await make({types: KINDS});
      a.d.querySelectorAll('.x3fb-kinds button')[1].click();
      type(a.d, 'half');
      a.fb.dispose(); drivers.pop();
      await sleep(100);
      expect((await stored()).type).to.equal('idea');
      const {d} = await make({types: KINDS});
      expect(await until(() => d.querySelectorAll('.x3fb-kinds button')[1].getAttribute('aria-pressed') === 'true')).to.equal(true);
      expect(box(d).placeholder).to.equal('What would make this better?');
    });
  });

  describe('capture session', () => {
    it('the composer gets out of the way: a labelled toolbar floats, snapshots count, previews open on the count, Done returns', async () => {
      const s = session();
      const {d, reports} = await make({capture: s});
      type(d, 'look');
      choose(d, 'Capture app view');
      expect(shown(d)).to.equal(false);
      const b = bar(), tb = b.querySelector('[role=toolbar]');
      expect(b.isConnected).to.equal(true);
      expect(tb.getAttribute('aria-label')).to.equal('Screenshot session');
      const shutter = btn(b, 'Capture'), review = b.querySelector('[aria-controls]');
      expect(document.activeElement).to.equal(shutter);
      expect(review.disabled).to.equal(true);
      shutter.click();
      expect(await until(() => !review.disabled)).to.equal(true);
      expect(s.shotAttr).to.deep.equal([true]); // ui surfaces were hidden during the shot
      expect(document.documentElement.hasAttribute('data-x3fb-shot')).to.equal(false);
      expect(b.querySelector('[role=status]').textContent).to.equal('Screenshot 1 added.');
      expect(review.textContent.trim()).to.equal('1');
      expect(review.getAttribute('aria-label')).to.equal('1 snapshot');
      shutter.click();
      expect(await until(() => review.textContent.trim() === '2')).to.equal(true);
      expect(review.getAttribute('aria-label')).to.equal('2 snapshots');
      expect(s.calls[0].signal).to.be.instanceOf(AbortSignal);
      const gal = b.querySelector('.x3fb-gal');
      expect(gal.hidden).to.equal(true);
      review.click();
      expect(gal.hidden).to.equal(false);
      expect(review.getAttribute('aria-expanded')).to.equal('true');
      expect(gal.querySelectorAll('.x3fb-tile')).to.have.length(2);
      gal.querySelector('.x3fb-tile button[aria-label="Remove Screenshot 1"]').click();
      expect(gal.querySelectorAll('.x3fb-tile')).to.have.length(1);
      expect(review.textContent.trim()).to.equal('1');
      b.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true, cancelable: true}));
      expect(gal.hidden).to.equal(true);
      expect(document.activeElement).to.equal(review);
      expect(b.isConnected).to.equal(true);
      btn(b, 'Done').click();
      expect(b.isConnected).to.equal(false);
      expect(s.stopped).to.be.at.least(1);
      expect(s.calls[0].signal.aborted).to.equal(true);
      expect(shown(d), 'the composer comes back').to.equal(true);
      expect(box(d).value).to.equal('look');
      expect(document.activeElement, 'focus is back in the box').to.equal(box(d));
      expect(names(d)).to.deep.equal(['Screenshot 2']);
      await send(d);
      expect(reports[0].attachments.map(a => a.kind)).to.deep.equal(['screenshot']);
    });

    it('a round trip from an anchored composer comes back at its anchor', async () => {
      const a = document.body.appendChild(Object.assign(document.createElement('button'), {textContent: 'Report'}));
      a.style.cssText = 'position:fixed;left:40px;top:40px';
      try {
        const {d} = await make({capture: session()}, a);
        const positioned = async () => {
          const placed = await until(
            () => Math.abs(d.getBoundingClientRect().top - parseFloat(d.style.top)) < 0.5,
          );
          expect(placed, 'the composer has reached its anchored position').to.equal(true);
          return d.getBoundingClientRect();
        };
        const before = await positioned();
        choose(d, 'Capture app view');
        btn(bar(), 'Done').click();
        expect(shown(d)).to.equal(true);
        const after = await positioned();
        expect(Math.abs(after.left - before.left)).to.be.below(1);
        expect(Math.abs(after.top - before.top)).to.be.below(1);
      } finally { a.remove(); }
    });

    it('Escape on the toolbar with no previews ends the session; the arrow keys move along the toolbar', async () => {
      const {d} = await make({capture: session()});
      choose(d, 'Capture app view');
      const b = bar(), shutter = btn(b, 'Capture');
      shutter.focus();
      shutter.dispatchEvent(new KeyboardEvent('keydown', {key: 'End', bubbles: true, cancelable: true}));
      expect(document.activeElement).to.equal(btn(b, 'Done'));
      b.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true, cancelable: true}));
      expect(b.isConnected).to.equal(false);
      expect(shown(d)).to.equal(true);
    });

    it('stops at the attachment limit: Capture is disabled', async () => {
      const {d} = await make({capture: session(), maxFiles: 1});
      choose(d, 'Capture app view');
      const b = bar(), shutter = btn(b, 'Capture');
      shutter.focus();
      shutter.click();
      expect(await until(() => shutter.getAttribute('aria-disabled') === 'true')).to.equal(true);
      expect(shutter.disabled).to.equal(false);
      btn(b, 'Done').click();
    });

    it('a refusal keeps the draft, says so in the strip and keeps the choice', async () => {
      const s = session({fail: 'NotAllowedError'});
      const {d} = await make({capture: s});
      type(d, 'draft');
      choose(d, 'Capture app view');
      btn(bar(), 'Capture').click();
      expect(await until(() => shown(d))).to.equal(true);
      const err = attErr(d);
      expect(err.getAttribute('role')).to.equal('alert');
      expect(err.textContent).to.equal('Screen capture did not start. Try again, or add a screenshot you took.');
      expect(offered(d)).to.include('Capture app view');
      expect(box(d).value).to.equal('draft');
      expect(bar()).to.equal(null);
      choose(d, 'Capture app view');
      expect(err.textContent, 'trying again clears the message').to.equal('');
      btn(bar(), 'Done').click();
    });

    it('NotSupportedError takes Capture app view away for good and points at the screenshot picker; TypeError too', async () => {
      for (const name of ['NotSupportedError', 'TypeError']) {
        const {fb, d} = await make({capture: session({fail: name})});
        choose(d, 'Capture app view');
        btn(bar(), 'Capture').click();
        expect(await until(() => shown(d))).to.equal(true);
        expect(offered(d), 'only File is left: it runs directly').to.equal(null);
        expect(attErr(d).textContent).to.match(/not available in this browser/);
        fb.dispose(); drivers.pop();
      }
    });

    it('with the real tab session over a stubbed getDisplayMedia, a snapshot is a PNG File', async () => {
      const canvas = document.createElement('canvas');
      canvas.width = 64; canvas.height = 48;
      const g = canvas.getContext('2d');
      let n = 0;
      const timer = setInterval(() => { g.fillStyle = `hsl(${n++ * 20} 80% 50%)`; g.fillRect(0, 0, 64, 48); }, 30);
      let calls = 0, asked;
      const had = Object.getOwnPropertyDescriptor(navigator, 'mediaDevices');
      Object.defineProperty(navigator, 'mediaDevices', {configurable: true, value: {getDisplayMedia: async o => { calls++; asked = o; return canvas.captureStream(30); }}});
      try {
        const {d, reports} = await make({capture: undefined});
        expect(offered(d)).to.deep.equal(['Capture app view', 'File']);
        choose(d, 'Capture app view');
        expect(await until(() => bar()?.isConnected)).to.equal(true);
        expect(calls).to.equal(1); // the chooser opened from the press itself
        expect(shown(d)).to.equal(false);
        const b = bar();
        btn(b, 'Capture').click();
        expect(await until(() => b.querySelector('.x3fb-count').textContent === '1', 4000)).to.equal(true);
        btn(b, 'Capture').click();
        expect(await until(() => b.querySelector('.x3fb-count').textContent === '2', 4000)).to.equal(true);
        expect(calls).to.equal(1);
        expect(asked.preferCurrentTab).to.equal(true);
        btn(b, 'Done').click();
        type(d, 'x');
        await send(d);
        const files = reports[0].attachments.map(a => a.file);
        expect(files.map(f => f.type)).to.deep.equal(['image/png', 'image/png']);
        expect(files[0].size).to.be.greaterThan(0);
        expect(files[1].name).to.equal('app-screenshot-2.png');
      } finally {
        clearInterval(timer);
        if (had) Object.defineProperty(navigator, 'mediaDevices', had); else delete navigator.mediaDevices;
      }
    });

    it('uninstalling during a session aborts it, removes the toolbar and does not reopen the composer', async () => {
      const s = session({hold: new Promise(() => {})});
      const {fb, d} = await make({capture: s});
      choose(d, 'Capture app view');
      btn(bar(), 'Capture').click();
      expect(await until(() => s.calls.length === 1), 'capture has started').to.equal(true);
      const signal = s.calls[0].signal;
      fb.dispose();
      expect(signal.aborted).to.equal(true);
      expect(bar()).to.equal(null);
      expect(s.stopped).to.be.at.least(1);
      expect(document.documentElement.hasAttribute('data-x3fb-shot')).to.equal(false);
    });

    it('a full draft says why Capture app view will not start, and the browser is not asked', async () => {
      const {d} = await make({capture: session(), maxFiles: 1});
      await pickInto(inputs(d)[0], file('log.txt'));
      choose(d, 'Capture app view');
      expect(shown(d)).to.equal(true);
      expect(attErr(d).textContent).to.equal('Attachment limit reached (1). Remove one to capture more.');
      expect(bar()).to.equal(null);
    });

    it('the shortcut during a session moves focus to the toolbar', async () => {
      const {fb, d} = await make({capture: session()});
      choose(d, 'Capture app view');
      const b = bar();
      btn(b, 'Done').focus();
      await fb.open();
      expect(document.activeElement).to.equal(btn(b, 'Capture'));
      expect(bar()).to.equal(b);
      btn(b, 'Done').click();
    });

    it('captures get distinct names that are never reused within a draft', async () => {
      const {d, reports} = await make({capture: session()});
      choose(d, 'Capture app view');
      const b = bar(), shutter = btn(b, 'Capture'), review = b.querySelector('[aria-controls]');
      for (const n of ['1', '2', '3']) { shutter.click(); expect(await until(() => review.textContent.trim() === n)).to.equal(true); }
      review.click();
      b.querySelector('button[aria-label="Remove Screenshot 3"]').click();
      shutter.click();
      expect(await until(() => review.textContent.trim() === '3')).to.equal(true);
      expect([...b.querySelectorAll('.x3fb-tile > button:last-child')].map(x => x.getAttribute('aria-label'))).to.deep.equal(['Remove Screenshot 1', 'Remove Screenshot 2', 'Remove Screenshot 4']);
      btn(b, 'Done').click();
      type(d, 'x');
      await send(d);
      expect(reports[0].attachments.map(a => a.file.name)).to.deep.equal(['app-screenshot-1.png', 'app-screenshot-2.png', 'app-screenshot-4.png']);
    });

    describe('starts from the press', () => {
      const startable = o => { const s = session(o); s.calls0 = []; s.start = arg => { s.calls0.push(arg); return o?.startFail ? Promise.reject(new DOMException('x', o.startFail)) : Promise.resolve(); }; return s; };
      it('asks the browser inside the click; once it agrees the composer steps aside and the toolbar says what to do', async () => {
        const s = startable();
        const {d} = await make({capture: s});
        choose(d, 'Capture app view');
        expect(s.calls0).to.have.length(1); // synchronously, inside the press
        expect(await until(() => bar()?.isConnected)).to.equal(true);
        expect(shown(d)).to.equal(false);
        expect([...bar().querySelectorAll('.x3fb-note')].map(n => n.textContent)).to.include('Use the app, then press Capture. Done returns to your report.');
        expect(document.activeElement).to.equal(btn(bar(), 'Capture'));
        btn(bar(), 'Done').click();
      });

      it('a refusal keeps the composer open, with the message in the strip and focus on (+)', async () => {
        const {d} = await make({capture: startable({startFail: 'NotAllowedError'})});
        type(d, 'draft');
        choose(d, 'Capture app view');
        expect(await until(() => attErr(d).textContent !== '')).to.equal(true);
        expect(shown(d)).to.equal(true);
        expect(bar()).to.equal(null);
        expect(attErr(d).textContent).to.match(/did not start/);
        expect(await until(() => document.activeElement === plus(d))).to.equal(true);
        expect(box(d).value).to.equal('draft');
      });
    });
  });

  describe('the draft', () => {
    it('is kept in IndexedDB: text after a pause, attachments at once', async () => {
      const {fb, d} = await make({types: [{value: 'bug', label: 'Bug'}, {value: 'ui', label: 'UI'}]});
      expect(fb.persistent).to.equal(true);
      await pickInto(inputs(d)[0], file('a.log'));
      let draft;
      expect(await until(async () => (draft = await stored()) !== null, 1500)).to.equal(true);
      expect(draft.attachments.map(a => a.name)).to.deep.equal(['a.log']);
      type(d, 'typing');
      expect((await stored()).message).to.equal('');
      expect(await until(async () => (await stored()).message === 'typing')).to.equal(true);
      d.querySelectorAll('.x3fb-kinds button')[1].click();
      expect(await until(async () => (await stored()).type === 'ui')).to.equal(true);
    });

    it('is restored when the composer opens again, attachments and previews included, in a new page session', async () => {
      const a = await make();
      type(a.d, 'half done');
      const screenshot = await png('shot.png');
      await pickInto(inputs(a.d)[1], screenshot);
      a.fb.dispose(); drivers.pop(); // the page closes: pending writes finish
      await sleep(100);
      const {d, reports} = await make();
      expect(box(d).value).to.equal('half done');
      expect(names(d)).to.deep.equal(['shot.png']);
      expect($(d, '.x3fb-files img').src).to.match(/^blob:/);
      expect(more(d).hidden).to.equal(false);
      await send(d);
      expect(reports[0].attachments[0].file).to.be.instanceOf(File);
      expect(reports[0].attachments[0].kind).to.equal('screenshot');
      expect(new Uint8Array(await reports[0].attachments[0].file.arrayBuffer())).to.deep.equal(
        new Uint8Array(await screenshot.arrayBuffer()));
    });

    it('a successful submit clears it', async () => {
      const a = await make();
      type(a.d, 'sent');
      await pickInto(inputs(a.d)[0], file('a.log'));
      await send(a.d);
      expect(await stored()).to.equal(null);
      a.fb.dispose(); drivers.pop();
      const {d} = await make();
      expect(box(d).value).to.equal('');
      expect(more(d).hidden).to.equal(true);
    });

    it('a failed submit keeps it', async () => {
      const a = await make({submit: async () => { throw new Error('no'); }});
      type(a.d, 'keep');
      await send(a.d);
      await sleep(500);
      expect((await stored()).message).to.equal('keep');
    });

    it('Discard draft is in the ⋯ menu while there is a draft: it asks first, then clears the composer and the store and focuses the box', async () => {
      const {d} = await make();
      expect(more(d).hidden).to.equal(true);
      type(d, 'throw away');
      await pickInto(inputs(d)[0], file('a.log'));
      expect(more(d).hidden).to.equal(false);
      expect(more(d).getAttribute('aria-label')).to.equal('More actions');
      const confirmOpen = () => [...document.querySelectorAll('dialog[open]')][0];
      const discard = () => {
        more(d).click();
        expect(menuOf(d).open).to.equal(true);
        expect([...menuOf(d).querySelectorAll('button')].map(b => b.textContent.trim())).to.deep.equal(['Discard draft']);
        btn(menuOf(d), 'Discard draft').click();
      };
      discard();
      expect(await until(() => confirmOpen())).to.equal(true);
      expect(confirmOpen().textContent).to.match(/Discard this draft/);
      confirmOpen().querySelector('button[value=cancel]').click(); // cancelling keeps everything
      await sleep(250);
      expect(box(d).value).to.equal('throw away');
      expect(shown(d), 'a press in the confirm is not a press outside').to.equal(true);
      discard();
      await until(() => confirmOpen());
      confirmOpen().querySelector('button[value=ok]').click();
      expect(await until(() => box(d).value === '')).to.equal(true);
      expect(names(d)).to.have.length(0);
      expect(more(d).hidden).to.equal(true);
      expect(await stored()).to.equal(null);
      expect(await until(() => document.activeElement === box(d))).to.equal(true);
      expect(shown(d)).to.equal(true);
    });

    it('a real press in the confirm keeps the composer open', async () => {
      const {d} = await make();
      type(d, 'throw away');
      more(d).click();
      btn(menuOf(d), 'Discard draft').click();
      expect(await until(() => document.querySelector('dialog[open]'))).to.equal(true);
      const no = document.querySelector('dialog[open] button[value=cancel]').getBoundingClientRect();
      await executeServerCommand('mouse', {type: 'click', x: no.left + no.width / 2, y: no.top + no.height / 2});
      expect(await until(() => !document.querySelector('dialog[open]'))).to.equal(true);
      await sleep(100);
      expect(shown(d)).to.equal(true);
      expect(box(d).value).to.equal('throw away');
    });

    it('works without IndexedDB: the draft stays in memory', async () => {
      const had = Object.getOwnPropertyDescriptor(window, 'indexedDB');
      Object.defineProperty(window, 'indexedDB', {configurable: true, value: undefined});
      try {
        const {fb, d, reports} = await make();
        expect(fb.persistent).to.equal(false);
        type(d, 'memory');
        await pickInto(inputs(d)[0], file('a.log'));
        fb.close();
        await sleep(30);
        await fb.open();
        expect(box(d).value).to.equal('memory');
        expect(names(d)).to.have.length(1);
        await send(d);
        expect(reports[0].message).to.equal('memory');
        expect(reports[0].attachments).to.have.length(1);
      } finally { Object.defineProperty(window, 'indexedDB', had); }
    });

    it('works when opening IndexedDB throws', async () => {
      const real = indexedDB.open;
      indexedDB.open = () => { throw new DOMException('blocked', 'SecurityError'); };
      try {
        const {fb, d, reports} = await make();
        type(d, 'still works');
        await pickInto(inputs(d)[0], file('a.log'));
        await send(d);
        expect(reports[0].message).to.equal('still works');
        expect(fb.persistent).to.equal(false);
      } finally { indexedDB.open = real; }
    });

    it('addToDraft appends, keeps the first files that fit, says how many were left out and opens with focus in the box and the new attachment in the strip', async () => {
      const {fb, d} = await make({maxFiles: 3});
      fb.close();
      await pickInto(inputs(d)[0], file('first.log'));
      const r = await fb.addToDraft([await png('1.png'), await png('2.png'), await png('3.png'), await png('4.png')]);
      expect(r).to.deep.equal({added: 2, rejected: 2});
      expect(shown(d)).to.equal(true);
      expect(names(d)).to.deep.equal(['first.log', '1.png', '2.png']);
      expect(attErr(d).getAttribute('role')).to.equal('alert');
      expect(attErr(d).textContent).to.equal('Not added: 3.png, 4.png, over the limit of 3 files.');
      expect(await until(() => document.activeElement === box(d))).to.equal(true);
      const strip = $(d, '.x3fb-files').getBoundingClientRect(), last = $(d, '.x3fb-files li:last-child').getBoundingClientRect();
      expect(last.right).to.be.at.most(strip.right + 1);
      expect((await stored()).attachments.map(a => [a.name, a.kind])).to.deep.equal([['first.log', 'file'], ['1.png', 'screenshot'], ['2.png', 'screenshot']]);
    });

    it('addToDraft works before the composer has ever opened, and its screenshots are in the report', async () => {
      const reports = [];
      const fb = installFeedback(ui, {submit: async r => { reports.push(r); }, capture: false});
      drivers.push(fb);
      const r = await fb.addToDraft([await png('shared.png')], {kind: 'screenshot'});
      expect(r.added).to.equal(1);
      const d = fb.surface;
      expect(shown(d)).to.equal(true);
      type(d, 'from a share');
      await send(d);
      expect(reports[0].attachments.map(a => [a.kind, a.file.name])).to.deep.equal([['screenshot', 'shared.png']]);
    });

    it('another tab\'s change shows when the composer opens and when the window regains focus', async () => {
      const {fb, d} = await make({types: [{value: 'bug', label: 'Bug'}, {value: 'ui', label: 'UI'}]});
      fb.close();
      await sleep(30);
      await rawDraft({type: 'ui', message: 'from tab B', attachments: [], updated: Date.now() + 5});
      await fb.open();
      expect(box(d).value).to.equal('from tab B');
      expect(d.querySelectorAll('.x3fb-kinds button')[1].getAttribute('aria-pressed')).to.equal('true');
      await rawDraft({type: 'bug', message: 'tab B again', attachments: [], updated: Date.now() + 9000});
      window.dispatchEvent(new Event('focus'));
      expect(await until(() => box(d).value === 'tab B again')).to.equal(true);
    });

    it('is kept per account: A\'s draft never shows for B, switching back restores A\'s with its attachments, and a new page session shows the account\'s own', async () => {
      const account = cell('a');
      const a = await make({account});
      type(a.d, 'for A');
      const screenshot = await png('a.png');
      await pickInto(inputs(a.d)[1], screenshot);
      expect(names(a.d)).to.deep.equal(['a.png']);
      account.setValue('b');
      expect(await until(() => box(a.d).value === '' && names(a.d).length === 0), 'B sees an empty form').to.equal(true);
      type(a.d, 'for B');
      await sleep(500);
      account.setValue('a');
      expect(await until(() => box(a.d).value === 'for A'), 'back on A: its text').to.equal(true);
      expect(names(a.d), 'and its attachment').to.deep.equal(['a.png']);
      account.setValue('b');
      expect(await until(() => box(a.d).value === 'for B'), 'B: its own').to.equal(true);
      expect(names(a.d)).to.deep.equal([]);
      a.fb.dispose(); drivers.pop();
      await sleep(100);
      const again = await make({account: cell('a')});
      expect(box(again.d).value, 'a new page session on A').to.equal('for A');
      expect(names(again.d)).to.deep.equal(['a.png']);
      await send(again.d);
      expect(new Uint8Array(await again.reports[0].attachments[0].file.arrayBuffer()), 'the bytes survived').to.deep.equal(new Uint8Array(await screenshot.arrayBuffer()));
      expect(await stored(), 'nothing under the app\'s own name').to.equal(null);
      again.fb.dispose(); drivers.pop();
      await sleep(50);
      await Promise.all(['a', 'b'].map(n => new Promise(r => { const q = indexedDB.deleteDatabase(`${DB}:account:${n}`); q.onsuccess = q.onerror = () => r(); setTimeout(r, 1500); })));
    });

    it('what is typed while the new account\'s draft is still loading is kept, and merged with that draft when it has one', async () => {
      // the new account's database answers late (a loaded machine): the form is empty and editable meanwhile
      const real = indexedDB.open, late = new Set(['b', 'c']);
      indexedDB.open = function (n, v) {
        const r = real.call(this, n, v), who = /:account:(\w+)$/.exec(n)?.[1];
        if (!late.has(who)) return r;
        const slow = {get result() { return r.result; }, get error() { return r.error; }};
        r.onupgradeneeded = e => slow.onupgradeneeded?.(e);
        r.onsuccess = e => setTimeout(() => slow.onsuccess?.(e), 300);
        r.onerror = e => slow.onerror?.(e);
        return slow;
      };
      const account = cell('a');
      try {
        const a = await make({account});
        // c already has a draft on this device
        await new Promise((resolve, reject) => {
          const r = real.call(indexedDB, `${DB}:account:c`, 1);
          r.onupgradeneeded = () => r.result.createObjectStore('draft');
          r.onsuccess = () => { const t = r.result.transaction('draft', 'readwrite'); t.objectStore('draft').put({type: null, message: 'c from before', attachments: [], updated: 1}, 'draft'); t.oncomplete = () => { r.result.close(); resolve(); }; };
          r.onerror = () => reject(r.error);
        });
        account.setValue('b');
        expect(await until(() => box(a.d).value === ''), 'B sees an empty form').to.equal(true);
        type(a.d, 'for B');
        await sleep(700); // B's draft has loaded (nothing stored) and the typing has been written
        expect(box(a.d).value, 'the typing survived the load').to.equal('for B');
        account.setValue('c');
        expect(await until(() => box(a.d).value === ''), 'C sees an empty form').to.equal(true);
        type(a.d, 'typed early');
        expect(await until(() => box(a.d).value !== 'typed early'), 'C\'s draft arrives').to.equal(true);
        expect(box(a.d).value, 'C: its draft and the early typing').to.equal('c from before\n\ntyped early');
        account.setValue('b');
        expect(await until(() => box(a.d).value === 'for B'), 'back on B: its own').to.equal(true);
        account.setValue('c');
        expect(await until(() => box(a.d).value === 'c from before\n\ntyped early'), 'back on C: the merge was saved').to.equal(true);
        a.fb.dispose(); drivers.pop();
        await sleep(50);
      } finally {
        indexedDB.open = real;
        await Promise.all(['a', 'b', 'c'].map(n => new Promise(r => { const q = indexedDB.deleteDatabase(`${DB}:account:${n}`); q.onsuccess = q.onerror = () => r(); setTimeout(r, 1500); })));
      }
    });

    it('files that arrive while a send is in flight stay in the draft, and the thanks says so', async () => {
      let release; const sent = [];
      const {fb, d} = await make({submit: r => new Promise(res => { sent.push(r); release = res; })});
      type(d, 'It breaks');
      await pickInto(inputs(d)[0], file('log.txt'));
      sendBtn(d).click();
      fb.close();
      const r = await fb.addToDraft([await png('shared.png')]);
      expect(r.added).to.equal(1);
      expect(sent[0].attachments.map(a => a.file.name)).to.deep.equal(['log.txt']);
      release();
      await waitForSend(d);
      const left = await stored();
      expect(left.message).to.equal('');
      expect(left.attachments.map(a => a.name)).to.deep.equal(['shared.png']);
      expect(names(d)).to.deep.equal(['shared.png']);
      expect($(d, '.x3fb-ok').hidden).to.equal(false);
      expect($(d, '.x3fb-ok p:last-of-type').textContent).to.equal('1 screenshot kept for your next report.');
      btn(d, 'Done').click();
      await until(() => !shown(d));
    });

    it('with a toast driver the toast says what was kept', async () => {
      const toasts = []; let release;
      const {fb, d} = await make({toast: {show: m => toasts.push(m)}, submit: () => new Promise(r => { release = r; })});
      type(d, 'hi');
      sendBtn(d).click();
      await fb.addToDraft([file('a.log'), file('b.log')], {kind: 'file'});
      release();
      await waitForSend(d);
      expect(toasts).to.deep.equal(['Thanks, your feedback was sent. 2 attachments kept for your next report.']);
      expect((await stored()).attachments).to.have.length(2);
    });
  });

  describe('a send never erases what another tab added', () => {
    // "Another tab" is a direct write to the shared IndexedDB draft while this tab's send is in flight.
    const otherTab = async change => { const d = await stored(); await rawDraft({...d, ...change(d), updated: Date.now() + 1}); };
    it('keeps an attachment another tab added, and says so; the sent one goes', async () => {
      let release; const toasts = [];
      const {d} = await make({toast: {show: m => toasts.push(m)}, submit: () => new Promise(r => { release = r; })});
      type(d, 'It breaks');
      await pickInto(inputs(d)[0], file('mine.log'));
      sendBtn(d).click();
      await sleep(30);
      await otherTab(x => ({attachments: [...x.attachments, {id: 'from-tab-b', kind: 'file', file: file('theirs.log'), name: 'theirs.log', src: 'file'}]}));
      release();
      await waitForSend(d);
      const left = await stored();
      expect(left.attachments.map(a => a.name)).to.deep.equal(['theirs.log']);
      expect(left.message).to.equal('');
      expect(toasts).to.deep.equal(['Thanks, your feedback was sent. 1 attachment kept for your next report.']);
      expect(names(d)).to.deep.equal(['theirs.log']);
    });

    it('keeps text another tab typed after the submit', async () => {
      let release;
      const {d} = await make({toast: {show() {}}, submit: () => new Promise(r => { release = r; })});
      type(d, 'It breaks');
      sendBtn(d).click();
      await sleep(30);
      await otherTab(() => ({message: 'It breaks, and also this'}));
      release();
      await waitForSend(d);
      expect((await stored()).message).to.equal('It breaks, and also this');
      expect(box(d).value).to.equal('It breaks, and also this');
    });

    it('an unchanged draft is deleted', async () => {
      const {d} = await make({toast: {show() {}}});
      type(d, 'hi');
      await pickInto(inputs(d)[0], file('a.log'));
      await send(d);
      expect(await stored()).to.equal(null);
    });
  });

  describe('shared screenshots', () => {
    const INBOX = `x3:v1:app:${ui.app}:feedback-inbox`;
    const wipeInbox = () => new Promise(r => { const q = indexedDB.deleteDatabase(INBOX); q.onsuccess = q.onerror = () => r(); setTimeout(r, 1500); });
    const url0 = location.href;
    beforeEach(wipeInbox);
    afterEach(async () => { history.replaceState(null, '', url0); delete window.launchQueue; await wipeInbox(); });
    // what the service worker does with the share sheet's POST
    const share = async (...files) => {
      const form = new FormData();
      files.forEach(f => form.append('media', f));
      let res;
      const e = {request: new Request(new URL('/share', location.href), {method: 'POST', body: form}), respondWith: p => { res = p; }};
      expect(handleShare(e, {action: '/share', app: ui.app, redirect: location.pathname + location.search})).to.equal(true);
      return res;
    };

    it('the service worker answers with a 303 to the app carrying the marker', async () => {
      const res = await share(await png('s.png'));
      expect(res.status).to.equal(303);
      expect(new URL(res.headers.get('location')).searchParams.get('x3-feedback')).to.equal('shared');
    });

    it('drainShared adds the files to the draft already started and opens the composer', async () => {
      const {fb, d} = await make();
      type(d, 'half written');
      await pickInto(inputs(d)[0], file('first.log'));
      fb.close();
      await share(await png('s1.png'), await png('s2.png'));
      expect(await fb.drainShared()).to.deep.equal({added: 2, rejected: 0});
      expect(shown(d)).to.equal(true);
      expect(box(d).value).to.equal('half written');
      expect(names(d)).to.deep.equal(['first.log', 's1.png', 's2.png']);
      expect((await stored()).attachments.map(a => [a.name, a.kind])).to.deep.equal([['first.log', 'file'], ['s1.png', 'screenshot'], ['s2.png', 'screenshot']]);
    });

    it('respects the attachment limits and says how many were left out', async () => {
      const {fb, d} = await make({maxFiles: 2});
      fb.close();
      await share(await png('1.png'), await png('2.png'), await png('3.png'));
      expect(await fb.drainShared()).to.deep.equal({added: 2, rejected: 1});
      expect(names(d)).to.deep.equal(['1.png', '2.png']);
      expect(attErr(d).textContent).to.equal('Not added: 3.png, over the limit of 2 files.');
    });

    it('takes each file once, however many callers ask', async () => {
      const {fb, d} = await make();
      await share(await png('only.png'));
      const rs = await Promise.all([fb.drainShared(), fb.drainShared()]);
      expect(rs.map(r => r.added).sort()).to.deep.equal([0, 1]);
      expect(names(d)).to.deep.equal(['only.png']);
      expect(await fb.drainShared()).to.deep.equal({added: 0, rejected: 0});
    });

    it('opens by itself when the page was opened by a share, then removes the marker and keeps the rest of the address', async () => {
      await share(await png('launch.png'));
      history.replaceState(null, '', `${location.pathname}?keep=1&x3-feedback=shared`);
      const fb = installFeedbackOnce({}, []);
      drivers.push(fb);
      expect(await until(() => fb.surface && shown(fb.surface))).to.equal(true);
      expect(names(fb.surface)).to.deep.equal(['launch.png']);
      expect(await until(() => !location.search.includes('x3-feedback'))).to.equal(true);
      expect(new URL(location.href).searchParams.get('keep')).to.equal('1');
    });

    it('does nothing without the marker, and share: false ignores it', async () => {
      await share(await png('wait.png'));
      const fb = installFeedbackOnce({}, []);
      drivers.push(fb);
      await sleep(80);
      expect(fb.isOpen).to.equal(false);
      fb.dispose();
      history.replaceState(null, '', `${location.pathname}?x3-feedback=shared`);
      const off = installFeedbackOnce({share: false}, []);
      drivers.push(off);
      await sleep(80);
      expect(off.isOpen).to.equal(false);
      expect(location.search).to.include('x3-feedback');
    });

    it('a window kept by launch_handler gets the share through launchQueue', async () => {
      let consumer;
      window.launchQueue = {setConsumer: fn => { consumer = fn; }};
      const fb = installFeedbackOnce({}, []);
      drivers.push(fb);
      await share(await png('queued.png'));
      consumer({targetURL: `${location.origin}${location.pathname}?x3-feedback=shared`});
      expect(await until(() => fb.surface && shown(fb.surface))).to.equal(true);
      expect(names(fb.surface)).to.deep.equal(['queued.png']);
      fb.dispose(); // the consumer is released
      await share(await png('late.png'));
      consumer({targetURL: `${location.origin}${location.pathname}?x3-feedback=shared`});
      await sleep(60);
      expect(document.querySelector('x3-popover.x3fb')).to.equal(null);
    });

    it('where IndexedDB cannot be opened nothing is added and nothing breaks', async () => {
      const {fb, d} = await make();
      fb.close();
      const real = indexedDB.open;
      indexedDB.open = () => { throw new DOMException('blocked', 'SecurityError'); };
      try {
        expect(await fb.drainShared()).to.deep.equal({added: 0, rejected: 0});
        expect(shown(d)).to.equal(false);
      } finally { indexedDB.open = real; }
    });
  });

  describe('command', () => {
    it('registers feedback.open with Alt+Shift+F and opens the composer at the invoker; disposing removes it', async () => {
      const fb = installFeedback(ui, {submit: async () => {}, capture: false});
      drivers.push(fb);
      const s = ui.commands.get('feedback.open');
      expect(s.label).to.equal('Send feedback');
      expect(ui.commands.keysOf?.('feedback.open') ?? s.keys).to.deep.equal(['Alt+Shift+F']);
      const a = document.body.appendChild(Object.assign(document.createElement('button'), {textContent: 'Feedback'}));
      a.style.cssText = 'position:fixed;left:30px;top:30px';
      try {
        ui.commands.invoke('feedback.open', undefined, {source: 'control', invoker: a});
        expect(await until(() => fb.surface && shown(fb.surface))).to.equal(true);
        expect(await until(() => fb.surface.style.top), 'placed (the popover places itself on its toggle event, a task later)').to.equal(true);
        await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
        const r = fb.surface.getBoundingClientRect(), ar = a.getBoundingClientRect();
        expect(r.top, 'under its invoker').to.be.at.least(ar.bottom);
        expect(Math.abs(r.left - ar.left), 'lined up with it').to.be.below(2);
        fb.close();
        expect(fb.isOpen).to.equal(false);
      } finally { a.remove(); }
      fb.dispose(); drivers.pop();
      expect(ui.commands.get('feedback.open')).to.equal(null);
    });
  });

  it('is translated: the header follows the page language', async () => {
    document.documentElement.lang = 'es';
    const {d} = await make();
    expect(await until(() => document.getElementById(d.getAttribute('aria-labelledby')).textContent === 'Comentarios', 3000)).to.equal(true);
    expect(box(d).placeholder).to.equal('Escribe tus comentarios…');
  });

  describe('closing and focus', () => {
    const opener = () => { const b = document.body.appendChild(document.createElement('button')); b.textContent = 'Report a problem'; b.style.cssText = 'position:fixed;left:20px;top:20px'; return b; };

    it('a click outside closes it and keeps the draft (desktop light dismiss)', async () => {
      const a = opener();
      try {
        a.focus();
        const {fb, d} = await make({}, a);
        type(d, 'half');
        await executeServerCommand('mouse', {type: 'click', x: innerWidth - 20, y: innerHeight - 20});
        expect(await until(() => !shown(d))).to.equal(true);
        await fb.open({anchor: a});
        expect(box(d).value).to.equal('half');
      } finally { a.remove(); }
    });

    it('Escape returns focus to the anchor, even when something else had focus', async () => {
      const a = opener(), other = document.body.appendChild(document.createElement('input'));
      try {
        other.focus();
        const {d} = await make({}, a);
        expect(await until(() => document.activeElement === box(d))).to.equal(true);
        await sendKeys({press: 'Escape'});
        expect(await until(() => !shown(d))).to.equal(true);
        expect(document.activeElement).to.equal(a);
      } finally { a.remove(); other.remove(); }
    });

    for (const how of ['Escape', 'Send']) {
      it(`after a capture session, ${how} returns focus to the element that opened it`, async () => {
        const a = opener();
        try {
          a.focus();
          const fb = installFeedbackOnce({capture: session(), toast: {show() {}}}, []);
          drivers.push(fb);
          await fb.open();
          const d = fb.surface;
          type(d, 'hi');
          choose(d, 'Capture app view');
          const shutter = btn(bar(), 'Capture'), review = bar().querySelector('[aria-controls]');
          shutter.click(); expect(await until(() => review.textContent.trim() === '1')).to.equal(true);
          btn(bar(), 'Done').click();
          await sleep(60);
          expect(shown(d)).to.equal(true);
          if (how === 'Escape') box(d).dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true, cancelable: true}));
          else await send(d);
          await sleep(120);
          expect(shown(d)).to.equal(false);
          expect(document.activeElement).to.equal(a);
        } finally { a.remove(); }
      });
    }

    it('an opener from an earlier opening is not reused when nothing had focus', async () => {
      const a = opener();
      try {
        a.focus();
        const {fb} = await make({capture: false});
        fb.close(); await sleep(50);
        expect(document.activeElement).to.equal(a);
        a.blur();
        await fb.open();
        fb.close(); await sleep(50);
        expect(document.activeElement).to.not.equal(a);
      } finally { a.remove(); }
    });

    it('Escape during a send does not lose the result: the thanks come back (no toast)', async () => {
      let release;
      const {fb, d} = await make({submit: () => new Promise(r => { release = r; })});
      type(d, 'hi');
      sendBtn(d).click();
      fb.close();
      expect(shown(d)).to.equal(false);
      release();
      await waitForSend(d);
      expect(shown(d)).to.equal(true);
      expect($(d, '.x3fb-ok').hidden).to.equal(false);
      expect(document.activeElement).to.equal(document.getElementById(d.getAttribute('aria-labelledby')));
    });

    it('a failure after the composer was closed brings it back with the error and the draft', async () => {
      let fail;
      const {fb, d} = await make({submit: () => new Promise((_, r) => { fail = r; })});
      type(d, 'keep');
      sendBtn(d).click();
      fb.close();
      fail(new Error('Offline'));
      await waitForSend(d);
      expect(shown(d)).to.equal(true);
      expect(document.activeElement).to.equal(formErr(d));
      expect(box(d).value).to.equal('keep');
    });

    it('with a toast driver the result of a closed send is a toast', async () => {
      const toasts = [];
      let release;
      const {fb, d} = await make({toast: {show: (m, o) => toasts.push([m, o?.kind])}, submit: () => new Promise(r => { release = r; })});
      type(d, 'hi');
      sendBtn(d).click();
      fb.close();
      release();
      await waitForSend(d);
      expect(toasts).to.deep.equal([['Thanks, your feedback was sent.', 'success']]);
      expect(shown(d)).to.equal(false);
    });

    it('closing with something in the draft says it was saved; an empty composer says nothing; the message goes when it reopens', async () => {
      const toasts = [];
      let gone = 0;
      const {fb, d} = await make({toast: {show: m => { toasts.push(m); return () => { gone++; }; }}});
      fb.close(); await sleep(60);
      expect(toasts).to.deep.equal([]);
      await fb.open();
      type(d, 'half');
      fb.close(); await sleep(60);
      expect(toasts).to.deep.equal(['Draft saved.']);
      await fb.open();
      expect(gone).to.equal(1);
    });

    it('without a toast driver the saved draft is announced on the page', async () => {
      const {fb, d} = await make();
      type(d, 'half');
      fb.close();
      await sleep(60);
      expect([...document.querySelectorAll('[role=status]')].map(e => e.textContent)).to.include('Draft saved.');
    });

    it('sending: the box keeps focus, "Sending…" is a status outside the busy form, and the thanks heading names the composer', async () => {
      let release;
      const {d} = await make({submit: () => new Promise(r => { release = r; })});
      const t = box(d);
      type(d, 'hi');
      t.focus();
      t.dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter', ctrlKey: true, bubbles: true, cancelable: true}));
      expect(document.activeElement).to.equal(t);
      expect(t.readOnly).to.equal(true);
      expect($(d, '[role=status]').textContent).to.equal('Sending…');
      expect($(d, 'form').contains($(d, '[role=status]'))).to.equal(false);
      release();
      await waitForSend(d);
      expect(document.getElementById(d.getAttribute('aria-labelledby')).textContent).to.equal('Thank you for the feedback.');
    });
  });
});

describe('@3sln/x3/feedback placement', () => {
  const root = document.documentElement;
  const anchorAt = css => { const b = document.body.appendChild(document.createElement('button')); b.textContent = 'Feedback'; b.style.cssText = `position:fixed;${css}`; return b; };
  const placed = async d => { await until(() => d.style.top); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); return d.getBoundingClientRect(); };

  it('is a popover on desktop (no sheet), about 24rem wide, with no visible title and no grip', async () => {
    const {d} = await make();
    expect(d.presentation).to.equal('popover');
    expect(d.getBoundingClientRect().width).to.be.within(22 * 16, 26 * 16);
    const head = $(d, '.x3fb-head').getBoundingClientRect();
    expect(head.height, 'the title is visually hidden').to.be.at.most(1);
    expect(document.getElementById(d.getAttribute('aria-labelledby')).textContent, 'and still names the composer').to.equal('Feedback');
    expect(d.shadowRoot.querySelector('.grip').getBoundingClientRect().height).to.equal(0);
  });

  it('the ⋯ sits at the end of the chip row', async () => {
    const {d} = await make({types: [{value: 'bug', label: 'Bug'}, {value: 'idea', label: 'Idea'}]});
    type(d, 'draft');
    const m = more(d).getBoundingClientRect(), chips = [...$(d, '.x3fb-kinds').children].map(c => c.getBoundingClientRect());
    expect(m.width).to.be.greaterThan(0);
    for (const c of chips) { expect(Math.abs(c.top + c.height / 2 - (m.top + m.height / 2)), 'one row').to.be.below(c.height); expect(m.left, 'after the chips').to.be.at.least(c.right - 1); }
  });

  it('opens under a button near the top of the screen, lined up with its start edge', async () => {
    const a = anchorAt('left:40px;top:40px');
    try {
      const {d} = await make({}, a);
      const r = await placed(d), ar = a.getBoundingClientRect();
      expect(r.top).to.be.at.least(ar.bottom);
      expect(r.top - ar.bottom).to.be.below(16);
      expect(Math.abs(r.left - ar.left)).to.be.below(2);
    } finally { a.remove(); }
  });

  it('flips at the viewport edges: above a button near the bottom, its end edge lined up near the right, inside the viewport', async () => {
    const a = anchorAt('right:10px;bottom:10px');
    try {
      const {d} = await make({}, a);
      const r = await placed(d), ar = a.getBoundingClientRect();
      expect(r.bottom).to.be.at.most(ar.top);
      expect(ar.top - r.bottom).to.be.below(16);
      expect(r.right).to.be.at.most(innerWidth);
      expect(Math.abs(r.right - ar.right)).to.be.below(9); // shifted inside the margin at most
      expect(r.top).to.be.at.least(0);
    } finally { a.remove(); }
  });

  it('follows its anchor as the page scrolls', async () => {
    const sc = document.body.appendChild(document.createElement('div'));
    sc.style.cssText = 'position:fixed;left:0;top:0;width:300px;height:300px;overflow:auto';
    sc.innerHTML = '<div style="height:900px;padding-top:60px"><button>Feedback</button></div>';
    const a = sc.querySelector('button');
    try {
      const {d} = await make({}, a);
      const r0 = await placed(d);
      sc.scrollTop = 30;
      expect(await until(() => Math.abs(d.getBoundingClientRect().top - (r0.top - 30)) < 2)).to.equal(true);
    } finally { sc.remove(); }
  });

  it('with no anchor it sits at the top centre of the viewport', async () => {
    const {d} = await make();
    const r = d.getBoundingClientRect();
    expect(Math.abs((r.left + r.right) / 2 - innerWidth / 2)).to.be.below(2);
    expect(r.top).to.be.within(innerHeight * 0.08, innerHeight * 0.2);
  });

  it('a hidden anchor falls back to the top centre too', async () => {
    const a = anchorAt('left:40px;top:40px;display:none');
    try {
      const {d} = await make({}, a);
      const r = d.getBoundingClientRect();
      expect(Math.abs((r.left + r.right) / 2 - innerWidth / 2)).to.be.below(2);
    } finally { a.remove(); }
  });

  it('in RTL it lines up with the anchor\'s start (right) edge, and the Send arrow points the other way', async () => {
    root.dir = 'rtl';
    const a = anchorAt('right:40px;top:40px');
    try {
      const {d} = await make({}, a);
      const r = await placed(d), ar = a.getBoundingClientRect();
      expect(Math.abs(r.right - ar.right)).to.be.below(2);
      expect(getComputedStyle(sendBtn(d).querySelector('x3-icon')).scale).to.equal('-1 1');
      const plusR = plus(d).getBoundingClientRect(), sendR = sendBtn(d).getBoundingClientRect();
      expect(plusR.left, '(+) at the start (right) of the box').to.be.greaterThan(sendR.left);
    } finally { a.remove(); root.dir = ''; }
  });

  it('inside an open modal dialog it opens in that dialog', async () => {
    const m = document.body.appendChild(document.createElement('dialog'));
    m.innerHTML = '<button>ok</button>';
    m.showModal();
    try {
      const {d} = await make({}, m.querySelector('button'));
      expect(d.parentNode).to.equal(m);
      expect(shown(d)).to.equal(true);
    } finally { m.close(); m.remove(); }
  });
});

describe('@3sln/x3/feedback on a phone', () => {
  const root = document.documentElement;
  async function phone(w, h, {text = '', inset = 0} = {}) {
    await setViewport({width: w, height: h});
    await sleep(150);
    root.style.fontSize = text;
    return {w, h, vh: h - inset};
  }
  async function restore() {
    root.style.fontSize = '';
    await setViewport({width: 800, height: 600});
    await sleep(100);
  }
  const settled = async d => { await Promise.all(d.getAnimations({subtree: true}).map(a => a.finished.catch(() => {}))); await sleep(30); };
  let after = null;
  afterEach(async () => { after?.(); after = null; await restore(); });

  it('is a minimal bottom sheet: the grip, the chips, the strip and the box, docked right above the keyboard, as tall as its content', async () => {
    const v = await phone(390, 844, {inset: 330});
    const a = document.body.appendChild(document.createElement('button'));
    try {
      const {d} = await make({types: [{value: 'bug', label: 'Bug'}]}, a);
      mockKeyboard(d, v);
      await pickInto(inputs(d)[0], file('a.log'));
      await settled(d);
      expect(d.presentation).to.equal('sheet');
      const r = d.getBoundingClientRect();
      expect(Math.abs(r.bottom - v.vh), 'docked on the keyboard').to.be.below(2);
      expect(r.left).to.equal(0); expect(r.right).to.equal(v.w);
      expect(r.height, 'only as tall as its content').to.be.below(260);
      expect($(d, '.x3fb-head').getBoundingClientRect().height, 'no visible header').to.be.at.most(1);
      expect(getComputedStyle(more(d)).display, 'no ⋯ in the sheet (Discard is in the (+) menu)').to.equal('none');
      expect(d.shadowRoot.querySelector('.grip').getBoundingClientRect().height).to.be.at.least(44);
      expect(d.shadowRoot.querySelector('.head').textContent, 'no sheet title').to.equal('');
      expect(document.activeElement, 'opening focuses the box').to.equal(box(d));
      const before = r.height;
      type(d, 'one\ntwo\nthree');
      await sleep(60);
      expect(d.getBoundingClientRect().height, 'it grows with the box').to.be.greaterThan(before + 20);
      expect(Math.abs(d.getBoundingClientRect().bottom - v.vh)).to.be.below(2);
    } finally { a.remove(); }
  });

  it('Discard draft is the last item of the (+) menu while there is a draft', async () => {
    await phone(390, 844);
    const {d} = await make({capture: session()});
    expect(offered(d), 'a phone: capture and the image picker').to.deep.equal(['Capture app view', 'Photo']);
    type(d, 'draft');
    expect(offered(d)).to.deep.equal(['Capture app view', 'Photo', '-', 'Discard draft']);
    const opened = [];
    inputs(d).forEach((i, n) => { i.click = () => opened.push(n ? 'images' : 'files'); });
    choose(d, 'Photo');
    expect(opened).to.deep.equal(['images']);
  });

  it('a press on the scrim keeps a sheet holding a draft; an empty one closes; the page under the scrim never sees either', async () => {
    await phone(390, 844);
    const pg = document.body.appendChild(document.createElement('button')), seen = [];
    pg.style.cssText = 'position:fixed;left:0;top:0;width:100%;height:200px;margin:0';
    after = () => pg.remove();
    for (const t of ['pointerdown', 'mousedown', 'click', 'focus']) pg.addEventListener(t, () => seen.push(t));
    const {d} = await make({capture: session()});
    await settled(d);
    expect(d.hasAttribute('data-x3-keep-open'), 'empty: presses close it').to.equal(false);
    type(d, 'half a thought');
    expect(d.hasAttribute('data-x3-keep-open'), 'a draft: presses do not').to.equal(true);
    await executeServerCommand('mouse', {type: 'click', x: 200, y: 40});
    await sleep(250);
    expect(shown(d), 'the draft stays in front of the person').to.equal(true);
    plus(d).click(); // the (+) menu, a sheet of its own over the composer: its scrim still closes it
    expect(await until(() => menuOf(d).open)).to.equal(true);
    await settled(menuOf(d));
    await executeServerCommand('mouse', {type: 'click', x: 200, y: 40});
    expect(await until(() => !menuOf(d).open), 'the menu closes').to.equal(true);
    await sleep(100);
    expect(shown(d), 'the composer stays').to.equal(true);
    type(d, '');
    await executeServerCommand('mouse', {type: 'click', x: 200, y: 40});
    expect(await until(() => !shown(d))).to.equal(true);
    await sleep(100);
    expect(seen, 'the page under the scrim saw nothing').to.deep.equal([]);
  });

  for (const dir of ['ltr', 'rtl']) {
    it(`the text starts a short gap after (+), and (+) and Send stay on the last line as the box grows (${dir})`, async () => {
      await phone(390, 844);
      root.dir = dir;
      after = () => root.removeAttribute('dir');
      const {d} = await make();
      await settled(d);
      const glyph = plus(d).querySelector('x3-icon').getBoundingClientRect(), t = box(d), tr = t.getBoundingClientRect(), cs = getComputedStyle(t);
      const start = dir === 'rtl' ? tr.right - parseFloat(cs.paddingRight) : tr.left + parseFloat(cs.paddingLeft);
      const gap = dir === 'rtl' ? glyph.left - start : start - glyph.right;
      expect(gap, 'the text starts right after (+)').to.be.within(4, 14);
      for (const v of ['one', 'one\ntwo\nthree\nfour']) {
        type(d, v);
        await sleep(60);
        const b = t.getBoundingClientRect(), line = parseFloat(cs.lineHeight), pb = parseFloat(cs.paddingBottom);
        const last = b.bottom - pb - line / 2; // the middle of the last line
        for (const [what, el] of [['(+)', plus(d)], ['Send', sendBtn(d)]]) {
          const r = el.getBoundingClientRect();
          expect(Math.abs((r.top + r.bottom) / 2 - last), `${what} on the last line (${v.split('\n').length} lines)`).to.be.below(2);
        }
      }
      const s = sendBtn(d).getBoundingClientRect(), p = plus(d).getBoundingClientRect();
      expect(dir === 'rtl' ? p.left > s.left : p.left < s.left, '(+) at the start, Send at the end').to.equal(true);
    });
  }

  it('touch mode on a wide screen is a sheet too', async () => {
    root.setAttribute('data-x3-input', 'touch');
    const real = ui.env;
    ui.env = () => ({...real(), touch: true});
    try {
      const {d} = await make();
      expect(d.presentation).to.equal('sheet');
    } finally { ui.env = real; root.removeAttribute('data-x3-input'); }
  });

  const cases = [
    ['320 wide, 200% text, keyboard', 320, 640, '200%', 200],
    ['390 wide, 200% text, keyboard', 390, 844, '200%', 300],
    ['landscape 844x390, keyboard (touch)', 844, 390, '', 200],
  ];
  for (const [name, w, h, text, inset] of cases) {
    it(`fits the visible viewport with no sideways scroll, and Send stays on screen: ${name}`, async () => {
      const v = await phone(w, h, {text, inset});
      const real = ui.env;
      if (w >= 640) ui.env = () => ({...real(), touch: true}); // a landscape phone is wider than the compact breakpoint: touch decides
      after = () => { ui.env = real; };
      const {d} = await make({types: [{value: 'a', label: 'An exceptionally long kind of feedback that needs wrapping'}, {value: 'b', label: 'Other'}]});
      mockKeyboard(d, v);
      await pickInto(inputs(d)[0], file('a-very-long-file-name-that-would-push-the-sheet-sideways-if-it-could.log'));
      type(d, 'one\ntwo\nthree\nfour\nfive\nsix');
      await settled(d);
      const r = d.getBoundingClientRect();
      expect(r.bottom).to.be.at.most(v.vh + 1);
      expect(r.top).to.be.at.least(-1);
      const s = d.shadowRoot.querySelector('.surface');
      expect(s.scrollWidth, 'no sideways scroll').to.be.at.most(s.clientWidth + 1);
      for (const b of d.querySelectorAll('button')) if (b.offsetParent && !b.closest('.x3fb-files') && !b.closest('x3-menu')) expect(b.getBoundingClientRect().right, b.textContent || b.getAttribute('aria-label')).to.be.at.most(v.w + 1);
      const sr = sendBtn(d).getBoundingClientRect();
      expect(sr.bottom, 'Send on screen').to.be.at.most(v.vh + 1);
      expect(sr.top).to.be.at.least(0);
      const hit = document.elementFromPoint(sr.left + sr.width / 2, sr.top + sr.height / 2);
      expect(sendBtn(d).contains(hit), 'Send is on top at its centre').to.equal(true);
    });
  }

  it('touch targets are at least 44px with a coarse pointer', async () => {
    await phone(390, 844);
    root.style.setProperty('--x3-hit', '2.75rem');
    try {
      const {d} = await make({types: [{value: 'a', label: 'A'}]});
      await pickInto(inputs(d)[0], file('a.log'));
      for (const b of [plus(d), sendBtn(d), $(d, '.x3fb-kinds button'), $(d, '.x3fb-x')]) {
        const r = b.getBoundingClientRect(), hit = getComputedStyle(b, '::after');
        const w = r.width - parseFloat(hit.left) - parseFloat(hit.right), hh = r.height - parseFloat(hit.top) - parseFloat(hit.bottom);
        expect(Math.min(w, hh), b.className).to.be.at.least(43.5);
      }
    } finally { root.style.removeProperty('--x3-hit'); }
  });
});

describe('@3sln/x3/feedback capture toolbar layout', () => {
  const root = document.documentElement;
  const phone = async (w, h, {text = '', inset = 0} = {}) => {
    await setViewport({width: w, height: h});
    await sleep(150);
    root.style.fontSize = text;
    return {w, h, vh: h - inset};
  };
  const restore = async () => {
    root.style.fontSize = '';
    await setViewport({width: 800, height: 600});
    await sleep(100);
  };
  const inside = (el, v, what, pad = 1) => {
    const r = el.getBoundingClientRect();
    expect(r.left, `${what} left`).to.be.at.least(-pad);
    expect(r.right, `${what} right`).to.be.at.most(v.w + pad);
    expect(r.top, `${what} top`).to.be.at.least(-pad);
    expect(r.bottom, `${what} bottom`).to.be.at.most(v.vh + pad);
  };
  const within = (el, box, what) => {
    const r = el.getBoundingClientRect(), b = box.getBoundingClientRect();
    expect(r.left, `${what} left`).to.be.at.least(b.left - 1);
    expect(r.right, `${what} right`).to.be.at.most(b.right + 1);
  };
  const shoots = async (b, n) => {
    const shutter = btn(b, 'Capture'), review = b.querySelector('[aria-controls]');
    for (let i = 1; i <= n; i++) { shutter.click(); expect(await until(() => review.textContent.trim() === String(i), 3000), `shot ${i}`).to.equal(true); }
    return review;
  };
  const begin = async () => { const {d} = await make({capture: session()}); choose(d, 'Capture app view'); return bar(); };

  for (const [name, w, h, text, inset] of [
    ['320 wide, 200% text, keyboard', 320, 640, '200%', 200],
    ['390 wide, 200% text, keyboard', 390, 844, '200%', 300],
    ['landscape 844x390, 200% text', 844, 390, '200%', 0],
    ['landscape 844x390, keyboard', 844, 390, '', 200],
    ['landscape 844x390, 200% text, keyboard', 844, 390, '200%', 150],
  ]) {
    it(`the toolbar and the previews fit the visible viewport and Done stays reachable: ${name}`, async () => {
      try {
        const v = await phone(w, h, {text, inset});
        const b = await begin();
        mockKeyboard(b, v);
        const review = await shoots(b, 3);
        await sleep(60);
        inside(b, v, 'the toolbar');
        for (const x of b.querySelectorAll('[role=toolbar] button')) { inside(x, v, x.textContent.trim() || 'the count'); within(x, b, x.textContent.trim() || 'the count'); }
        review.click(); await sleep(60);
        inside(b, v, 'the previews panel');
        inside(btn(b, 'Done'), v, 'Done');
        const pv = $(b, '.x3fb-pv');
        expect(pv.scrollWidth).to.be.at.most(pv.clientWidth + 1);
        for (const x of b.querySelectorAll('.x3fb-tile button, img.x3fb-big')) if (x.offsetParent) within(x, pv, 'a tile');
        review.click();
      } finally { await restore(); }
    });
  }

  it('starting a session is announced and the toolbar is described by its instruction; Done says how many screenshots came back', async () => {
    const {d} = await make({capture: session()});
    choose(d, 'Capture app view');
    const b = bar(), tb = b.querySelector('[role=toolbar]');
    expect([...document.querySelectorAll('[role=status]')].map(e => e.textContent)).to.include('Capturing: use the app, then press Capture.');
    expect(document.getElementById(tb.getAttribute('aria-describedby')).textContent).to.equal('Use the app, then press Capture. Done returns to your report.');
    await shoots(b, 2);
    btn(b, 'Done').click();
    await sleep(30);
    expect($(d, '[role=status]').textContent).to.equal('Back to your report, 2 screenshots attached.');
  });

  it('Done with nothing taken says only that the report is back', async () => {
    const {d} = await make({capture: session()});
    choose(d, 'Capture app view');
    btn(bar(), 'Done').click();
    await sleep(30);
    expect($(d, '[role=status]').textContent).to.equal('Back to your report.');
  });

  it('one announcement per snapshot', async () => {
    const b = await begin(), said = [];
    new MutationObserver(rs => rs.forEach(r => { if (r.target.getAttribute?.('role') === 'status') r.addedNodes.forEach(n => n.data && said.push(n.data)); })).observe(document.body, {childList: true, subtree: true});
    await shoots(b, 1);
    await sleep(80);
    expect(said).to.deep.equal(['Screenshot 1 added.']);
    btn(b, 'Done').click();
  });

  it('toolbar: the limit is explained, announced once, and focus moves from Capture to the count; Escape still ends the session', async () => {
    const {d} = await make({capture: session(), maxFiles: 2});
    choose(d, 'Capture app view');
    const b = bar(), shutter = btn(b, 'Capture'), review = b.querySelector('[aria-controls]'), status = b.querySelector('[role=status]');
    const note = b.querySelectorAll('.x3fb-note')[0];
    expect(note.textContent).to.equal('');
    shutter.focus(); shutter.click();
    expect(await until(() => review.textContent.trim() === '1')).to.equal(true);
    expect(document.activeElement).to.equal(shutter);
    shutter.click();
    expect(await until(() => review.textContent.trim() === '2')).to.equal(true);
    expect(shutter.getAttribute('aria-disabled')).to.equal('true');
    expect(note.textContent).to.equal('Attachment limit reached (2). Remove a screenshot in the previews, or press Done.');
    expect(status.textContent).to.equal(note.textContent);
    expect(document.activeElement).to.equal(review);
    b.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true, cancelable: true}));
    expect(b.isConnected).to.equal(false);
  });

  it('toolbar: previews take focus on open, a removal leaves it on a neighbouring tile, the last removal returns to Capture, and the count gets focus back on close', async () => {
    const b = await begin(), shutter = btn(b, 'Capture'), review = await shoots(b, 3);
    review.click();
    const gal = b.querySelector('.x3fb-gal'), view = () => [...gal.querySelectorAll('.x3fb-tile > button:first-child')];
    expect(gal.contains(document.activeElement)).to.equal(true);
    expect(document.activeElement).to.equal(view()[0]);
    view()[1].click();
    expect(document.activeElement).to.equal(view()[1]);
    expect(view()[1].getAttribute('aria-pressed')).to.equal('true');
    gal.querySelector('button[aria-label="Remove Screenshot 2"]').click();
    expect(document.activeElement).to.equal(view()[1]);
    expect(view()[1].getAttribute('aria-label')).to.equal('View Screenshot 3');
    gal.querySelector('button[aria-label="Remove Screenshot 3"]').click();
    expect(document.activeElement).to.equal(view()[0]);
    gal.querySelector('button[aria-label="Remove Screenshot 1"]').click();
    expect(gal.hidden).to.equal(true);
    expect(document.activeElement).to.equal(shutter);
    shutter.click();
    expect(await until(() => review.textContent.trim() === '1')).to.equal(true);
    review.click();
    expect(gal.contains(document.activeElement)).to.equal(true);
    b.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true, cancelable: true}));
    expect(document.activeElement).to.equal(review);
    btn(b, 'Done').click();
  });

  it('each tile carries its own Remove on a corner, at least 40px (44px with a coarse pointer), named for the screenshot', async () => {
    const b = await begin(), review = await shoots(b, 2);
    review.click(); await sleep(40);
    const tiles = [...b.querySelectorAll('.x3fb-tile')];
    expect(tiles).to.have.length(2);
    for (const [i, tile] of tiles.entries()) {
      const rm = tile.querySelector('button[aria-label^="Remove"]'), t = tile.getBoundingClientRect(), r = rm.getBoundingClientRect();
      expect(rm.getAttribute('aria-label')).to.equal(`Remove Screenshot ${i + 1}`);
      expect(r.width).to.be.at.least(39.5); expect(r.height).to.be.at.least(39.5);
      expect(r.right).to.be.at.most(t.right + 1); expect(r.top).to.be.at.least(t.top - 1);
      expect(r.left, 'in the corner, not beside the tile').to.be.at.least(t.left + t.width / 3);
    }
    root.style.setProperty('--x3-hit', '2.75rem');
    try { await sleep(30); expect(tiles[0].querySelector('button[aria-label^="Remove"]').getBoundingClientRect().height).to.be.at.least(43.5); } finally { root.style.removeProperty('--x3-hit'); }
  });

  it('on a phone the gallery fills its panel', async () => {
    try {
      const v = await phone(390, 844);
      const b = await begin(), review = await shoots(b, 1);
      review.click(); await sleep(40);
      const g = $(b, '.x3fb-gal').getBoundingClientRect(), br = b.getBoundingClientRect();
      expect(g.width).to.be.at.least(br.width - 2 * 24);
      expect(br.width).to.be.at.least(v.w - 48);
    } finally { await restore(); }
  });

  it('the previews of a landscape phone at 200% show each tile\'s Remove button whole', async () => {
    try {
      const v = await phone(844, 390, {text: '200%'});
      const b = await begin(), review = await shoots(b, 3);
      review.click(); await sleep(80);
      const pv = $(b, '.x3fb-pv'), p = pv.getBoundingClientRect();
      expect(pv.scrollHeight, 'every tile is in view without scrolling').to.be.at.most(pv.clientHeight + 1);
      const first = b.querySelector('.x3fb-tile > .x3fb-rm').getBoundingClientRect();
      expect(first.top).to.be.at.least(p.top - 1);
      expect(first.bottom).to.be.at.most(p.bottom + 1);
      expect(first.right).to.be.at.most(Math.min(p.right, v.w) + 1);
      expect(first.height).to.be.at.most(60);
      btn(b, 'Done').click();
    } finally { await restore(); }
  });

  it('Done in the toolbar uses the secondary button style; at 320 wide the toolbar buttons fill their rows', async () => {
    try {
      const v = await phone(320, 640);
      const b = await begin();
      expect(btn(b, 'Done').classList.contains('x3-secondary')).to.equal(true);
      await shoots(b, 1);
      const rects = [...b.querySelectorAll('[role=toolbar] button')].map(x => x.getBoundingClientRect());
      for (const row of [...new Set(rects.map(r => Math.round(r.top)))]) {
        const on = rects.filter(r => Math.round(r.top) === row);
        if (on.length === 1) expect(on[0].width, 'a button alone on its row spans it').to.be.at.least(v.w * 0.6);
      }
      btn(b, 'Done').click();
    } finally { await restore(); }
  });

  it('landscape 200% text with a coarse pointer: Remove stays inside its compact row and off the toolbar', async () => {
    try {
      await phone(844, 390, {text: '200%'});
      root.style.setProperty('--x3-hit', '2.75rem');
      const b = await begin(), review = await shoots(b, 3);
      review.click(); await sleep(60);
      const tiles = [...b.querySelectorAll('.x3fb-tile')];
      expect(tiles).to.have.length(3);
      for (const tile of tiles) {
        const t = tile.getBoundingClientRect(), r = tile.querySelector('.x3fb-rm').getBoundingClientRect();
        expect(r.height).to.be.at.least(39.5);
        expect(r.width).to.be.at.least(39.5);
        expect(r.top).to.be.at.least(t.top - 1);
        expect(r.bottom).to.be.at.most(t.bottom + 1);
        expect(r.right).to.be.at.most(t.right + 1);
      }
      btn(b, 'Done').click();
    } finally { root.style.removeProperty('--x3-hit'); await restore(); }
  });

  it('at 300 and 100% text, Capture and Done share a row: the count is what wraps', async () => {
    try {
      await phone(300, 640);
      const b = await begin();
      await shoots(b, 1);
      const cap = btn(b, 'Capture').getBoundingClientRect(), done = btn(b, 'Done').getBoundingClientRect();
      expect(Math.abs(cap.top - done.top)).to.be.below(2);
      btn(b, 'Capture').focus();
      const seen = [];
      for (let i = 0; i < 2; i++) { await sendKeys({press: 'ArrowRight'}); seen.push(document.activeElement.closest('button').textContent.trim()); }
      expect(seen).to.deep.equal(['Done', '1']);
      btn(b, 'Done').click();
    } finally { await restore(); }
  });

  it('forced colours: Send and Capture stay distinguishable from the secondary buttons', async () => {
    try {
      await executeServerCommand('media', {forcedColors: 'active'});
      await sleep(50);
      const {d} = await make({capture: session()});
      type(d, 'x');
      const quiet = getComputedStyle(plus(d)), primary = getComputedStyle(sendBtn(d));
      expect(primary.backgroundColor).to.not.equal(quiet.backgroundColor);
      expect(parseFloat(primary.borderTopWidth)).to.be.at.least(2);
      choose(d, 'Capture app view');
      const shutter = getComputedStyle(btn(bar(), 'Capture')), review = getComputedStyle(bar().querySelector('[aria-controls]'));
      expect(shutter.backgroundColor).to.not.equal(review.backgroundColor);
      btn(bar(), 'Done').click();
    } finally { await executeServerCommand('media', {forcedColors: 'none'}).catch(() => {}); }
  });

  describe('the capture toolbar is always on top', () => {
    const mkEl = html => { const t = document.createElement('div'); t.innerHTML = html; const e = t.firstElementChild; document.body.append(e); return e; };
    const host = b => b.closest('[data-x3-top]');
    const topmost = b => { const r = b.getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + 8); return !!e && b.contains(e); };
    const cleanup = [];
    afterEach(() => { for (const f of cleanup.splice(0)) try { f(); } catch { /* gone */ } });
    const start = async o => {
      const s = session(o), {fb, d} = await make({capture: s});
      choose(d, 'Capture app view');
      expect(await until(() => bar()?.isConnected && host(bar())?.matches(':popover-open'))).to.equal(true);
      return {s, fb, d, b: bar()};
    };
    const modal = () => { const m = mkEl('<dialog style="inline-size:90vw;block-size:80vh"><p>app dialog</p><button id="appbtn">ok</button></dialog>'); m.showModal(); cleanup.push(() => { m.close(); m.remove(); }); return m; };

    it('a modal dialog: the toolbar lives inside it, is clickable, and comes back to the body when it closes', async () => {
      const {b} = await start();
      const m = modal();
      expect(await until(() => host(b).parentNode === m && topmost(b))).to.equal(true);
      btn(b, 'Capture').click();
      expect(await until(() => !b.querySelector('[aria-controls]').disabled)).to.equal(true);
      m.close();
      expect(await until(() => host(b).parentNode === document.body && host(b).matches(':popover-open') && topmost(b))).to.equal(true);
      m.remove();
      btn(b, 'Done').click();
    });

    it('previews opened before a modal stay open in it, and survive the modal being removed', async () => {
      const {b} = await start();
      btn(b, 'Capture').click();
      const review = b.querySelector('[aria-controls]');
      expect(await until(() => !review.disabled)).to.equal(true);
      review.click();
      const gal = b.querySelector('.x3fb-gal');
      expect(gal.hidden).to.equal(false);
      const m = modal();
      expect(await until(() => host(b).parentNode === m && topmost(b))).to.equal(true);
      expect(gal.hidden).to.equal(false);
      expect(gal.querySelectorAll('.x3fb-tile')).to.have.length(1);
      m.remove();
      expect(await until(() => host(b).parentNode === document.body && host(b).matches(':popover-open'))).to.equal(true);
      expect(gal.hidden).to.equal(false);
      btn(b, 'Done').click();
    });

    it('Escape on the toolbar inside a modal ends the session and never closes the app dialog; the composer opens there', async () => {
      const {d, b} = await start();
      const m = modal();
      expect(await until(() => host(b).parentNode === m)).to.equal(true);
      btn(b, 'Capture').focus();
      await sendKeys({press: 'Escape'});
      expect(m.open, 'the app dialog stays').to.equal(true);
      expect(b.isConnected).to.equal(false);
      expect(shown(d)).to.equal(true);
      expect(d.parentNode).to.equal(m);
      d.hide(); m.close(); m.remove();
    });

    it('the shortcut moves focus to the toolbar inside a modal', async () => {
      const {fb, b} = await start();
      const m = modal();
      expect(await until(() => host(b).parentNode === m)).to.equal(true);
      m.querySelector('#appbtn').focus();
      await fb.open();
      expect(document.activeElement).to.equal(btn(b, 'Capture'));
      btn(b, 'Done').click();
      m.close(); m.remove();
    });

    it('Done inside a modal returns to the composer with the draft', async () => {
      const {d, b} = await start();
      const m = modal();
      expect(await until(() => host(b).parentNode === m)).to.equal(true);
      btn(b, 'Done').click();
      expect(b.isConnected).to.equal(false);
      expect(host(b)?.isConnected ?? false).to.equal(false);
      expect(shown(d)).to.equal(true);
      d.hide(); m.close(); m.remove();
    });

    it('a snapshot hides the toolbar wherever it is hosted, and the app dialog stays visible', async () => {
      const gate = {}; const hold = new Promise(r => { gate.go = r; });
      const {s, b} = await start({hold});
      const m = modal();
      expect(await until(() => host(b).parentNode === m)).to.equal(true);
      btn(b, 'Capture').click();
      expect(await until(() => s.calls.length === 1)).to.equal(true);
      expect(getComputedStyle(b).visibility).to.equal('hidden');
      expect(getComputedStyle(m).visibility).to.equal('visible');
      expect(m.querySelector('p').getBoundingClientRect().width).to.be.above(0);
      gate.go();
      expect(await until(() => getComputedStyle(b).visibility === 'visible')).to.equal(true);
      btn(b, 'Done').click();
      m.close(); m.remove();
    });
  });
});
