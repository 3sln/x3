// @3sln/x3/install-app: the state from the browser's event and the platform, the card and its dismissal, the command, the
// steps dialog and its drawing. Each case has a page of its own in an iframe. Chromium and Firefox (the event is synthetic).
import {expect} from 'chai';
import {install} from '../../src/core/install.js';
import {install as installApp, STEPS} from '../../src/compositions/install-app/index.js';
import {picture} from '../../src/compositions/install-app/view.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 2500) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(15); return !!fn(); };
const made = [];
afterEach(() => { for (const f of made.splice(0).reverse()) f(); });

async function page({options = {}, head = '', early} = {}) {
  const fr = document.createElement('iframe');
  fr.style.cssText = 'position:fixed;left:0;top:0;border:0;inline-size:390px;block-size:700px;z-index:99999;background:#fff';
  fr.srcdoc = `<!doctype html><html lang="en"><head><title>Tally page</title>${head}</head><body><div id="at"></div>`;
  const loaded = new Promise(r => fr.addEventListener('load', r, {once: true}));
  document.body.append(fr);
  await loaded;
  const doc = fr.contentDocument, win = fr.contentWindow;
  if (early) win.x3InstallPrompt = early;
  const ui = install(doc, {app: 'install-test'}), d = installApp(ui, {platform: null, name: 'Tally', ...options});
  made.push(() => { d.dispose(); win.localStorage.clear(); ui.dispose(); fr.remove(); });
  const event = outcome => { const e = new win.Event('beforeinstallprompt', {cancelable: true}); e.count = 0; e.prompt = async () => { e.count++; }; e.userChoice = Promise.resolve({outcome}); win.dispatchEvent(e); return e; };
  return {doc, win, ui, d, event, at: doc.querySelector('#at'), $: s => doc.querySelector(s), $$: s => [...doc.querySelectorAll(s)]};
}
const btn = (p, text) => p.$$('button').find(b => b.textContent === text);

describe('install offer: with the browser\'s own dialog', () => {
  it('ready on the event; the card opens the dialog once; a refusal waits for a new event; accepting ends it', async () => {
    const p = await page({options: {reasons: ['Works offline']}});
    expect([p.d.state.getValue(), p.ui.commands.has('app.install')]).to.deep.equal(['unavailable', false]);
    p.d.card(p.at);
    await sleep(30);
    expect(p.at.childElementCount, 'nothing to offer').to.equal(0);
    const e = p.event('dismissed');
    expect(e.defaultPrevented).to.equal(true);
    expect([p.d.state.getValue(), p.ui.commands.has('app.install')]).to.deep.equal(['ready', true]);
    expect(await until(() => btn(p, 'Install'))).to.equal(true);
    expect(p.at.textContent).to.include('Install Tally').and.include('Works offline');
    btn(p, 'Install').click();
    expect(await until(() => p.d.state.getValue() === 'unavailable')).to.equal(true);
    expect(e.count).to.equal(1);
    expect(await until(() => !p.at.childElementCount)).to.equal(true);
    p.event('accepted');
    expect(await until(() => p.at.childElementCount), 'a new event brings it back').to.equal(true);
    expect(await p.d.show()).to.equal('accepted');
    expect(p.d.state.getValue()).to.equal('installed');
    expect(await until(() => !p.at.childElementCount)).to.equal(true);
    expect(await p.d.show()).to.equal('unavailable');
  });

  it('an event kept by the page\'s head counts', async () => {
    const p = await page({early: {prompt: async () => {}, userChoice: Promise.resolve({outcome: 'accepted'})}});
    expect(p.d.state.getValue()).to.equal('ready');
  });

  it('Not now takes the card away for good; the command stays', async () => {
    const p = await page();
    p.event('dismissed');
    p.d.card(p.at);
    await until(() => btn(p, 'Not now'));
    btn(p, 'Not now').click();
    expect(await until(() => !p.at.childElementCount)).to.equal(true);
    p.d.card(p.at);
    await sleep(60);
    expect(p.at.childElementCount).to.equal(0);
    expect(p.ui.commands.has('app.install')).to.equal(true);
  });
});

describe('install offer: asked in a sheet after an action', () => {
  it('Show me how turns the same sheet into the steps; it asks once, ever; the command stays', async () => {
    const p = await page({options: {platform: 'ios-safari', reasons: ['Works offline']}});
    const got = p.d.offer(), seen = text => { const b = btn(p, text); return !!b && b.getBoundingClientRect().width > 0; };
    expect(await until(() => p.$('dialog[open]'))).to.equal(true);
    const dlg = p.$('dialog');
    expect(dlg.dataset.presentation).to.equal('sheet');
    expect([seen('Not now'), seen('Show me how'), seen('Close'), seen('Tap Share')]).to.deep.equal([true, true, false, false]);
    expect(dlg.textContent).to.include('Works offline');
    btn(p, 'Show me how').click();
    expect(p.$('dialog'), 'the same sheet').to.equal(dlg);
    expect([dlg.open, seen('Not now'), seen('Show me how'), seen('Close'), seen('Tap Share')]).to.deep.equal([true, false, false, true, true]);
    expect(p.doc.activeElement).to.equal(p.$('dialog h2'));
    btn(p, 'Close').click();
    expect(await got).to.equal('shown');
    expect(await p.d.offer(), 'once').to.equal('unavailable');
    expect(p.ui.commands.has('app.install')).to.equal(true);
  });

  it('Install opens the browser\'s dialog; Not now and Escape dismiss; nothing shows over another modal or with nothing to offer', async () => {
    const p = await page();
    expect(await p.d.offer()).to.equal('unavailable');
    const e = p.event('accepted'), other = p.doc.createElement('dialog');
    p.doc.body.append(other);
    other.showModal();
    expect(await p.d.offer(), 'under a modal').to.equal('unavailable');
    other.close();
    const got = p.d.offer();
    await until(() => p.$('dialog.x3-install-steps[open]'));
    btn(p, 'Install').click();
    expect(await got).to.equal('accepted');
    expect([e.count, p.d.state.getValue()]).to.deep.equal([1, 'installed']);
    p.win.localStorage.clear(); // the pages share it
    const q = await page({options: {platform: 'mac-safari'}}), no = q.d.offer();
    await until(() => q.$('dialog[open]'));
    btn(q, 'Not now').click();
    expect(await no).to.equal('dismissed');
  });
});

describe('install offer: by hand', () => {
  it('the steps open in a dialog; a press on a step shows it in the drawing; Close resolves', async () => {
    const p = await page({options: {platform: 'ios-safari', note: 'Make a backup first.'}});
    expect(p.d.state.getValue()).to.equal('manual');
    expect(p.d.steps).to.deep.equal(['menu', 'share', 'home', 'add']);
    const shown = p.d.show();
    expect(await until(() => p.$('dialog[open]'))).to.equal(true);
    const rows = p.$$('dialog li button');
    expect(rows.map(b => b.textContent)).to.deep.equal(['Tap the menu button', 'Tap Share', 'Scroll down and tap “Add to Home Screen”', 'Tap Add']);
    expect(p.$('dialog').textContent).to.include('Make a backup first.');
    expect(rows[0].getAttribute('aria-current')).to.equal('step');
    rows[2].click();
    expect(rows.map(b => b.hasAttribute('aria-current'))).to.deep.equal([false, false, true, false]);
    const on = p.$$('dialog [data-at].on');
    expect(on.length).to.equal(2); // the page behind, and the share sheet
    expect(on.every(g => g.dataset.at.split(' ').includes('2'))).to.equal(true);
    btn(p, 'Close').click();
    expect(await shown).to.equal('shown');
    expect(await until(() => !p.$('dialog'))).to.equal(true);
  });

  it('every platform has a picture for each of its steps and the end', () => {
    for (const [id, steps] of Object.entries(STEPS)) {
      const box = document.createElement('div');
      box.innerHTML = picture(id);
      for (let i = 0; i <= steps.length; i++) expect([...box.querySelectorAll('[data-at]')].filter(g => g.dataset.at.split(' ').includes(String(i))).length, `${id} ${i}`).to.be.above(i < steps.length ? 1 : 0);
      expect(box.innerHTML).to.not.match(/NaN|undefined/);
    }
  });
});

describe('install offer: what comes first, and the quiet card', () => {
  it('where the installed app starts empty, `before` stands alone until it is done; then the steps', async () => {
    let ran = 0;
    const before = {text: 'Save a copy first.', label: 'Save a copy', run: async () => ++ran > 1};
    const p = await page({options: {platform: 'ios-safari', before, aliases: ['offline']}}), seen = text => { const b = btn(p, text); return !!b && b.getBoundingClientRect().width > 0; };
    expect(p.d.apart).to.equal(true);
    expect([p.ui.commands.get('app.install').aliases, p.ui.commands.get('app.install').group]).to.deep.equal([['offline'], 'App']);
    p.d.offer();
    await until(() => p.$('dialog[open]'));
    btn(p, 'Show me how').click();
    expect([seen('Save a copy'), seen('Tap Share'), seen('Not now')]).to.deep.equal([true, false, true]);
    btn(p, 'Save a copy').click();
    await sleep(20);
    expect([ran, seen('Tap Share')], 'run() said false').to.deep.equal([1, false]);
    btn(p, 'Save a copy').click();
    expect(await until(() => seen('Tap Share'))).to.equal(true);
    expect([seen('Save a copy'), seen('Close')]).to.deep.equal([false, true]);
    btn(p, 'Close').click();
    const q = await page({options: {platform: 'android-firefox', before}});
    q.d.show();
    await until(() => q.$('dialog[open]'));
    expect([q.d.apart, q.$('dialog svg').getBoundingClientRect().height > 0], 'it shares the browser\'s storage: straight to the steps').to.deep.equal([false, true]);
  });
  it('the quiet card is one line and two buttons, with no picture and no ground', async () => {
    const p = await page({options: {platform: 'ios-safari', reasons: ['Works offline', 'Opens like any other app']}});
    p.d.card(p.at, {quiet: true});
    await until(() => btn(p, 'Not now'));
    const c = p.$('.x3-install');
    expect(c.querySelector('p').textContent).to.equal('Works offline · Opens like any other app');
    expect([c.querySelectorAll('img,ul').length, p.win.getComputedStyle(c).backgroundColor]).to.deep.equal([0, 'rgba(0, 0, 0, 0)']);
  });
  it('the pictures have no style attribute, which a strict content policy refuses', () => {
    for (const id of Object.keys(STEPS)) expect(picture(id)).to.not.include('style=');
  });
});
