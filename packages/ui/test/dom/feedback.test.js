import {expect} from 'chai';
import {sendKeys, setViewport, executeServerCommand} from '@web/test-runner-commands';
import {install} from '../../src/core/install.js';
import {install as installFeedback} from '../../src/compositions/feedback/index.js';
import {install as installToast} from '../../src/compositions/toast/index.js';
import {commandSystem} from './command-system.js';
import {handleShare} from '../../src/compositions/feedback/share.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 2000) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(15); return !!fn(); };

const ui = install(document);
const drivers = [];
const make = async (o = {}) => {
  const reports = [];
  const fb = installFeedbackOnce(o, reports);
  drivers.push(fb);
  await fb.open();
  return {fb, reports, d: fb.dialog};
};
// each test needs its own driver: dispose the previous one (a second install returns the first)
function installFeedbackOnce(o, reports) {
  return installFeedback(ui, {submit: async r => { reports.push(r); }, capture: false, ...o});
}
const DB = `x3ui:v1:app:${ui.app}:feedback`;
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
const btn = (d, text) => [...d.querySelectorAll('button')].find(b => b.textContent.trim() === text || b.querySelector(':scope>span')?.textContent === text);
const inputs = d => d.querySelectorAll('input[type=file]');
const bar = () => document.querySelector('.x3fb-bar');
const send = async d => { btn(d, 'Send feedback').click(); await sleep(30); };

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

describe('@3sln/ui/feedback', () => {
  it('opens a labelled dialog with the kinds, a required message and focus in the message', async () => {
    const {d} = await make();
    expect(d.open).to.equal(true);
    expect(d.getAttribute('aria-labelledby')).to.be.ok;
    expect(document.getElementById(d.getAttribute('aria-labelledby')).textContent).to.equal('Send feedback');
    const labels = [...d.querySelectorAll('.x3fb-type span')].map(s => s.textContent);
    expect(labels).to.deep.equal(['Bug report', 'UI / usability', 'Feature request', 'Other']);
    expect(d.querySelectorAll('input[type=radio]:checked')).to.have.length(1);
    expect(d.getRootNode().activeElement).to.equal($(d, 'textarea'));
    expect($(d, 'label[for]').textContent, 'the question is the label').to.equal('What happened, and what did you expect?');
    expect($(d, '.x3fb-help'), 'no separate help line').to.equal(null);
    expect($(d, '.x3fb-head button'), 'no header close button').to.equal(null);
  });

  it('refuses an empty message: the field is invalid, described by an alert, focused, and nothing is submitted', async () => {
    const {d, reports} = await make();
    await send(d);
    const t = $(d, 'textarea'), err = document.getElementById(t.getAttribute('aria-describedby').split(' ').at(-1));
    expect(t.getAttribute('aria-describedby').split(' ')).to.have.length(1); // the question is the label; only the error describes it
    expect(reports).to.have.length(0);
    expect(t.getAttribute('aria-invalid')).to.equal('true');
    expect(err.getAttribute('role')).to.equal('alert');
    expect(err.textContent).to.equal('Please describe your feedback.');
    expect(document.activeElement).to.equal(t);
    t.value = 'x'; t.dispatchEvent(new Event('input'));
    expect(t.hasAttribute('aria-invalid')).to.equal(false);
  });

  it('submits {type, message, attachments, context}, then shows the thanks state, named by its heading, with focus on it', async () => {
    const {d, reports} = await make({context: {build: '7'}});
    d.querySelectorAll('input[type=radio]')[2].click();
    $(d, 'textarea').value = '  It breaks  ';
    await pickInto(inputs(d)[0], file('log.txt'));
    await send(d);
    expect(reports).to.have.length(1);
    const r = reports[0];
    expect(r.type).to.equal('feature');
    expect(r.message).to.equal('It breaks');
    expect(r.attachments).to.have.length(1);
    expect(r.attachments[0].kind).to.equal('file');
    expect(r.attachments[0].file.name).to.equal('log.txt');
    expect(r.context).to.deep.equal({build: '7'});
    expect($(d, '.x3fb-ok').hidden).to.equal(false);
    expect($(d, 'form').hidden).to.equal(true);
    expect(document.activeElement.tagName).to.equal('H2');
    expect(document.getElementById(d.getAttribute('aria-labelledby'))).to.equal(document.activeElement);
    expect(document.activeElement.textContent).to.equal('Thank you for the feedback.');
    expect(btn(d, 'Send another'), 'only Done on the thanks').to.equal(undefined);
    btn(d, 'Done').click();
    await until(() => !d.open);
  });

  it('the default context is the page address, title, language and window size', async () => {
    const {d, reports} = await make();
    $(d, 'textarea').value = 'hi';
    await send(d);
    const c = reports[0].context;
    expect(c.url).to.equal(location.href);
    expect(c.viewport.width).to.equal(innerWidth);
    expect(c.time).to.be.a('string');
  });

  it('with a toast driver, success closes the form and toasts instead', async () => {
    const toast = installToast(ui);
    const {d} = await make({toast});
    $(d, 'textarea').value = 'hi';
    await send(d);
    expect(d.open).to.equal(false);
    expect(await until(() => toast.region?.shadowRoot.querySelector('.t'))).to.be.ok;
    expect(toast.region.shadowRoot.querySelector('.msg').textContent).to.equal('Thanks, your feedback was sent.');
    toast.clear();
  });

  it('a failed submit keeps the draft and attachments, says so in an alert, and can be retried', async () => {
    let fail = true;
    const {d, reports} = await make({submit: async r => { reports2.push(r); if (fail) throw new Error('Server is down'); }});
    const reports2 = []; void reports;
    $(d, 'textarea').value = 'keep me';
    await pickInto(inputs(d)[0], file('a.log'));
    await send(d);
    const err = $(d, '.x3fb-tail > .x3fb-err');
    expect(err.getAttribute('role')).to.equal('alert');
    expect(err.textContent).to.equal('Could not send feedback: Server is down. Your draft is still here.');
    expect(document.activeElement).to.equal(err);
    expect($(d, 'textarea').value).to.equal('keep me');
    expect($(d, '.x3fb-files').children).to.have.length(1);
    expect(btn(d, 'Send feedback').getAttribute('aria-disabled')).to.equal('false');
    fail = false;
    await send(d);
    expect(reports2).to.have.length(2);
    expect($(d, '.x3fb-ok').hidden).to.equal(false);
  });

  it('never submits twice while sending, and reports the busy state', async () => {
    let release, calls = 0;
    const {d} = await make({submit: () => { calls++; return new Promise(r => { release = r; }); }});
    $(d, 'textarea').value = 'hi';
    await send(d);
    const b = d.querySelector('button[type=submit]');
    expect(b.getAttribute('aria-disabled')).to.equal('true');
    expect(b.querySelector('span').textContent).to.equal('Sending…');
    expect($(d, 'form').getAttribute('aria-busy')).to.equal('true');
    b.click(); $(d, 'form').requestSubmit(); await sleep(20);
    expect(calls).to.equal(1);
    release(); await sleep(30);
    expect($(d, '.x3fb-ok').hidden).to.equal(false);
  });

  it('Ctrl+Enter in the message sends', async () => {
    const {d, reports} = await make();
    $(d, 'textarea').value = 'quick';
    $(d, 'textarea').dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter', ctrlKey: true, bubbles: true, cancelable: true}));
    await sleep(30);
    expect(reports).to.have.length(1);
  });

  it('uninstalling aborts an outstanding submit and removes the form', async () => {
    let signal;
    const {fb, d} = await make({submit: (r, o) => { signal = o.signal; return new Promise(() => {}); }});
    $(d, 'textarea').value = 'hi';
    await send(d);
    expect(signal.aborted).to.equal(false);
    fb.dispose();
    expect(signal.aborted).to.equal(true);
    expect(d.isConnected).to.equal(false);
  });

  it('closing by accident keeps the draft for the next opening', async () => {
    const {fb, d} = await make();
    $(d, 'textarea').value = 'half written';
    await pickInto(inputs(d)[0], file('a.log'));
    await sendKeys({press: 'Escape'});
    expect(await until(() => !d.open)).to.equal(true);
    await fb.open();
    expect(d.open).to.equal(true);
    expect($(d, 'textarea').value).to.equal('half written');
    expect($(d, '.x3fb-files').children).to.have.length(1);
    expect(document.activeElement).to.equal($(d, 'textarea'));
  });

  describe('attachments', () => {
    it('lists each with a preview for images, removes one and moves focus on, and revokes its URL', async () => {
      const revoked = [], real = URL.revokeObjectURL;
      URL.revokeObjectURL = u => { revoked.push(u); real.call(URL, u); };
      try {
        const {d, reports} = await make();
        await pickInto(inputs(d)[1], await png('shot.png'));
        await pickInto(inputs(d)[0], file('notes.txt'));
        const items = [...$(d, '.x3fb-files').children];
        expect(items.map(i => i.querySelector('b').textContent)).to.deep.equal(['shot.png', 'notes.txt']);
        expect(items[0].querySelector('img.x3fb-thumb').src).to.match(/^blob:/);
        expect(items[1].querySelector('img')).to.equal(null);
        const rm = items[0].querySelector('button');
        expect(rm.getAttribute('aria-label')).to.equal('Remove shot.png');
        rm.click();
        expect(revoked).to.have.length(1);
        expect(document.activeElement).to.equal(items[1].querySelector('button'));
        $(d, 'textarea').value = 'x';
        await send(d);
        expect(reports[0].attachments.map(a => [a.kind, a.file.name])).to.deep.equal([['file', 'notes.txt']]);
      } finally { URL.revokeObjectURL = real; }
    });

    it('an image from the picker is a screenshot; the image picker only accepts images', async () => {
      const {d, reports} = await make();
      expect(inputs(d)[1].accept).to.equal('image/*');
      await pickInto(inputs(d)[1], await png());
      $(d, 'textarea').value = 'x';
      await send(d);
      expect(reports[0].attachments[0].kind).to.equal('screenshot');
    });

    it('stops at the limit and says why, and refuses a file over the size limit but keeps the rest', async () => {
      const {d} = await make({maxFiles: 2, maxFileBytes: 1024});
      await pickInto(inputs(d)[0], file('a'), file('big', 'text/plain', 4096), file('b'), file('c'));
      expect([...$(d, '.x3fb-files').children].map(i => i.querySelector('b').textContent)).to.deep.equal(['a', 'b']);
      const err = $(d, '.x3fb-files').previousElementSibling;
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
      expect([...$(d, '.x3fb-files').children].map(i => i.querySelector('b').textContent)).to.deep.equal(['uploaded.txt']);
      fail = true;
      await pickInto(inputs(d)[0], file('c'));
      expect($(d, '.x3fb-files').previousElementSibling.textContent).to.equal('Upload failed');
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
  });

  describe('capture session', () => {
    it('has no Capture button without capture, and no picker hint noise: Add screenshot is always there', async () => {
      const {d} = await make();
      expect(btn(d, 'Capture app view').hidden).to.equal(true);
      expect(btn(d, 'Add screenshot').hidden).to.equal(false);
      expect($(d, '.x3fb-hint').textContent).to.equal('Take a screenshot first, then add it here.');
    });

    it('the form gets out of the way: a labelled toolbar floats, snapshots count, previews open on the count, Done returns', async () => {
      const s = session();
      const {d, reports} = await make({capture: s});
      $(d, 'textarea').value = 'look';
      btn(d, 'Capture app view').click();
      expect(d.open).to.equal(false);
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
      // the previews open on the count
      const gal = b.querySelector('.x3fb-gal');
      expect(gal.hidden).to.equal(true);
      review.click();
      expect(gal.hidden).to.equal(false);
      expect(review.getAttribute('aria-expanded')).to.equal('true');
      expect(gal.querySelectorAll('.x3fb-tile')).to.have.length(2);
      // remove the first snapshot
      gal.querySelector('.x3fb-tile button[aria-label="Remove Screenshot 1"]').click();
      expect(gal.querySelectorAll('.x3fb-tile')).to.have.length(1);
      expect(review.textContent.trim()).to.equal('1');
      // Escape collapses the previews first, then ends the session
      b.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true, cancelable: true}));
      expect(gal.hidden).to.equal(true);
      expect(document.activeElement).to.equal(review);
      expect(b.isConnected).to.equal(true);
      btn(b, 'Done').click();
      expect(b.isConnected).to.equal(false);
      expect(s.stopped).to.be.at.least(1);
      expect(s.calls[0].signal.aborted).to.equal(true);
      expect(d.open).to.equal(true);
      expect($(d, 'textarea').value).to.equal('look');
      expect(document.activeElement).to.equal(btn(d, 'Capture app view'));
      expect($(d, '.x3fb-files').children).to.have.length(1);
      await send(d);
      expect(reports[0].attachments.map(a => a.kind)).to.deep.equal(['screenshot']);
    });

    it('Escape on the toolbar with no previews ends the session; the arrow keys move along the toolbar', async () => {
      const {d} = await make({capture: session()});
      btn(d, 'Capture app view').click();
      const b = bar(), shutter = btn(b, 'Capture');
      shutter.focus();
      shutter.dispatchEvent(new KeyboardEvent('keydown', {key: 'End', bubbles: true, cancelable: true}));
      expect(document.activeElement).to.equal(btn(b, 'Done'));
      b.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true, cancelable: true}));
      expect(b.isConnected).to.equal(false);
      expect(d.open).to.equal(true);
    });

    it('stops at the attachment limit: Capture is disabled', async () => {
      const {d} = await make({capture: session(), maxFiles: 1});
      btn(d, 'Capture app view').click();
      const b = bar(), shutter = btn(b, 'Capture');
      shutter.focus();
      shutter.click();
      expect(await until(() => shutter.getAttribute('aria-disabled') === 'true')).to.equal(true);
      expect(shutter.disabled).to.equal(false);
      btn(b, 'Done').click();
    });

    it('a refusal keeps the draft, says so beside the button and keeps the button', async () => {
      const s = session({fail: 'NotAllowedError'});
      const {d} = await make({capture: s});
      $(d, 'textarea').value = 'draft';
      btn(d, 'Capture app view').click();
      btn(bar(), 'Capture').click();
      expect(await until(() => d.open)).to.equal(true);
      const err = $(d, '.x3fb-err[id$="-ce"]');
      expect(err.getAttribute('role')).to.equal('alert');
      expect(err.textContent).to.equal('Screen capture did not start. Try again, or add a screenshot you took.');
      expect(btn(d, 'Capture app view').hidden).to.equal(false);
      expect($(d, 'textarea').value).to.equal('draft');
      expect(bar()).to.equal(null);
      expect(document.activeElement).to.equal(btn(d, 'Capture app view'));
      // trying again clears the message
      btn(d, 'Capture app view').click();
      expect(err.textContent).to.equal('');
      btn(bar(), 'Done').click();
    });

    it('NotSupportedError hides Capture for good and points at the screenshot picker; TypeError too', async () => {
      for (const name of ['NotSupportedError', 'TypeError']) {
        const {fb, d} = await make({capture: session({fail: name})});
        btn(d, 'Capture app view').click();
        btn(bar(), 'Capture').click();
        expect(await until(() => d.open)).to.equal(true);
        expect(btn(d, 'Capture app view').hidden).to.equal(true);
        expect($(d, '.x3fb-err[id$="-ce"]').textContent).to.match(/not available in this browser/);
        expect(document.activeElement).to.equal(btn(d, 'Add screenshot'));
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
        expect(btn(d, 'Capture app view').hidden).to.equal(false);
        btn(d, 'Capture app view').click();
        expect(await until(() => bar()?.isConnected)).to.equal(true);
        expect(calls).to.equal(1); // the chooser opened from the press itself
        expect(d.open).to.equal(false);
        const b = bar();
        btn(b, 'Capture').click();
        expect(await until(() => b.querySelector('.x3fb-count').textContent === '1', 4000)).to.equal(true);
        btn(b, 'Capture').click();
        expect(await until(() => b.querySelector('.x3fb-count').textContent === '2', 4000)).to.equal(true);
        expect(calls).to.equal(1);
        expect(asked.preferCurrentTab).to.equal(true);
        btn(b, 'Done').click();
        $(d, 'textarea').value = 'x';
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

    it('uninstalling during a session aborts it, removes the toolbar and does not reopen the form', async () => {
      const s = session({hold: new Promise(() => {})});
      const {fb, d} = await make({capture: s});
      btn(d, 'Capture app view').click();
      btn(bar(), 'Capture').click();
      await sleep(150);
      const signal = s.calls[0].signal;
      fb.dispose();
      expect(signal.aborted).to.equal(true);
      expect(bar()).to.equal(null);
      expect(s.stopped).to.be.at.least(1);
      expect(document.documentElement.hasAttribute('data-x3fb-shot')).to.equal(false);
    });
  });

  describe('the draft', () => {
    const reopen = async (o = {}) => { const x = await make(o); return x; };

    it('is kept in IndexedDB: text after a pause, attachments at once', async () => {
      const {fb, d} = await make();
      expect(fb.persistent).to.equal(true);
      await pickInto(inputs(d)[0], file('a.log'));
      expect(await until(async () => { try { return !!(await stored()); } catch { return false; } }, 1500) || (await stored())).to.be.ok;
      expect((await stored()).attachments.map(a => a.name)).to.deep.equal(['a.log']);
      $(d, 'textarea').value = 'typing'; $(d, 'textarea').dispatchEvent(new Event('input'));
      expect((await stored()).message).to.equal('');
      await sleep(600);
      expect((await stored()).message).to.equal('typing');
      d.querySelectorAll('input[type=radio]')[1].click();
      await sleep(600);
      expect((await stored()).type).to.equal('ui');
    });

    it('is restored when the form opens again, attachments and previews included, in a new page session', async () => {
      const a = await make();
      $(a.d, 'textarea').value = 'half done';
      $(a.d, 'textarea').dispatchEvent(new Event('input'));
      a.d.querySelectorAll('input[type=radio]')[2].click();
      await pickInto(inputs(a.d)[1], await png('shot.png'));
      a.fb.dispose(); drivers.pop(); // the page closes: pending writes finish
      await sleep(100);
      const {d, reports} = await reopen();
      expect($(d, 'textarea').value).to.equal('half done');
      expect(d.querySelectorAll('input[type=radio]:checked')[0].value).to.equal('feature');
      const items = [...$(d, '.x3fb-files').children];
      expect(items.map(i => i.querySelector('b').textContent)).to.deep.equal(['shot.png']);
      expect(items[0].querySelector('img.x3fb-thumb').src).to.match(/^blob:/);
      expect(btn(d, 'Discard draft').hidden).to.equal(false);
      await send(d);
      expect(reports[0].attachments[0].file).to.be.instanceOf(File);
      expect(reports[0].attachments[0].kind).to.equal('screenshot');
    });

    it('a successful submit clears it', async () => {
      const a = await make();
      $(a.d, 'textarea').value = 'sent';
      await pickInto(inputs(a.d)[0], file('a.log'));
      await send(a.d);
      expect(await stored()).to.equal(null);
      a.fb.dispose(); drivers.pop();
      const {d} = await reopen();
      expect($(d, 'textarea').value).to.equal('');
      expect(btn(d, 'Discard draft').hidden).to.equal(true);
    });

    it('a failed submit keeps it', async () => {
      const a = await make({submit: async () => { throw new Error('no'); }});
      $(a.d, 'textarea').value = 'keep';
      await send(a.d);
      await sleep(500);
      expect((await stored()).message).to.equal('keep');
    });

    it('Discard draft asks first, then clears the form and the store and focuses the message', async () => {
      const {d} = await make();
      $(d, 'textarea').value = 'throw away';
      $(d, 'textarea').dispatchEvent(new Event('input'));
      await pickInto(inputs(d)[0], file('a.log'));
      btn(d, 'Discard draft').click();
      expect(await until(() => [...document.querySelectorAll('dialog[open]')].some(x => x !== d))).to.equal(true);
      const confirm = [...document.querySelectorAll('dialog[open]')].find(x => x !== d);
      expect(confirm.textContent).to.match(/Discard this draft/);
      // cancelling keeps everything
      confirm.querySelector('button[value=cancel]').click();
      await sleep(250);
      expect($(d, 'textarea').value).to.equal('throw away');
      btn(d, 'Discard draft').click();
      await until(() => [...document.querySelectorAll('dialog[open]')].some(x => x !== d));
      [...document.querySelectorAll('dialog[open]')].find(x => x !== d).querySelector('button[value=ok]').click();
      expect(await until(() => $(d, 'textarea').value === '')).to.equal(true);
      expect($(d, '.x3fb-files').children).to.have.length(0);
      expect(btn(d, 'Discard draft').hidden).to.equal(true);
      expect(await stored()).to.equal(null);
      await until(() => document.activeElement === $(d, 'textarea'));
      expect(document.activeElement).to.equal($(d, 'textarea'));
    });

    it('works without IndexedDB: the draft stays in memory', async () => {
      const had = Object.getOwnPropertyDescriptor(window, 'indexedDB');
      Object.defineProperty(window, 'indexedDB', {configurable: true, value: undefined});
      try {
        const {fb, d, reports} = await make();
        expect(fb.persistent).to.equal(false);
        $(d, 'textarea').value = 'memory';
        $(d, 'textarea').dispatchEvent(new Event('input'));
        await pickInto(inputs(d)[0], file('a.log'));
        fb.close();
        await sleep(30);
        await fb.open();
        expect($(d, 'textarea').value).to.equal('memory');
        expect($(d, '.x3fb-files').children).to.have.length(1);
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
        $(d, 'textarea').value = 'still works';
        await pickInto(inputs(d)[0], file('a.log'));
        await send(d);
        expect(reports[0].message).to.equal('still works');
        expect(fb.persistent).to.equal(false);
      } finally { indexedDB.open = real; }
    });

    it('addToDraft appends, keeps the first files that fit, says how many were left out and opens the form', async () => {
      const {fb, d} = await make({maxFiles: 3});
      fb.close();
      await pickInto(inputs(d)[0], file('first.log'));
      const r = await fb.addToDraft([await png('1.png'), await png('2.png'), await png('3.png'), await png('4.png')]);
      expect(r).to.deep.equal({added: 2, rejected: 2});
      expect(d.open).to.equal(true);
      expect([...$(d, '.x3fb-files').children].map(i => i.querySelector('b').textContent)).to.deep.equal(['first.log', '1.png', '2.png']);
      const err = $(d, '.x3fb-aerr, .x3fb-files').previousElementSibling;
      expect(err.getAttribute('role')).to.equal('alert');
      expect(err.textContent).to.equal('Not added: 3.png, 4.png, over the limit of 3 files.');
      expect((await stored()).attachments.map(a => [a.name, a.kind])).to.deep.equal([['first.log', 'file'], ['1.png', 'screenshot'], ['2.png', 'screenshot']]);
    });

    it('addToDraft works before the form has ever opened, and its screenshots are in the report', async () => {
      const reports = [];
      const fb = installFeedback(ui, {submit: async r => { reports.push(r); }, capture: false});
      drivers.push(fb);
      const r = await fb.addToDraft([await png('shared.png')], {kind: 'screenshot'});
      expect(r.added).to.equal(1);
      const d = fb.dialog;
      expect(d.open).to.equal(true);
      $(d, 'textarea').value = 'from a share';
      await send(d);
      expect(reports[0].attachments.map(a => [a.kind, a.file.name])).to.deep.equal([['screenshot', 'shared.png']]);
    });

    it('another tab\'s change shows when the form opens and when the window regains focus', async () => {
      const {fb, d} = await make();
      fb.close();
      await sleep(30);
      await rawDraft({type: 'ui', message: 'from tab B', attachments: [], updated: Date.now() + 5});
      await fb.open();
      expect($(d, 'textarea').value).to.equal('from tab B');
      expect(d.querySelectorAll('input[type=radio]:checked')[0].value).to.equal('ui');
      await rawDraft({type: 'bug', message: 'tab B again', attachments: [], updated: Date.now() + 9000});
      window.dispatchEvent(new Event('focus'));
      expect(await until(() => $(d, 'textarea').value === 'tab B again')).to.equal(true);
    });
  });

  describe('shared screenshots', () => {
    const INBOX = `x3ui:v1:app:${ui.app}:feedback-inbox`;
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
    const names = d => [...$(d, '.x3fb-files').children].map(i => i.querySelector('b').textContent);

    it('the service worker answers with a 303 to the app carrying the marker', async () => {
      const res = await share(await png('s.png'));
      expect(res.status).to.equal(303);
      expect(new URL(res.headers.get('location')).searchParams.get('x3ui-feedback')).to.equal('shared');
    });

    it('drainShared adds the files to the draft already started and opens the form', async () => {
      const {fb, d} = await make();
      $(d, 'textarea').value = 'half written';
      $(d, 'textarea').dispatchEvent(new Event('input'));
      await pickInto(inputs(d)[0], file('first.log'));
      fb.close();
      await share(await png('s1.png'), await png('s2.png'));
      expect(await fb.drainShared()).to.deep.equal({added: 2, rejected: 0});
      expect(d.open).to.equal(true);
      expect($(d, 'textarea').value).to.equal('half written');
      expect(names(d)).to.deep.equal(['first.log', 's1.png', 's2.png']);
      expect((await stored()).attachments.map(a => [a.name, a.kind])).to.deep.equal([['first.log', 'file'], ['s1.png', 'screenshot'], ['s2.png', 'screenshot']]);
    });

    it('respects the attachment limits and says how many were left out', async () => {
      const {fb, d} = await make({maxFiles: 2});
      fb.close();
      await share(await png('1.png'), await png('2.png'), await png('3.png'));
      expect(await fb.drainShared()).to.deep.equal({added: 2, rejected: 1});
      expect(names(d)).to.deep.equal(['1.png', '2.png']);
      expect($(d, '.x3fb-files').previousElementSibling.textContent).to.equal('Not added: 3.png, over the limit of 2 files.');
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
      history.replaceState(null, '', `${location.pathname}?keep=1&x3ui-feedback=shared`);
      const fb = installFeedbackOnce({}, []);
      drivers.push(fb);
      expect(await until(() => fb.dialog?.open)).to.equal(true);
      expect(names(fb.dialog)).to.deep.equal(['launch.png']);
      expect(await until(() => !location.search.includes('x3ui-feedback'))).to.equal(true);
      expect(new URL(location.href).searchParams.get('keep')).to.equal('1');
    });

    it('does nothing without the marker, and share: false ignores it', async () => {
      await share(await png('wait.png'));
      const fb = installFeedbackOnce({}, []);
      drivers.push(fb);
      await sleep(80);
      expect(fb.isOpen).to.equal(false);
      fb.dispose();
      history.replaceState(null, '', `${location.pathname}?x3ui-feedback=shared`);
      const off = installFeedbackOnce({share: false}, []);
      drivers.push(off);
      await sleep(80);
      expect(off.isOpen).to.equal(false);
      expect(location.search).to.include('x3ui-feedback');
    });

    it('a window kept by launch_handler gets the share through launchQueue', async () => {
      let consumer;
      window.launchQueue = {setConsumer: fn => { consumer = fn; }};
      const fb = installFeedbackOnce({}, []);
      drivers.push(fb);
      await share(await png('queued.png'));
      consumer({targetURL: `${location.origin}${location.pathname}?x3ui-feedback=shared`});
      expect(await until(() => fb.dialog?.open)).to.equal(true);
      expect(names(fb.dialog)).to.deep.equal(['queued.png']);
      fb.dispose(); // the consumer is released
      await share(await png('late.png'));
      consumer({targetURL: `${location.origin}${location.pathname}?x3ui-feedback=shared`});
      await sleep(60);
      expect(document.querySelector('dialog.x3fb')).to.equal(null);
    });

    it('where IndexedDB cannot be opened nothing is added and nothing breaks', async () => {
      const {fb, d} = await make();
      fb.close();
      const real = indexedDB.open;
      indexedDB.open = () => { throw new DOMException('blocked', 'SecurityError'); };
      try {
        expect(await fb.drainShared()).to.deep.equal({added: 0, rejected: 0});
        expect(d.open).to.equal(false);
      } finally { indexedDB.open = real; }
    });
  });

  describe('command', () => {
    it('registers feedback.open with Alt+Shift+F and opens the form; disposing removes it', async () => {
      const sp = commandSystem(ui);
      const fb = installFeedback(ui, {submit: async () => {}, capture: false, commands: sp.commands});
      drivers.push(fb);
      const s = sp.commands.get('feedback.open');
      expect(s.label).to.equal('Send feedback');
      expect(sp.commands.keysOf?.('feedback.open') ?? s.keys).to.deep.equal(['Alt+Shift+F']);
      sp.commands.invoke('feedback.open');
      expect(await until(() => fb.dialog?.open)).to.equal(true);
      fb.close();
      expect(fb.isOpen).to.equal(false);
      fb.dispose(); drivers.pop();
      expect(sp.commands.get('feedback.open')).to.equal(null);
    });
  });

  it('is translated: the title follows the page language', async () => {
    document.documentElement.lang = 'es';
    const {d} = await make();
    expect(await until(() => document.getElementById(d.getAttribute('aria-labelledby')).textContent === 'Enviar comentarios', 3000)).to.equal(true);
  });

  it('on a narrow screen the form is a bottom sheet', async () => {
    const {fb, d} = await make();
    expect(d.dataset.presentation).to.equal(innerWidth < ui.breakpoints.compact ? 'sheet' : 'dialog');
    fb.close();
  });
});

describe('@3sln/ui/feedback trial round 1', () => {
  const live = d => $(d, '[role=status]');
  const ids = el => (el.getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean).map(i => document.getElementById(i));

  describe('focus never falls to the page', () => {
    it('a picker keeps focus on the button that opened it, even while files are being prepared, and says what was added', async () => {
      let release;
      const {d} = await make({attach: files => new Promise(r => { release = () => r(files); })});
      const shot = btn(d, 'Add screenshot'), files = btn(d, 'Attach files');
      shot.focus();
      await pickInto(inputs(d)[1], await png('one.png'));
      expect(shot.disabled).to.equal(false);
      expect(shot.getAttribute('aria-disabled')).to.equal('true');
      expect(document.activeElement).to.equal(shot);
      release(); await sleep(30);
      expect(shot.getAttribute('aria-disabled')).to.equal('false');
      expect(document.activeElement).to.equal(shot);
      expect(live(d).textContent).to.equal('Added: one.png.');
      files.focus();
      await pickInto(inputs(d)[0], file('log.txt'));
      release(); await sleep(30);
      expect(document.activeElement).to.equal(files);
    });

    it('focus that was lost while the files were prepared returns to the opener', async () => {
      const {d} = await make();
      const files = btn(d, 'Attach files');
      files.focus();
      files.blur();
      await pickInto(inputs(d)[0], file('log.txt'));
      expect(document.activeElement).to.equal(files);
    });

    it('Add screenshot takes images only: a file of another kind is refused with the reason and nothing is added', async () => {
      const {d} = await make();
      await pickInto(inputs(d)[1], file('notes.txt'), await png('ok.png'));
      expect([...$(d, '.x3fb-files').children].map(i => i.querySelector('b').textContent)).to.deep.equal(['ok.png']);
      expect($(d, '.x3fb-files').previousElementSibling.textContent).to.equal('notes.txt is not an image. Use Attach files for other files.');
      await pickInto(inputs(d)[0], file('notes.txt'));
      expect($(d, '.x3fb-files').children).to.have.length(2);
    });

    it('toolbar: the limit is explained, announced once, and focus moves from Capture to the count; Escape still ends the session', async () => {
      const {d} = await make({capture: session(), maxFiles: 2});
      btn(d, 'Capture app view').click();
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
      const {d} = await make({capture: session()});
      btn(d, 'Capture app view').click();
      const b = bar(), shutter = btn(b, 'Capture'), review = b.querySelector('[aria-controls]');
      for (const n of ['1', '2', '3']) { shutter.click(); expect(await until(() => review.textContent.trim() === n)).to.equal(true); }
      review.click();
      const gal = b.querySelector('.x3fb-gal'), view = () => [...gal.querySelectorAll('.x3fb-tile > button:first-child')];
      expect(gal.contains(document.activeElement)).to.equal(true);
      expect(document.activeElement).to.equal(view()[0]);
      view()[1].click(); // choosing a tile keeps focus on it although the tiles are rebuilt
      expect(document.activeElement).to.equal(view()[1]);
      expect(view()[1].getAttribute('aria-pressed')).to.equal('true');
      gal.querySelector('button[aria-label="Remove Screenshot 2"]').click();
      expect(document.activeElement).to.equal(view()[1]); // the tile that took its place
      expect(view()[1].getAttribute('aria-label')).to.equal('View Screenshot 3');
      gal.querySelector('button[aria-label="Remove Screenshot 3"]').click();
      expect(document.activeElement).to.equal(view()[0]); // none after it: the one before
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

    it('a full draft says why Capture app view will not start, and the browser is not asked', async () => {
      const {d} = await make({capture: session(), maxFiles: 1});
      await pickInto(inputs(d)[0], file('log.txt'));
      btn(d, 'Capture app view').click();
      expect(d.open).to.equal(true);
      expect($(d, '.x3fb-err[id$="-ce"]').textContent).to.equal('Attachment limit reached (1). Remove one to capture more.');
      expect(bar()).to.equal(null);
    });

    it('the shortcut during a session moves focus to the toolbar', async () => {
      const {fb, d} = await make({capture: session()});
      btn(d, 'Capture app view').click();
      const b = bar();
      btn(b, 'Done').focus();
      await fb.open();
      expect(document.activeElement).to.equal(btn(b, 'Capture'));
      expect(bar()).to.equal(b);
      btn(b, 'Done').click();
    });

    it('sending: the message keeps focus, "Sending…" is a status outside the busy form, and the thanks heading names the dialog', async () => {
      let release;
      const {d} = await make({submit: () => new Promise(r => { release = r; })});
      const textarea = $(d, 'textarea');
      textarea.value = 'hi';
      textarea.focus();
      textarea.dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter', ctrlKey: true, bubbles: true, cancelable: true}));
      await sleep(30);
      expect(document.activeElement).to.equal(textarea);
      expect(textarea.readOnly).to.equal(true);
      expect(live(d).textContent).to.equal('Sending…');
      expect($(d, 'form').contains(live(d))).to.equal(false);
      release(); await sleep(30);
      expect(document.getElementById(d.getAttribute('aria-labelledby')).textContent).to.equal('Thank you for the feedback.');
    });
  });

  describe('capture starts from the press', () => {
    const startable = o => { const s = session(o); s.calls0 = []; s.start = arg => { s.calls0.push(arg); return o?.startFail ? Promise.reject(new DOMException('x', o.startFail)) : Promise.resolve(); }; return s; };

    it('asks the browser inside the click; once it agrees the form steps aside and the toolbar says what to do', async () => {
      const s = startable();
      const {d} = await make({capture: s});
      btn(d, 'Capture app view').click();
      expect(s.calls0).to.have.length(1); // synchronously, inside the press
      expect(await until(() => bar()?.isConnected)).to.equal(true);
      expect(d.open).to.equal(false);
      expect([...bar().querySelectorAll('.x3fb-note')].map(n => n.textContent)).to.include('Use the app, then press Capture. Done returns to your report.');
      expect(document.activeElement).to.equal(btn(bar(), 'Capture'));
      btn(bar(), 'Done').click();
    });

    it('a refusal keeps the form open, with the message by the button and focus on it', async () => {
      const {d} = await make({capture: startable({startFail: 'NotAllowedError'})});
      $(d, 'textarea').value = 'draft';
      btn(d, 'Capture app view').click();
      expect(await until(() => $(d, '.x3fb-err[id$="-ce"]').textContent !== '')).to.equal(true);
      expect(d.open).to.equal(true);
      expect(bar()).to.equal(null);
      expect($(d, '.x3fb-err[id$="-ce"]').textContent).to.match(/did not start/);
      expect(document.activeElement).to.equal(btn(d, 'Capture app view'));
      expect(btn(d, 'Capture app view').hidden).to.equal(false);
      expect($(d, 'textarea').value).to.equal('draft');
    });
  });

  describe('the attach row', () => {
    it('is one row of cells; the hints belong to Add screenshot and Attach files, and Discard is not in the footer', async () => {
      const {d} = await make({capture: session()});
      await pickInto(inputs(d)[0], file('a.log'));
      const row = $(d, '.x3fb-add');
      const opts = [...row.querySelectorAll('.x3fb-opt')];
      expect(opts.map(o => o.querySelector('button').textContent.trim())).to.deep.equal(['Capture app view', 'Add screenshot', 'Attach files']);
      expect(opts[0].querySelector('.x3fb-hint')).to.equal(null);
      expect(opts[1].querySelector('.x3fb-hint').textContent).to.equal('Take a screenshot first, then add it here.');
      expect(opts[2].querySelector('.x3fb-hint'), 'no "Logs or other files." hint').to.equal(null);
      expect(getComputedStyle(row).display).to.equal('grid');
      expect($(d, '.x3fb-foot').contains(btn(d, 'Discard draft'))).to.equal(false);
      const order = [...d.querySelectorAll('button')].filter(b => !b.hidden);
      expect(order.indexOf(btn(d, 'Discard draft'))).to.be.lessThan(order.indexOf(btn(d, 'Cancel')));
      expect(order.indexOf(btn(d, 'Cancel'))).to.be.lessThan(order.indexOf(d.querySelector('button[type=submit]')));
    });

    it('the message is named by its question and described only by an error', async () => {
      const {d} = await make();
      const t = $(d, 'textarea');
      expect(t.hasAttribute('placeholder')).to.equal(false);
      expect(t.labels[0].textContent).to.equal('What happened, and what did you expect?');
      expect(ids(t)).to.deep.equal([]);
      await send(d);
      expect(ids(t).map(e => e.textContent)).to.deep.equal(['Please describe your feedback.']);
    });

    it('Send shows its shortcut', async () => {
      const {d} = await make();
      const b = d.querySelector('button[type=submit]');
      expect(b.getAttribute('aria-keyshortcuts')).to.equal('Control+Enter Meta+Enter');
      expect(b.querySelector('kbd').textContent).to.match(/Ctrl|⌘/);
    });
  });

  describe('sending and closing', () => {
    it('Escape during a send does not lose the result: the thanks come back (no toast)', async () => {
      let release;
      const {fb, d} = await make({submit: () => new Promise(r => { release = r; })});
      $(d, 'textarea').value = 'hi';
      await send(d);
      fb.close();
      expect(d.open).to.equal(false);
      release(); await sleep(60);
      expect(d.open).to.equal(true);
      expect($(d, '.x3fb-ok').hidden).to.equal(false);
      expect(document.activeElement).to.equal(document.getElementById(d.getAttribute('aria-labelledby')));
    });

    it('a failure after the form was closed brings it back with the error and the draft', async () => {
      let fail;
      const {fb, d} = await make({submit: () => new Promise((_, r) => { fail = r; })});
      $(d, 'textarea').value = 'keep';
      await send(d);
      fb.close();
      fail(new Error('Offline'));
      await sleep(60);
      expect(d.open).to.equal(true);
      expect(document.activeElement).to.equal($(d, '.x3fb-tail > .x3fb-err'));
      expect($(d, 'textarea').value).to.equal('keep');
    });

    it('with a toast driver the result of a closed send is a toast', async () => {
      const toasts = [];
      let release;
      const {fb, d} = await make({toast: {show: (m, o) => toasts.push([m, o?.kind])}, submit: () => new Promise(r => { release = r; })});
      $(d, 'textarea').value = 'hi';
      await send(d);
      fb.close();
      release(); await sleep(60);
      expect(toasts).to.deep.equal([['Thanks, your feedback was sent.', 'success']]);
      expect(d.open).to.equal(false);
    });

    it('closing with something in the draft says it was saved; an empty form says nothing', async () => {
      const toasts = [];
      const {fb, d} = await make({toast: {show: m => toasts.push(m)}});
      fb.close(); await sleep(60);
      expect(toasts).to.deep.equal([]);
      await fb.open();
      $(d, 'textarea').value = 'half';
      $(d, 'textarea').dispatchEvent(new Event('input'));
      fb.close(); await sleep(60);
      expect(toasts).to.deep.equal(['Draft saved.']);
    });

    it('without a toast driver the saved draft is announced on the page', async () => {
      const {d} = await make();
      $(d, 'textarea').value = 'half';
      $(d, 'textarea').dispatchEvent(new Event('input'));
      btn(d, 'Cancel').click();
      await sleep(60);
      expect([...document.querySelectorAll('[role=status]')].map(e => e.textContent)).to.include('Draft saved.');
    });
  });

  describe('names', () => {
    it('captures get distinct names that are never reused within a draft', async () => {
      const {d, reports} = await make({capture: session()});
      btn(d, 'Capture app view').click();
      const b = bar(), shutter = btn(b, 'Capture'), review = b.querySelector('[aria-controls]');
      for (const n of ['1', '2', '3']) { shutter.click(); expect(await until(() => review.textContent.trim() === n)).to.equal(true); }
      review.click();
      b.querySelector('button[aria-label="Remove Screenshot 3"]').click();
      shutter.click();
      expect(await until(() => review.textContent.trim() === '3')).to.equal(true);
      expect([...b.querySelectorAll('.x3fb-tile > button:last-child')].map(x => x.getAttribute('aria-label'))).to.deep.equal(['Remove Screenshot 1', 'Remove Screenshot 2', 'Remove Screenshot 4']);
      btn(b, 'Done').click();
      $(d, 'textarea').value = 'x';
      await send(d);
      expect(reports[0].attachments.map(a => a.file.name)).to.deep.equal(['app-screenshot-1.png', 'app-screenshot-2.png', 'app-screenshot-4.png']);
    });
  });

  describe('opened by a share', () => {
    it('shows the top of the form and the new attachment, and focus is on the title, not the message', async () => {
      const {fb, d} = await make();
      fb.close();
      await fb.addToDraft([await png('shared.png')]);
      expect(d.open).to.equal(true);
      expect(document.activeElement).to.equal(document.getElementById(d.getAttribute('aria-labelledby')));
      const r = d.getBoundingClientRect(), t = document.activeElement.getBoundingClientRect(), li = $(d, '.x3fb-files li:last-child').getBoundingClientRect(), body = $(d, '.x3fb-body').getBoundingClientRect();
      expect(t.top, 'the title is on screen when the form fits').to.be.at.least(r.top - (d.scrollTop > 0 ? t.height : 0));
      const foot = $(d, '.x3fb-tail').getBoundingClientRect();
      expect(li.top).to.be.at.least(r.top - 1);
      expect(li.bottom, 'the new attachment is above the pinned footer').to.be.at.most(foot.top + 1);
    });
  });

  describe('layout', () => {
    const sheetOf = async (o = {}) => {
      const x = await make(o);
      x.d.dataset.presentation = 'sheet';
      return x;
    };

    it('the footer stays at the bottom while the sheet scrolls, and a keyboard inset shrinks the sheet so the title stays on screen', async () => {
      const {d} = await sheetOf();
      for (let i = 0; i < 5; i++) await pickInto(inputs(d)[0], file(`file-${i}.log`));
      document.documentElement.style.setProperty('--x3-keyboard-inset', '300px');
      try {
        await sleep(50);
        d.scrollTop = 0; // the sheet is the scroller: at its top the title and Close are on screen
        const r = d.getBoundingClientRect(), body = $(d, '.x3fb-body');
        expect(r.bottom).to.be.at.most(innerHeight - 300 + 1);
        expect(r.top).to.be.at.least(0);
        expect(r.height).to.be.at.most(innerHeight - 300);
        for (const el of [document.getElementById(d.getAttribute('aria-labelledby'))]) {
          const e = el.getBoundingClientRect();
          expect(e.top).to.be.at.least(r.top);
          expect(e.bottom).to.be.at.most(r.bottom);
        }
        expect(d.scrollHeight).to.be.greaterThan(d.clientHeight); // the sheet is the one scroller
        expect(body.scrollHeight).to.equal(body.clientHeight);
        const send = d.querySelector('button[type=submit]').getBoundingClientRect();
        expect(send.bottom).to.be.at.most(r.bottom + 1); // Send and Cancel stay inside the sheet
        d.scrollTop = 0;
        expect(d.querySelector('button[type=submit]').getBoundingClientRect().top).to.equal(send.top);
        d.scrollTop = d.scrollHeight;
        expect(d.querySelector('button[type=submit]').getBoundingClientRect().top).to.equal(send.top); // pinned: scrolling does not move it
      } finally { document.documentElement.style.removeProperty('--x3-keyboard-inset'); }
    });

    it('at 200% text the sheet scrolls only vertically: long labels wrap and nothing is wider than the sheet', async () => {
      const {d} = await sheetOf({types: [{value: 'a', label: 'An exceptionally long kind of feedback that needs wrapping'}, {value: 'b', label: 'Other'}]});
      const root = document.documentElement;
      root.style.fontSize = '200%';
      try {
        d.style.inlineSize = '320px';
        await pickInto(inputs(d)[0], file('a-very-long-file-name-that-would-push-the-sheet-sideways-if-it-could.log'));
        await sleep(50);
        const body = $(d, '.x3fb-body');
        expect(d.scrollWidth).to.be.at.most(d.clientWidth);
        expect(body.scrollWidth).to.be.at.most(body.clientWidth);
        for (const el of d.querySelectorAll('.x3fb-body button, .x3fb-body .x3fb-type, .x3fb-body textarea')) {
          if (el.hidden || !el.offsetParent) continue;
          const e = el.getBoundingClientRect(), r = body.getBoundingClientRect();
          expect(e.right, el.className || el.textContent).to.be.at.most(r.right + 1);
        }
      } finally { root.style.fontSize = ''; }
    });
  });
});

describe('@3sln/ui/feedback trial round 2', () => {
  const root = document.documentElement;
  const status = () => [...document.querySelectorAll('[role=status]')].map(e => e.textContent);
  // A phone: viewport size, text size and the keyboard (the inset and the visible height, as the viewport tracker writes them).
  async function phone(w, h, {text = '', inset = 0} = {}) {
    await setViewport({width: w, height: h});
    await sleep(150);
    root.style.fontSize = text;
    root.style.setProperty('--x3-keyboard-inset', `${inset}px`);
    root.style.setProperty('--x3-vv-height', `${h - inset}px`);
    return {w, h, vh: h - inset};
  }
  async function restore() {
    root.style.fontSize = '';
    root.style.removeProperty('--x3-keyboard-inset');
    root.style.removeProperty('--x3-vv-height');
    await setViewport({width: 800, height: 600});
    await sleep(100);
  }
  const settled = async d => { await Promise.all(d.getAnimations({subtree: true}).map(a => a.finished.catch(() => {}))); await sleep(30); };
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
  const words = el => {
    const out = [], walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) if (n.parentElement.getClientRects().length) for (const m of n.data.matchAll(/\S+/g)) {
      const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length);
      out.push([m[0], new Set([...r.getClientRects()].map(x => Math.round(x.top / 3))).size]);
    }
    return out;
  };

  describe('large text, narrow and landscape phones', () => {
    const cases = [
      ['320 wide, 200% text, keyboard', 320, 640, '200%', 200],
      ['390 wide, 200% text, keyboard', 390, 844, '200%', 300],
      ['landscape 844x390, 200% text', 844, 390, '200%', 0],
      ['landscape 844x390, keyboard', 844, 390, '', 200],
      ['landscape 844x390, 200% text, keyboard', 844, 390, '200%', 150],
    ];
    for (const [name, w, h, text, inset] of cases) {
      it(`the form fits the visible viewport and Send stays reachable: ${name}`, async () => {
        try {
          const v = await phone(w, h, {text, inset});
          const {d} = await make({types: [{value: 'a', label: 'An exceptionally long kind of feedback that needs wrapping'}, {value: 'b', label: 'Other'}]});
          await pickInto(inputs(d)[0], file('a-very-long-file-name-that-would-push-the-sheet-sideways-if-it-could.log'));
          await settled(d);
          const body = $(d, '.x3fb-body'), sendBtn = d.querySelector('button[type=submit]');
          inside(d, v, 'the dialog');
          expect(d.scrollWidth, 'no sideways scroll').to.be.at.most(d.clientWidth);
          expect(body.scrollWidth).to.be.at.most(body.clientWidth);
          for (const b of d.querySelectorAll('button')) if (b.offsetParent) within(b, d, b.textContent.trim() || 'a button');
          // the message is reachable: scrolled into view, some of it is inside the visible part of the body
          const t = $(d, 'textarea');
          t.scrollIntoView({block: 'nearest'});
          const tr = t.getBoundingClientRect(), br = body.getBoundingClientRect();
          expect(Math.min(tr.bottom, br.bottom, v.vh) - Math.max(tr.top, br.top, 0), 'visible part of the message').to.be.at.least(24);
          // Send and Cancel: on screen (the dialog itself scrolls only when it cannot fit them with a usable body)
          sendBtn.scrollIntoView({block: 'nearest'});
          inside(sendBtn, v, 'Send');
          btn(d, 'Cancel').scrollIntoView({block: 'nearest'});
          inside(btn(d, 'Cancel'), v, 'Cancel');
          if (!text) { // default text: nothing needs scrolling to reach Send, and the body keeps a usable height
            d.scrollTop = 0;
            expect(sendBtn.getBoundingClientRect().bottom).to.be.at.most(d.getBoundingClientRect().bottom + 1);
            expect(body.clientHeight, 'the body keeps some height').to.be.at.least(48);
          }
        } finally { await restore(); }
      });
    }

    it('footer labels never break inside a word: the buttons stack first', async () => {
      try {
        for (const [w, h] of [[320, 640], [390, 844]]) {
          const v = await phone(w, h, {text: '200%'});
          const {d} = await make();
          await settled(d);
          const measured = [...d.querySelectorAll('.x3fb-foot button')].filter(x => x.offsetParent).flatMap(words);
          expect(measured.map(x => x[0]), 'the footer labels were measured').to.include.members(['Cancel', 'Send', 'feedback']);
          for (const [word, lines] of measured) expect(lines, `"${word}" at ${w}`).to.equal(1);
          inside(btn(d, 'Send feedback'), v, 'Send'); inside(btn(d, 'Cancel'), v, 'Cancel');
          drivers.pop().dispose();
        }
      } finally { await restore(); }
    });

    for (const [name, w, h, text, inset] of cases) {
      it(`the toolbar and the previews fit the visible viewport and Done stays reachable: ${name}`, async () => {
        try {
          const v = await phone(w, h, {text, inset});
          const {d} = await make({capture: session()});
          btn(d, 'Capture app view').click();
          const b = bar(), shutter = btn(b, 'Capture'), review = b.querySelector('[aria-controls]');
          for (const n of ['1', '2', '3']) { shutter.click(); expect(await until(() => review.textContent.trim() === n, 3000), `shot ${n}`).to.equal(true); }
          await sleep(60);
          inside(b, v, 'the toolbar');
          for (const x of b.querySelectorAll('[role=toolbar] button')) { inside(x, v, x.textContent.trim() || 'the count'); within(x, b, x.textContent.trim() || 'the count'); }
          review.click(); await sleep(60);
          expect(btn(b, 'Hide previews'), 'no Hide previews: the count toggles them').to.equal(undefined);
          inside(b, v, 'the previews panel');
          inside(btn(b, 'Done'), v, 'Done');
          const pv = $(b, '.x3fb-pv');
          expect(pv.scrollWidth).to.be.at.most(pv.clientWidth + 1);
          for (const x of b.querySelectorAll('.x3fb-tile button, img.x3fb-big')) if (x.offsetParent) within(x, pv, 'a tile');
          review.click();
        } finally { await restore(); }
      });
    }
  });

  describe('the attach row', () => {
    for (const [w, h] of [[1280, 800], [1024, 768], [390, 844], [320, 640]]) {
      it(`${w} wide: three across, or one under another, never two and one; each hint sits under its button`, async () => {
        try {
          await phone(w, h);
          const {d} = await make({capture: session()});
          const cells = [...d.querySelectorAll('.x3fb-opt')].filter(c => c.offsetParent);
          expect(cells).to.have.length(3);
          const rows = new Set(cells.map(c => Math.round(c.getBoundingClientRect().top / 4)));
          expect(rows.size, `rows at ${w}`).to.equal(w >= 900 ? 1 : 3);
          for (const c of cells) {
            const [bt, hint] = [c.querySelector('button').getBoundingClientRect(), c.querySelector('.x3fb-hint')?.getBoundingClientRect()];
            if (hint) { expect(hint.top).to.be.at.least(bt.bottom - 1); expect(Math.abs(hint.left - bt.left)).to.be.at.most(2); }
          }
        } finally { await restore(); }
      });
    }
  });

  describe('files that arrive while a send is in flight', () => {
    it('stay in the persisted draft when the send succeeds, and the thanks says so', async () => {
      let release; const sent = [];
      const {fb, d} = await make({submit: r => new Promise(res => { sent.push(r); release = res; })});
      $(d, 'textarea').value = 'It breaks';
      await pickInto(inputs(d)[0], file('log.txt'));
      await send(d);
      fb.close();
      const r = await fb.addToDraft([await png('shared.png')]);
      expect(r.added).to.equal(1);
      expect(sent[0].attachments.map(a => a.file.name)).to.deep.equal(['log.txt']);
      release(); await sleep(80);
      const left = await stored();
      expect(left.message).to.equal('');
      expect(left.attachments.map(a => a.name)).to.deep.equal(['shared.png']);
      expect([...$(d, '.x3fb-files').children].map(i => i.querySelector('b').textContent)).to.deep.equal(['shared.png']);
      expect($(d, '.x3fb-ok').hidden).to.equal(false);
      expect($(d, '.x3fb-ok .x3fb-note').textContent).to.equal('1 screenshot kept for your next report.');
      btn(d, 'Done').click();
      await until(() => !d.open);
    });

    it('with a toast driver the toast says what was kept', async () => {
      const toasts = []; let release;
      const {fb, d} = await make({toast: {show: m => toasts.push(m)}, submit: () => new Promise(r => { release = r; })});
      $(d, 'textarea').value = 'hi';
      await send(d);
      await fb.addToDraft([file('a.log'), file('b.log')], {kind: 'file'});
      release(); await sleep(80);
      expect(toasts).to.deep.equal(['Thanks, your feedback was sent. 2 attachments kept for your next report.']);
      expect((await stored()).attachments).to.have.length(2);
    });
  });

  describe('announcements and names', () => {
    it('starting a session is announced and the toolbar is described by its instruction; Done says how many screenshots came back', async () => {
      const {d} = await make({capture: session()});
      btn(d, 'Capture app view').click();
      const b = bar(), tb = b.querySelector('[role=toolbar]');
      expect(status()).to.include('Capturing: use the app, then press Capture.');
      expect(document.getElementById(tb.getAttribute('aria-describedby')).textContent).to.equal('Use the app, then press Capture. Done returns to your report.');
      const shutter = btn(b, 'Capture'), review = b.querySelector('[aria-controls]');
      for (const n of ['1', '2']) { shutter.click(); expect(await until(() => review.textContent.trim() === n)).to.equal(true); }
      btn(b, 'Done').click();
      await sleep(30);
      expect($(d, '[role=status]').textContent).to.equal('Back to your report, 2 screenshots attached.');
    });

    it('Done with nothing taken says only that the report is back', async () => {
      const {d} = await make({capture: session()});
      btn(d, 'Capture app view').click();
      btn(bar(), 'Done').click();
      await sleep(30);
      expect($(d, '[role=status]').textContent).to.equal('Back to your report.');
    });

    it('removing an attachment from the form is announced by name', async () => {
      const {d} = await make();
      await pickInto(inputs(d)[0], file('a.log'), file('b.log'));
      d.querySelector('button[aria-label="Remove a.log"]').click();
      expect($(d, '[role=status]').textContent).to.equal('a.log removed.');
      expect($(d, '.x3fb-files').children).to.have.length(1);
    });
  });

  describe('previews', () => {
    it('each tile carries its own Remove on a corner, at least 40px (44px with a coarse pointer), named for the screenshot', async () => {
      const {d} = await make({capture: session()});
      btn(d, 'Capture app view').click();
      const b = bar(), shutter = btn(b, 'Capture'), review = b.querySelector('[aria-controls]');
      for (const n of ['1', '2']) { shutter.click(); expect(await until(() => review.textContent.trim() === n)).to.equal(true); }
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
        const {d} = await make({capture: session()});
        btn(d, 'Capture app view').click();
        const b = bar(), review = b.querySelector('[aria-controls]');
        btn(b, 'Capture').click(); expect(await until(() => review.textContent.trim() === '1')).to.equal(true);
        review.click(); await sleep(40);
        const g = $(b, '.x3fb-gal').getBoundingClientRect(), br = b.getBoundingClientRect();
        expect(g.width).to.be.at.least(br.width - 2 * 24);
        expect(br.width).to.be.at.least(v.w - 48);
      } finally { await restore(); }
    });
  });

  describe('forced colours', () => {
    it('Send and Capture stay distinguishable from the secondary buttons', async () => {
      try {
        await executeServerCommand('media', {forcedColors: 'active'});
        await sleep(50);
        const {d} = await make({capture: session()});
        const cancel = getComputedStyle(btn(d, 'Cancel')), primary = getComputedStyle(btn(d, 'Send feedback'));
        expect(primary.backgroundColor).to.not.equal(cancel.backgroundColor);
        expect(parseFloat(primary.borderTopWidth)).to.be.at.least(2);
        btn(d, 'Capture app view').click();
        const shutter = getComputedStyle(btn(bar(), 'Capture')), review = getComputedStyle(bar().querySelector('[aria-controls]'));
        expect(shutter.backgroundColor).to.not.equal(review.backgroundColor);
      } finally { await executeServerCommand('media', {forcedColors: 'none'}).catch(() => {}); }
    });
  });
});

describe('@3sln/ui/feedback trial round 3', () => {
  const root = document.documentElement;
  const phone = async (w, h, {text = '', inset = 0} = {}) => {
    await setViewport({width: w, height: h});
    await sleep(150);
    root.style.fontSize = text;
    root.style.setProperty('--x3-keyboard-inset', `${inset}px`);
    root.style.setProperty('--x3-vv-height', `${h - inset}px`);
    return {w, h, vh: h - inset};
  };
  const restore = async () => {
    root.style.fontSize = '';
    root.style.removeProperty('--x3-keyboard-inset');
    root.style.removeProperty('--x3-vv-height');
    await setViewport({width: 800, height: 600});
    await sleep(100);
  };
  const settled = async d => { await Promise.all(d.getAnimations({subtree: true}).map(a => a.finished.catch(() => {}))); await sleep(30); };
  const shoots = async (b, n) => {
    const shutter = btn(b, 'Capture'), review = b.querySelector('[aria-controls]');
    for (let i = 1; i <= n; i++) { shutter.click(); expect(await until(() => review.textContent.trim() === String(i), 3000), `shot ${i}`).to.equal(true); }
    return review;
  };

  describe('a send never erases what another tab added', () => {
    // "Another tab" is a direct write to the shared IndexedDB draft while this tab's send is in flight.
    const otherTab = async change => { const d = await stored(); await rawDraft({...d, ...change(d), updated: Date.now() + 1}); };
    it('keeps an attachment another tab added, and says so; the sent one goes', async () => {
      let release; const toasts = [];
      const {d} = await make({toast: {show: m => toasts.push(m)}, submit: () => new Promise(r => { release = r; })});
      $(d, 'textarea').value = 'It breaks';
      await pickInto(inputs(d)[0], file('mine.log'));
      await send(d);
      await otherTab(x => ({attachments: [...x.attachments, {id: 'from-tab-b', kind: 'file', file: file('theirs.log'), name: 'theirs.log', src: 'file'}]}));
      release(); await sleep(150);
      const left = await stored();
      expect(left.attachments.map(a => a.name)).to.deep.equal(['theirs.log']);
      expect(left.message).to.equal('');
      expect(toasts).to.deep.equal(['Thanks, your feedback was sent. 1 attachment kept for your next report.']);
      expect([...$(d, '.x3fb-files').children].map(i => i.querySelector('b').textContent)).to.deep.equal(['theirs.log']);
    });

    it('keeps text another tab typed after the submit', async () => {
      let release;
      const {d} = await make({toast: {show() {}}, submit: () => new Promise(r => { release = r; })});
      $(d, 'textarea').value = 'It breaks';
      await send(d);
      await otherTab(() => ({message: 'It breaks, and also this'}));
      release(); await sleep(150);
      expect((await stored()).message).to.equal('It breaks, and also this');
      expect($(d, 'textarea').value).to.equal('It breaks, and also this');
    });

    it('an unchanged draft is deleted', async () => {
      const {d} = await make({toast: {show() {}}});
      $(d, 'textarea').value = 'hi';
      await pickInto(inputs(d)[0], file('a.log'));
      await send(d); await sleep(100);
      expect(await stored()).to.equal(null);
    });
  });

  describe('focus after a capture session', () => {
    for (const how of ['Escape', 'Cancel', 'Send']) {
      it(`${how} returns focus to the element that opened the form`, async () => {
        const opener = document.body.appendChild(document.createElement('button'));
        opener.textContent = 'Report a problem';
        try {
          opener.focus();
          const fb = installFeedbackOnce({capture: session(), toast: {show() {}}}, []);
          drivers.push(fb);
          await fb.open();
          const d = fb.dialog;
          $(d, 'textarea').value = 'hi';
          btn(d, 'Capture app view').click();
          await shoots(bar(), 1);
          btn(bar(), 'Done').click();
          await sleep(60);
          expect(d.open).to.equal(true);
          if (how === 'Escape') d.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true, cancelable: true}));
          else if (how === 'Cancel') btn(d, 'Cancel').click();
          else await send(d);
          await sleep(120);
          expect(d.open).to.equal(false);
          expect(document.activeElement).to.equal(opener);
        } finally { opener.remove(); }
      });
    }

    it('an opener from an earlier opening is not reused when nothing had focus', async () => {
      const opener = document.body.appendChild(document.createElement('button'));
      try {
        opener.focus();
        const {fb} = await make({capture: false});
        fb.close(); await sleep(50);
        expect(document.activeElement).to.equal(opener);
        opener.blur();
        await fb.open();
        fb.close(); await sleep(50);
        expect(document.activeElement).to.not.equal(opener);
      } finally { opener.remove(); }
    });
  });

  describe('200% text on a small phone with the keyboard up', () => {
    it('the sheet fills the visible height, Send is on screen without scrolling and the message keeps its label', async () => {
      try {
        const v = await phone(320, 640, {text: '200%', inset: 290});
        const {d} = await make();
        d.dataset.presentation = 'sheet';
        await pickInto(inputs(d)[0], file('a.log'));
        await settled(d);
        const dr = d.getBoundingClientRect();
        expect(dr.height, 'the sheet uses the visible height').to.be.at.least(v.vh * 0.85);
        expect(dr.bottom).to.be.at.most(v.vh + 1);
        d.scrollTop = 0;
        const s = d.querySelector('button[type=submit]'), sr = s.getBoundingClientRect();
        expect(sr.bottom, 'Send inside the sheet').to.be.at.most(dr.bottom + 1);
        expect(sr.top).to.be.at.least(dr.top);
        const hit = document.elementFromPoint(sr.left + sr.width / 2, sr.top + sr.height / 2);
        expect(s.contains(hit), 'Send is what is on top at its centre').to.equal(true);
        const t = $(d, 'textarea'), label = $(d, 'label[for]');
        expect(t.getBoundingClientRect().height, 'the message box is not forced tall').to.be.at.most(150);
        t.scrollIntoView({block: 'nearest'});
        const lr = label.getBoundingClientRect(), tr = t.getBoundingClientRect(), now = d.getBoundingClientRect();
        expect(lr.height).to.be.greaterThan(0);
        expect(lr.top, 'label visible').to.be.at.least(now.top - 1);
        expect(lr.bottom, 'label above the box').to.be.at.most(tr.top + 1);
        expect(lr.bottom).to.be.at.most(sr.top + 1);
        const over = document.elementFromPoint(lr.left + 4, lr.top + lr.height / 2);
        expect(over?.closest('label'), `on top of the label: ${over?.outerHTML.slice(0, 80)} (${JSON.stringify([lr, tr, now])})`).to.equal(label);
      } finally { await restore(); }
    });

    it('Cancel and Send share a row where they fit, at 100% text with the keyboard up', async () => {
      try {
        await phone(390, 844, {inset: 330});
        const {d} = await make();
        d.dataset.presentation = 'sheet';
        await settled(d);
        const [c, s] = [btn(d, 'Cancel'), d.querySelector('button[type=submit]')].map(b => b.getBoundingClientRect());
        expect(Math.abs(c.top - s.top)).to.be.at.most(2);
        expect(s.bottom).to.be.at.most(844 - 330 + 1);
      } finally { await restore(); }
    });

    it('the previews of a landscape phone at 200% show each tile\'s Remove button whole', async () => {
      try {
        const v = await phone(844, 390, {text: '200%'});
        const {d} = await make({capture: session()});
        btn(d, 'Capture app view').click();
        const b = bar(), review = await shoots(b, 3);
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
  });

  describe('the grouped limit message', () => {
    it('names every reason for one pick, once', async () => {
      const {d} = await make({maxFiles: 3, maxFileBytes: 1024});
      await pickInto(inputs(d)[0], file('a'), file('b'));
      const err = $(d, '.x3fb-files').previousElementSibling, writes = [];
      new MutationObserver(rs => rs.forEach(r => r.addedNodes.forEach(n => writes.push(n.data)))).observe(err, {childList: true});
      await pickInto(inputs(d)[0], file('c'), file('big.mov', 'text/plain', 4096), file('d.png'), file('e.png'));
      await sleep(30);
      expect(err.textContent).to.equal('Too large: big.mov. Over the 3-file limit: d.png, e.png.');
      expect(writes.filter(Boolean)).to.deep.equal(['Too large: big.mov. Over the 3-file limit: d.png, e.png.']);
    });

    it('several oversize files are listed together', async () => {
      const {d} = await make({maxFileBytes: 1024});
      await pickInto(inputs(d)[0], file('x', 'text/plain', 4096), file('y', 'text/plain', 4096));
      expect($(d, '.x3fb-files').previousElementSibling.textContent).to.equal('Too large: x, y.');
    });
  });

  describe('"Draft saved." and the opening form', () => {
    it('is dismissed when the form reopens', async () => {
      let gone = 0;
      const {fb, d} = await make({toast: {show: () => () => { gone++; }}});
      $(d, 'textarea').value = 'hi';
      fb.close(); await sleep(80);
      expect(gone).to.equal(0);
      await fb.open();
      expect(gone).to.equal(1);
    });
  });

  describe('announcements', () => {
    it('one announcement per snapshot', async () => {
      const {d} = await make({capture: session()});
      btn(d, 'Capture app view').click();
      const b = bar(), said = [];
      new MutationObserver(rs => rs.forEach(r => { if (r.target.getAttribute?.('role') === 'status') r.addedNodes.forEach(n => n.data && said.push(n.data)); })).observe(document.body, {childList: true, subtree: true});
      await shoots(b, 1);
      await sleep(80);
      expect(said).to.deep.equal(['Screenshot 1 added.']);
      btn(b, 'Done').click();
    });
  });

  describe('Done and Discard draft are buttons', () => {
    it('Done in the toolbar and Discard draft use the secondary button style', async () => {
      const {d} = await make({capture: session()});
      $(d, 'textarea').value = 'hi'; $(d, 'textarea').dispatchEvent(new Event('input'));
      expect(btn(d, 'Discard draft').classList.contains('x3-secondary')).to.equal(true);
      btn(d, 'Capture app view').click();
      const done = btn(bar(), 'Done');
      expect(done.classList.contains('x3-secondary')).to.equal(true);
      done.click();
    });
    it('at 320 wide the toolbar buttons fill their rows: none floats alone and narrow', async () => {
      try {
        const v = await phone(320, 640);
        const {d} = await make({capture: session()});
        btn(d, 'Capture app view').click();
        const b = bar();
        await shoots(b, 1);
        const rects = [...b.querySelectorAll('[role=toolbar] button')].map(x => x.getBoundingClientRect());
        const rows = [...new Set(rects.map(r => Math.round(r.top)))];
        for (const row of rows) {
          const on = rects.filter(r => Math.round(r.top) === row);
          if (on.length === 1) expect(on[0].width, 'a button alone on its row spans it').to.be.at.least(v.w * 0.6);
        }
        btn(b, 'Done').click();
      } finally { await restore(); }
    });
  });
  describe('verify leftovers', () => {
    it('landscape 200% text with a coarse pointer: Remove stays inside its compact row and off the toolbar', async () => {
      try {
        await phone(844, 390, {text: '200%'});
        root.style.setProperty('--x3-hit', '2.75rem'); // what pointer:coarse sets: 88px at 200% text
        const {d} = await make({capture: session()});
        btn(d, 'Capture app view').click();
        const b = bar(), review = await shoots(b, 3);
        review.click(); await sleep(60);
        const tiles = [...b.querySelectorAll('.x3fb-tile')];
        expect(tiles).to.have.length(3);
        for (const tile of tiles) {
          const t = tile.getBoundingClientRect(), r = tile.querySelector('.x3fb-rm').getBoundingClientRect();
          expect(r.height, 'a usable target').to.be.at.least(39.5);
          expect(r.width, 'a usable target').to.be.at.least(39.5);
          expect(r.top, 'inside the row (top)').to.be.at.least(t.top - 1);
          expect(r.bottom, 'inside the row (bottom)').to.be.at.most(t.bottom + 1);
          expect(r.right, 'inside the row (end)').to.be.at.most(t.right + 1);
        }
        btn(b, 'Done').click();
      } finally { root.style.removeProperty('--x3-hit'); await restore(); }
    });

    it('at 320 and 100% text, Capture and Done share a row: the count is what wraps', async () => {
      try {
        await phone(300, 640); // too narrow for all three
        const {d} = await make({capture: session()});
        btn(d, 'Capture app view').click();
        const b = bar();
        await shoots(b, 1);
        const cap = btn(b, 'Capture').getBoundingClientRect(), done = btn(b, 'Done').getBoundingClientRect();
        expect(Math.abs(cap.top - done.top), 'Capture and Done on one row').to.be.below(2);
        // the arrow keys follow the screen order
        btn(b, 'Capture').focus();
        const seen = [];
        for (let i = 0; i < 2; i++) { await sendKeys({press: 'ArrowRight'}); seen.push(document.activeElement.closest('button').textContent.trim()); }
        expect(seen).to.deep.equal(['Done', '1']);
        btn(b, 'Done').click();
      } finally { await restore(); }
    });

    it('the grip bar is centred on the sheet, tall and short', async () => {
      try {
        for (const [w, h] of [[390, 844], [320, 350]]) {
          await phone(w, h);
          const {d} = await make();
          await settled(d);
          const grip = $(d, '.x3-grip'), g = grip.getBoundingClientRect(), r = d.getBoundingClientRect();
          expect(Math.abs((g.left + g.right) / 2 - (r.left + r.right) / 2), `the grip is centred at ${w}x${h}`).to.be.below(1);
        }
      } finally { await restore(); }
    });

    it('at 320 with the keyboard up the sheet and its grip do not scroll sideways', async () => {
      try {
        const v = await phone(320, 350); // the keyboard up: a short viewport
        const {d} = await make();
        await settled(d);
        const grip = $(d, '.x3-grip');
        expect(grip, 'the sheet has a grip').to.exist;
        expect(d.scrollWidth, 'no sideways scroll').to.be.at.most(d.clientWidth);
        const g = grip.getBoundingClientRect(), r = d.getBoundingClientRect();
        expect(g.right).to.be.at.most(r.right + 0.5); expect(g.left).to.be.at.least(r.left - 0.5);
        expect(r.right).to.be.at.most(v.w + 0.5);
      } finally { await restore(); }
    });
  });

  describe('the capture toolbar is always on top', () => {
    const mkEl = html => { const t = document.createElement('div'); t.innerHTML = html; const e = t.firstElementChild; document.body.append(e); return e; };
    const host = b => b.closest('[data-x3-top]');
    const topmost = b => { const r = b.getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + 8); return !!e && b.contains(e); };
    const cleanup = [];
    afterEach(() => { for (const f of cleanup.splice(0)) try { f(); } catch { /* gone */ } });
    const begin = async o => {
      const s = session(o), {fb, d} = await make({capture: s});
      btn(d, 'Capture app view').click();
      expect(await until(() => bar()?.isConnected && host(bar())?.matches(':popover-open'))).to.equal(true);
      return {s, fb, d, b: bar()};
    };
    const modal = () => { const m = mkEl('<dialog style="inline-size:90vw;block-size:80vh"><p>app dialog</p><button id="appbtn">ok</button></dialog>'); m.showModal(); cleanup.push(() => { m.close(); m.remove(); }); return m; };

    it('a modal dialog: the toolbar lives inside it, is clickable, and comes back to the body when it closes', async () => {
      const {b} = await begin();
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
      const {b} = await begin();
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
      m.remove(); // gone with the overlay inside it
      expect(await until(() => host(b).parentNode === document.body && host(b).matches(':popover-open'))).to.equal(true);
      expect(gal.hidden).to.equal(false);
      btn(b, 'Done').click();
    });

    it('Escape on the toolbar inside a modal ends the session and never closes the app dialog; the form opens there', async () => {
      const {d, b} = await begin();
      const m = modal();
      expect(await until(() => host(b).parentNode === m)).to.equal(true);
      btn(b, 'Capture').focus();
      await sendKeys({press: 'Escape'});
      expect(m.open, 'the app dialog stays').to.equal(true);
      expect(b.isConnected).to.equal(false);
      expect(d.open).to.equal(true);
      expect(d.parentNode).to.equal(m);
      d.close(''); m.close(); m.remove();
    });

    it('the shortcut moves focus to the toolbar inside a modal', async () => {
      const {fb, b} = await begin();
      const m = modal();
      expect(await until(() => host(b).parentNode === m)).to.equal(true);
      m.querySelector('#appbtn').focus();
      await fb.open();
      expect(document.activeElement).to.equal(btn(b, 'Capture'));
      btn(b, 'Done').click();
      m.close(); m.remove();
    });

    it('Done inside a modal returns to the form with the draft', async () => {
      const {d, b} = await begin();
      const m = modal();
      expect(await until(() => host(b).parentNode === m)).to.equal(true);
      btn(b, 'Done').click();
      expect(b.isConnected).to.equal(false);
      expect(host(b)?.isConnected ?? false).to.equal(false);
      expect(d.open).to.equal(true);
      d.close(''); m.close(); m.remove();
    });

    it('a snapshot hides the toolbar wherever it is hosted, and the app dialog stays visible', async () => {
      const gate = {}; const hold = new Promise(r => { gate.go = r; });
      const {s, b} = await begin({hold});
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
