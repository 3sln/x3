import {expect} from 'chai';
import {sendKeys} from '@web/test-runner-commands';
import {install} from '../../src/core/install.js';
import {i18n} from '../../src/core/i18n.js';
import {digest} from '../../src/core/confirm.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const frames = (n = 3) => new Promise(r => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); });
const until = async (fn, ms = 2000) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(15); return fn(); };

const ui = install(document);
const KEY = id => `x3ui:v1:app:${ui.app}:preferences:ack.${id}`;
const stored = id => JSON.parse(localStorage.getItem(KEY(id)) ?? 'null');
const open = () => document.querySelector('dialog[open]');
const prompt = async () => { await until(open); await frames(); return open(); };
const buttons = d => [...d.querySelectorAll('button:not(.x3-grip)')];
const yes = d => buttons(d).at(-1), no = d => buttons(d)[0];
let n = 0;
const fresh = () => `test.${Date.now()}.${++n}`;
const events = [];
const onAck = e => events.push(e);
const ABC = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'; // SHA-256 of "abc"

beforeEach(() => { events.length = 0; document.addEventListener('x3ui-acknowledge', onAck); });
afterEach(async () => {
  document.removeEventListener('x3ui-acknowledge', onAck);
  while (open()) { open().close(''); await sleep(10); }
  document.documentElement.removeAttribute('lang');
  for (const k of Object.keys(localStorage)) if (k.includes(':preferences:ack.test.')) localStorage.removeItem(k);
});

describe('ui.acknowledge', () => {
  it('asks the first time; accepting resolves true, stores the version and hash and fires the event', async () => {
    const id = fresh(), decided = [];
    const p = ui.acknowledge(id, {title: 'Terms', text: 'abc', onDecide: d => decided.push(d)});
    const d = await prompt();
    expect(d.querySelector('h2').textContent).to.equal('Terms');
    expect(d.querySelector('p').textContent).to.equal('abc');
    expect(d.getAttribute('aria-describedby')).to.be.ok;
    expect(yes(d).textContent).to.equal('Agree');
    expect(no(d).textContent).to.equal('Cancel');
    expect(document.activeElement).to.equal(yes(d));
    yes(d).click();
    expect(await p).to.equal(true);
    expect(open()).to.equal(null);
    expect(stored(id)).to.deep.equal({version: 1, hash: ABC});
    expect(events).to.have.length(1);
    const e = events[0];
    expect(e.bubbles && e.composed, 'bubbles and composed').to.equal(true);
    expect(e.target).to.equal(document);
    const {time, ...rest} = e.detail;
    expect(rest).to.deep.equal({id, version: 1, accepted: true, text: 'abc', title: 'Terms', accept: 'Agree', locale: 'en', hash: ABC});
    expect(new Date(time).toISOString()).to.equal(time);
    expect(decided).to.deep.equal([e.detail]);
  });

  it('afterwards resolves true at once, with no UI and no event', async () => {
    const id = fresh();
    const p = ui.acknowledge(id, {text: 'Once.'});
    yes(await prompt()).click();
    expect(await p).to.equal(true);
    events.length = 0;
    expect(await ui.acknowledge(id, {text: 'Once.'})).to.equal(true);
    await frames();
    expect(open()).to.equal(null);
    expect(events).to.have.length(0);
  });

  it('a new version asks again', async () => {
    const id = fresh();
    let p = ui.acknowledge(id, {text: 'v1', version: 1});
    yes(await prompt()).click();
    expect(await p).to.equal(true);
    p = ui.acknowledge(id, {text: 'v2', version: 2});
    const d = await prompt();
    expect(d.querySelector('p').textContent).to.equal('v2');
    yes(d).click();
    expect(await p).to.equal(true);
    expect(stored(id).version).to.equal(2);
    expect(await ui.acknowledge(id, {text: 'v2', version: 2})).to.equal(true);
  });

  it('declining or dismissing resolves false, stores nothing, fires the event and asks next time', async () => {
    const id = fresh();
    let p = ui.acknowledge(id, {text: 'Terms.', decline: 'Not now'});
    let d = await prompt();
    expect(no(d).textContent).to.equal('Not now');
    no(d).click();
    expect(await p).to.equal(false);
    expect(stored(id)).to.equal(null);
    expect(events.map(e => e.detail.accepted)).to.deep.equal([false]);
    expect(events[0].detail.text).to.equal('Terms.');
    p = ui.acknowledge(id, {text: 'Terms.'});
    d = await prompt();
    await sendKeys({press: 'Escape'});
    expect(await p).to.equal(false);
    expect(events.map(e => e.detail.accepted)).to.deep.equal([false, false]);
    p = ui.acknowledge(id, {text: 'Terms.'});
    yes(await prompt()).click();
    expect(await p).to.equal(true);
  });

  it('concurrent calls for one id share one prompt', async () => {
    const id = fresh();
    const a = ui.acknowledge(id, {text: 'Shared.'}), b = ui.acknowledge(id, {text: 'Shared.'});
    const d = await prompt();
    await sleep(50);
    expect(document.querySelectorAll('dialog[open]')).to.have.length(1);
    yes(d).click();
    expect(await Promise.all([a, b])).to.deep.equal([true, true]);
    expect(events).to.have.length(1);
  });

  it('is an unlisted preference: not in the preferences list', async () => {
    const id = fresh();
    const p = ui.acknowledge(id, {text: 'Hidden.'});
    yes(await prompt()).click();
    await p;
    expect(ui.prefs.field(`ack.${id}`).listed).to.equal(false);
    expect(ui.prefs.list().some(d => d.id === `ack.${id}`)).to.equal(false);
    expect(ui.prefs.cell(`ack.${id}`).getValue()).to.deep.equal({version: 1, hash: await digest(window, 'Hidden.')});
  });

  it('records the exact text shown, translated, in a non-English locale', async () => {
    const off = i18n.add('de', {'': {'We keep your email.': 'Wir speichern deine E-Mail.'}});
    try {
      document.documentElement.lang = 'de';
      const id = fresh(), seen = [];
      const p = ui.acknowledge(id, {text: tr => tr('We keep your email.'), record: async d => { seen.push(d); }});
      const d = await prompt();
      expect(d.querySelector('p').textContent).to.equal('Wir speichern deine E-Mail.');
      expect(yes(d).textContent).to.equal('Zustimmen');
      yes(d).click();
      expect(await p).to.equal(true);
      const {detail} = events[0];
      expect(detail.text).to.equal('Wir speichern deine E-Mail.');
      expect(detail.accept).to.equal('Zustimmen');
      expect(detail.locale).to.equal('de');
      expect(detail.hash).to.equal(await digest(window, 'Wir speichern deine E-Mail.'));
      expect(seen).to.deep.equal([detail]);
    } finally { off(); }
  });

  it('waits for record; a rejection stores nothing, says so and stays open; a retry works', async () => {
    const id = fresh(), calls = [];
    let settle = null;
    const p = ui.acknowledge(id, {text: 'Recorded.', record: d => new Promise((res, rej) => { calls.push(d); settle = {res, rej}; })});
    let done = false;
    p.then(() => { done = true; });
    const d = await prompt();
    yes(d).click();
    await until(() => calls.length === 1);
    await sleep(30);
    expect(done, 'waits for record').to.equal(false);
    expect(d.open).to.equal(true);
    settle.rej(new Error('offline'));
    const alert = await until(() => [...d.querySelectorAll('[role=alert]')].find(a => !a.hidden && a.textContent));
    expect(alert.textContent).to.equal("Couldn't save your answer. Try again.");
    expect(d.open, 'stays open').to.equal(true);
    expect(stored(id), 'nothing stored').to.equal(null);
    expect(events, 'no decision yet').to.have.length(0);
    yes(d).click();
    await until(() => calls.length === 2);
    expect(alert.hidden, 'the error clears on retry').to.equal(true);
    settle.res();
    expect(await p).to.equal(true);
    expect(stored(id)).to.deep.equal({version: 1, hash: calls[1].hash});
    expect(events).to.have.length(1);
    expect(calls[1].accepted).to.equal(true);
  });

  it('hashes the same text the same way (SHA-256, hex)', async () => {
    expect(await digest(window, 'abc')).to.equal(ABC);
    expect(await digest(window, 'Wir speichern deine E-Mail.')).to.equal(await digest(window, 'Wir speichern deine E-Mail.'));
    expect(await digest(window, 'a')).to.not.equal(await digest(window, 'b'));
  });
});
