// <x3-audiobook>: a real <audio> over generated WAV files, real clicks, its own buttons, menus, downloads, errors, RTL.
import {expect} from 'chai';
import {executeServerCommand} from '@web/test-runner-commands';
import {install} from '../../src/core/install.js';
import {install as installBook} from '../../src/compositions/audiobook/index.js';
import {createDownloads} from '@3sln/audiobook';

const ui = install(document);
const driver = installBook(ui);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 3000) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(20); return !!fn(); };
const click = async el => { const r = el.getBoundingClientRect(); await executeServerCommand('mouse', {type: 'click', x: r.left + r.width / 2, y: r.top + r.height / 2}); await sleep(30); };

const wav = (seconds, hz) => {
  const rate = 8000, n = Math.round(seconds * rate), b = new DataView(new ArrayBuffer(44 + n));
  const put = (o, t) => [...t].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
  put(0, 'RIFF'); b.setUint32(4, 36 + n, true); put(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true);
  b.setUint32(24, rate, true); b.setUint32(28, rate, true); b.setUint16(32, 1, true); b.setUint16(34, 8, true); put(36, 'data'); b.setUint32(40, n, true);
  for (let i = 0; i < n; i++) b.setUint8(44 + i, 128 + Math.round(6 * Math.sin((2 * Math.PI * hz * i) / rate)));
  return new Blob([b], {type: 'audio/wav'});
};
const blobs = [wav(20, 220), wav(10, 330), wav(10, 440)];
const urls = blobs.map(b => URL.createObjectURL(b));
const book = (o = {}) => ({
  id: 'tones', title: 'Three Tones', author: 'The Tester',
  files: [
    {url: urls[0], duration: 20, size: blobs[0].size, chapters: [{title: 'Low', start: 0}, {title: 'Low, held', start: 10}]},
    {url: urls[1], duration: 10, size: blobs[1].size, title: 'Middle'},
    {url: urls[2], duration: 10, size: blobs[2].size, title: 'High'},
  ],
  ...o,
});

/** A downloads double: a state cell over records the test sets. */
function fakeDownloads() {
  const fns = new Set(), calls = [];
  let map = new Map();
  return {
    calls, supported: true,
    state: {onDirty: f => (fns.add(f), () => fns.delete(f)), getValue: () => map, hasValue: () => true},
    set(r) { map = new Map(map).set(r.id, r); fns.forEach(f => f()); },
    get: id => map.get(id) ?? null,
    add: async b => calls.push(['add', b.id]), cancel: id => calls.push(['cancel', id]), remove: async id => calls.push(['remove', id]),
    blobFor: async () => null,
  };
}

let host;
afterEach(async () => {
  for (const p of document.querySelectorAll('x3-audiobook')) p.player.pause();
  host?.remove(); host = null;
  await sleep(10);
});
const mount = async ({dir = 'ltr', shadow = false, b = book(), lang} = {}) => {
  host = document.createElement('div');
  host.dir = dir;
  if (lang) host.lang = lang;
  host.style.cssText = 'position:fixed;left:20px;top:20px;width:420px';
  let root = host;
  document.body.append(host);
  if (shadow) { root = host.attachShadow({mode: 'open'}); root.adoptedStyleSheets = ui.css.shadow; }
  const el = document.createElement('x3-audiobook');
  root.append(el);
  if (b) await el.load(b);
  await sleep(30);
  const $ = s => el.shadowRoot.querySelector(s);
  return {el, $, p: el.player};
};

describe('<x3-audiobook>', () => {
  it('install defines the element once per window and adopts the shared shadow sheets', async () => {
    expect(installBook(ui)).to.equal(driver);
    expect(customElements.get('x3-audiobook')).to.be.a('function');
    const {el} = await mount();
    for (const s of ui.css.shadow) expect(el.shadowRoot.adoptedStyleSheets).to.include(s);
    expect(el.shadowRoot.adoptedStyleSheets).to.include(driver.css.audiobook);
  });

  it('shows the book, the chapter it is in, and the time; the buttons are its own, and it registers no command', async () => {
    const {$, p} = await mount();
    expect($('.title').textContent).to.equal('Three Tones');
    expect($('.author').textContent).to.equal('The Tester');
    expect($('.chapter').hidden).to.equal(false);
    expect($('.chapter span').textContent).to.equal('Low');
    expect($('.at').textContent).to.equal('0:00');
    expect($('.left').textContent).to.equal('0:40 left');
    const label = c => $(`[data-verb="${c}"]`).getAttribute('aria-label');
    expect([label('prev'), label('back'), label('toggle'), label('forwardBig'), label('next')]).to.deep.equal(['Previous chapter', 'Back 10 seconds', 'Play', 'Forward 30 seconds', 'Next chapter']);
    expect($('x3-player-scrubber').transport).to.equal(p);
    expect(ui.commands.list({all: true}).filter(c => c.name.startsWith('player.')), 'no player.* commands').to.deep.equal([]);
    expect($('[data-verb="toggle"] x3-icon').getAttribute('key')).to.equal('play');
  });

  it('plays a real file on a click, and crosses into the next file by chapter', async () => {
    const {$, p} = await mount();
    await click($('[data-verb="toggle"]'));
    expect(await until(() => p.playing.getValue()), 'playing').to.equal(true);
    expect(await until(() => $('[data-verb="toggle"]').getAttribute('aria-label') === 'Pause')).to.equal(true);
    await click($('[data-verb="next"]'));
    expect(await until(() => p.chapter.getValue()?.title === 'Low, held')).to.equal(true);
    await click($('[data-verb="next"]'));
    expect(await until(() => p.chapter.getValue()?.title === 'Middle')).to.equal(true);
    expect(await until(() => $('.chapter span').textContent === 'Middle')).to.equal(true);
    expect(await until(() => p.playing.getValue() && p.position.getValue() >= 20), 'still playing, in book time').to.equal(true);
    await click($('[data-verb="back"]'));
    expect(await until(() => p.position.getValue() < 20)).to.equal(true);
    expect(p.chapter.getValue().title).to.equal('Low, held');
  });

  it('the chapter label opens the chapters as one-of-several items; picking one goes there', async () => {
    const {$, p} = await mount();
    await click($('.chapter'));
    const menu = $('#chapters');
    expect(await until(() => menu.matches(':popover-open'))).to.equal(true);
    const items = [...menu.querySelectorAll('[role=menuitemradio]')];
    expect(items.map(b => b.textContent)).to.deep.equal(['Low', 'Low, held', 'Middle', 'High']);
    expect(items.map(b => b.getAttribute('aria-checked'))).to.deep.equal(['true', 'false', 'false', 'false']);
    await click(items[3]);
    expect(await until(() => p.chapter.getValue()?.title === 'High')).to.equal(true);
    expect(p.position.getValue()).to.equal(30);
  });

  it('the speed is a menu, and the person\'s speed is remembered for the next player', async () => {
    const {$, p} = await mount();
    expect($('.rate').textContent).to.equal('1×');
    await click($('.rate'));
    const items = [...$('#rates').querySelectorAll('[role=menuitemradio]')];
    expect(items.map(b => b.textContent)).to.deep.equal(['0.8×', '1×', '1.25×', '1.5×', '2×']);
    await click(items[3]);
    expect(p.rate.getValue()).to.equal(1.5);
    expect(await until(() => $('.rate').textContent === '1.5×')).to.equal(true);
    expect(await until(() => ui.prefs.cell('audiobook.rate').getValue() === 1.5)).to.equal(true);
    host.remove();
    const again = await mount();
    expect(again.p.rate.getValue()).to.equal(1.5);
    await ui.prefs.reset('audiobook.rate');
  });

  it('the sleep timer: a menu of choices; once set the button is pressed and counts down', async () => {
    const {$, p} = await mount();
    expect($('.sleep').getAttribute('aria-pressed')).to.equal('false');
    await click($('.sleep'));
    const items = [...$('#sleep').querySelectorAll('[role=menuitemradio]')];
    expect(items.map(b => b.textContent)).to.deep.equal(['Off', '15 minutes', '30 minutes', 'End of chapter']);
    await click(items[1]);
    expect(p.sleep.getValue()).to.equal('15');
    expect(await until(() => $('.sleep').getAttribute('aria-pressed') === 'true')).to.equal(true);
    expect($('.sleep').textContent).to.equal('15:00');
    expect($('.sleep').getAttribute('aria-label')).to.equal('Sleep timer: 15:00');
    p.setSleep('off');
  });

  it('download: one quiet button through every state', async () => {
    const {el, $} = await mount();
    const btn = () => $('.dl');
    expect(btn().hidden, 'no downloads store: no button').to.equal(true);
    const d = fakeDownloads();
    el.downloads = d;
    await sleep(10);
    expect(btn().hidden).to.equal(false);
    expect(btn().getAttribute('aria-label')).to.equal('Download');
    await click(btn());
    expect(d.calls).to.deep.equal([['add', 'tones']]);
    d.set({id: 'tones', status: 'downloading', total: 100, received: 40});
    await sleep(10);
    expect(btn().getAttribute('aria-label')).to.equal('Cancel download');
    expect(btn().textContent).to.equal('40%');
    expect(btn().getAttribute('aria-description')).to.equal('Downloading 40%');
    await click(btn());
    expect(d.calls.at(-1)).to.deep.equal(['cancel', 'tones']);
    d.set({id: 'tones', status: 'paused', total: 100, received: 40});
    await sleep(10);
    expect(btn().getAttribute('aria-label')).to.equal('Resume download');
    d.set({id: 'tones', status: 'done', total: 100, received: 100});
    await sleep(10);
    expect(btn().getAttribute('aria-label')).to.equal('On this device');
    await click(btn());
    const menu = $('#dlmenu');
    expect(await until(() => menu.matches(':popover-open'))).to.equal(true);
    await click(menu.querySelector('button'));
    expect(d.calls.at(-1)).to.deep.equal(['remove', 'tones']);
    el.downloads = {...d, supported: false};
    await sleep(10);
    expect(btn().hidden, 'feature detected').to.equal(true);
  });

  it('a downloaded book plays from Cache Storage', async function () {
    if (!globalThis.caches) this.skip();
    const downloads = createDownloads({cacheName: 'x3-test-audiobook', storage: null});
    const {el, $, p} = await mount();
    el.downloads = downloads;
    await sleep(10);
    await click($('.dl'));
    expect(await until(() => downloads.isDone('tones'), 4000), 'downloaded').to.equal(true);
    expect(await until(() => $('.dl').getAttribute('aria-label') === 'On this device')).to.equal(true);
    const blob = await downloads.blobFor('tones', 1);
    expect(blob.size).to.equal(blobs[1].size);
    const real = downloads.blobFor, served = [];
    downloads.blobFor = async (...a) => { const b = await real(...a); served.push([...a, b?.size]); return b; };
    await p.toChapter(3);
    expect(served.at(-1), 'the file came from the device').to.deep.equal(['tones', 2, blobs[2].size]);
    expect(p.status.getValue()).to.equal('ready');
    expect(el.shadowRoot.querySelectorAll('audio'), 'the audio is not in the shadow tree').to.have.length(0);
    await downloads.remove('tones');
  });

  it('a book it cannot play says so and offers Try again', async () => {
    const b = book();
    b.files[0].url = null;
    const {$, p} = await mount({b});
    expect(p.status.getValue()).to.equal('error');
    expect(await until(() => !$('.err').hidden)).to.equal(true);
    expect($('.err span').textContent).to.equal("Can't play this book right now.");
    expect($('.retry').textContent).to.equal('Try again');
  });

  it('recover: a refused URL is replaced through the element\'s recover, and playback carries on', async () => {
    const b = book();
    b.files[0].url = urls[0] + '-expired';
    const asked = [];
    host = document.createElement('div');
    document.body.append(host);
    const el = document.createElement('x3-audiobook');
    el.recover = bk => (asked.push(bk.id), {...bk, files: bk.files.map((f, i) => ({...f, url: urls[i]}))});
    host.append(el);
    await el.load(b, {autoplay: true});
    expect(await until(() => asked.length > 0, 8000)).to.equal(true);
    expect(asked[0]).to.equal('tones');
    expect(await until(() => el.player.status.getValue() === 'ready' && el.player.playing.getValue() && el.player.position.getValue() > 0, 8000)).to.equal(true);
  });

  it('progress events on pause; a move keeps playing, a removal pauses', async () => {
    const {el, $, p} = await mount();
    const got = [];
    document.addEventListener('x3-audiobook-progress', e => got.push(e.detail), {once: true});
    await click($('[data-verb="toggle"]'));
    expect(await until(() => p.playing.getValue())).to.equal(true);
    await click($('[data-verb="toggle"]'));
    expect(await until(() => got.length === 1)).to.equal(true);
    expect(got[0].id).to.equal('tones');
    expect(got[0].finished).to.equal(false);
    await click($('[data-verb="toggle"]'));
    expect(await until(() => p.playing.getValue())).to.equal(true);
    const other = document.createElement('div');
    host.append(other);
    other.append(el); // a move
    await sleep(50);
    expect(p.playing.getValue(), 'still playing after a move').to.equal(true);
    el.remove();
    expect(await until(() => !p.playing.getValue())).to.equal(true);
  });

  it('works inside a shadow root and in RTL, with the transport row left to right', async () => {
    const {$, p} = await mount({dir: 'rtl', shadow: true});
    const order = [...$('.transport').children].map(b => b.dataset.verb);
    const xs = [...$('.transport').children].map(b => b.getBoundingClientRect().left);
    expect(order).to.deep.equal(['prev', 'back', 'toggle', 'forwardBig', 'next']);
    expect(xs).to.deep.equal([...xs].sort((a, b) => a - b), 'previous on the left in RTL too');
    expect(getComputedStyle($('.times')).direction).to.equal('ltr');
    await click($('[data-verb="toggle"]'));
    expect(await until(() => p.playing.getValue())).to.equal(true);
  });

  it('two players on one page: each one\'s buttons drive only its own book', async () => {
    const a = await mount();
    const second = document.createElement('x3-audiobook');
    host.append(second);
    await second.load(book({id: 'second'}));
    await sleep(30);
    const $b = sel => second.shadowRoot.querySelector(sel);
    await click($b('[data-verb="toggle"]'));
    expect(await until(() => second.player.playing.getValue()), 'the second player plays').to.equal(true);
    expect(a.p.playing.getValue(), 'the first does not').to.equal(false);
    expect(await until(() => $b('[data-verb="toggle"]').getAttribute('aria-label') === 'Pause')).to.equal(true);
    expect(a.$('[data-verb="toggle"]').getAttribute('aria-label'), 'each button shows its own player').to.equal('Play');
    await click(a.$('[data-verb="forwardBig"]'));
    expect(await until(() => a.p.position.getValue() >= 29)).to.equal(true);
    expect(second.player.position.getValue(), 'the skip moved only the first').to.be.below(10);
    second.player.pause();
    expect(ui.commands.list({all: true}).filter(c => c.name.startsWith('player.'))).to.deep.equal([]);
  });

  it('the OS media session is opt-in: `media-session` claims it, its removal releases it', async () => {
    const ms = navigator.mediaSession;
    if (!ms || !window.MediaMetadata) return;
    const {el} = await mount();
    expect(ms.metadata, 'no claim by default').to.equal(null);
    el.mediaSession = true;
    expect(el.hasAttribute('media-session')).to.equal(true);
    expect(ms.metadata?.title).to.equal('Three Tones');
    el.mediaSession = false;
    expect(ms.metadata).to.equal(null);
  });

  it('speaks the page\'s language', async () => {
    const {$} = await mount({lang: 'de'});
    await ui.i18n.ready();
    expect(await until(() => $('.chapter').getAttribute('aria-label') === 'Low, Kapitel')).to.equal(true);
    expect($('.left').textContent).to.equal('Noch 0:40');
  });
});
