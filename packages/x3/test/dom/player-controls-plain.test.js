// The player controls with only core, install(ui) and a transport: no options anywhere in this page.
import {expect} from 'chai';
import {executeServerCommand, sendKeys} from '@web/test-runner-commands';
import {install} from '../../src/core/install.js';
import {gesture} from '../../src/core/index.js';
import {fromMediaElement, snapshot, install as installMedia} from '../../src/compositions/player-controls/index.js';
import {cell} from '../../src/internal/cells.js';

const ui = install(document);
const media = installMedia(ui);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 3000) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(20); return !!fn(); };
const mouse = (type, x, y) => executeServerCommand('mouse', {type, x, y});
const tap = async (x, y) => { await mouse('down', x, y); await mouse('up', x, y); await sleep(40); };

/** A scripted transport: cells plus verbs that record their calls. */
function fake({duration = 600, position = 0, title = 'Book'} = {}) {
  const st = {playing: cell(false), position: cell(position), duration: cell(duration), rate: cell(1), title: cell(title)};
  const calls = [];
  return {
    ...st, calls,
    play() { st.playing.setValue(true); }, pause() { st.playing.setValue(false); },
    seek(s) { calls.push(['seek', s]); st.position.setValue(s); },
    setRate(r) { calls.push(['rate', r]); st.rate.setValue(r); },
  };
}

let host, offs = [];
afterEach(async () => {
  offs.splice(0).forEach(f => f());
  host?.remove(); host = null;
  document.activeElement?.blur?.();
  await mouse('up', 0, 0).catch(() => {});
  await sleep(20);
  expect(gesture.active, 'no claim left behind').to.have.length(0);
});
const mount = async (tr, {dir = 'ltr', attrs = ''} = {}) => {
  host = document.createElement('div');
  host.dir = dir;
  host.style.cssText = 'position:fixed;left:50px;top:120px;width:400px';
  host.innerHTML = `<x3-player-scrubber style="width:400px" ${attrs}></x3-player-scrubber>`;
  document.body.append(host);
  const s = host.querySelector('x3-player-scrubber');
  s.transport = tr;
  await sleep(20);
  const track = s.shadowRoot.querySelector('.track');
  return {s, track, r: track.getBoundingClientRect(), rail: s.shadowRoot.querySelector('.rail').getBoundingClientRect()};
};

describe('player controls with no options', () => {
  it('the registries come with core: install(ui) takes nothing and the player verbs land in ui.commands', async () => {
    for (const r of ['flags', 'bindings', 'commands', 'prefs']) expect(ui[r]?.dispose, r).to.be.a('function');
    expect(installMedia(ui), 'one driver per ui').to.equal(media);
    expect(ui.commands.has('player.toggle'), 'nothing before a transport attaches').to.equal(false);
    const tr = fake();
    await mount(tr);
    expect(ui.commands.has('player.toggle'), 'the connected scrubber attached its transport').to.equal(true);
    await ui.commands.invoke('player.toggle');
    expect(tr.playing.getValue()).to.equal(true);
    await ui.commands.invoke('player.seek', {time: 42});
    expect(tr.calls).to.deep.include(['seek', 42]);
    document.body.focus();
    await sendKeys({press: 'k'});
    expect(await until(() => !tr.playing.getValue()), 'the default K key pauses').to.equal(true);
    host.remove(); host = null;
    expect(await until(() => !ui.commands.has('player.toggle')), 'released with the scrubber').to.equal(true);
  });

  describe('<x3-player-scrubber> over a transport', () => {
    it('reads the range and value from the cells, and its ARIA value is a duration', async () => {
      const tr = fake({position: 65, duration: 3600});
      const {s, track} = await mount(tr);
      expect(track.getAttribute('role')).to.equal('slider');
      expect(track.getAttribute('aria-label')).to.equal('Seek');
      expect(track.getAttribute('aria-valuemin')).to.equal('0');
      expect(track.getAttribute('aria-valuemax')).to.equal('3600');
      expect(track.getAttribute('aria-valuenow')).to.equal('65');
      expect(track.getAttribute('aria-valuetext')).to.equal('1:05 of 1:00:00');
      expect(s.value).to.equal(65);
      expect(s.transport).to.equal(tr);
      tr.position.setValue(600); // a jump: written at once
      expect(await until(() => track.getAttribute('aria-valuenow') === '600')).to.equal(true);
      expect(track.getAttribute('aria-valuetext')).to.equal('10:00 of 1:00:00');
    });

    it('a tap seeks the transport once, and reports the commit', async () => {
      const tr = fake({duration: 100});
      const {s, r} = await mount(tr);
      const seen = [];
      s.addEventListener('x3-scrub', e => seen.push(e.detail));
      await tap(r.left + r.width / 2, r.top + r.height / 2);
      expect(tr.calls).to.have.length(1);
      expect(tr.calls[0][1]).to.be.closeTo(50, 1);
      expect(seen).to.have.length(1);
      expect(seen[0]).to.include({previous: 0});
    });

    it('keyboard: arrows step 10 s, Shift and PageUp/PageDown 30 s, Home and End jump; step and big-step are attributes', async () => {
      const tr = fake({position: 100, duration: 600});
      const {track} = await mount(tr);
      track.focus();
      const last = () => tr.calls.at(-1)?.[1];
      await sendKeys({press: 'ArrowRight'}); expect(last()).to.equal(110);
      await sendKeys({press: 'ArrowLeft'}); expect(last()).to.equal(100);
      await sendKeys({press: 'Shift+ArrowRight'}); expect(last()).to.equal(130);
      await sendKeys({press: 'PageDown'}); expect(last()).to.equal(100);
      await sendKeys({press: 'End'}); expect(last()).to.equal(600);
      await sendKeys({press: 'Home'}); expect(last()).to.equal(0);
      host.remove();
      const t2 = fake({position: 100});
      const {track: k2} = await mount(t2, {attrs: 'step="5" big-step="60"'});
      k2.focus();
      await sendKeys({press: 'ArrowRight'}); expect(t2.calls.at(-1)[1]).to.equal(105);
      await sendKeys({press: 'PageUp'}); expect(t2.calls.at(-1)[1]).to.equal(165);
    });

    it('disabled until the transport is loaded (a title or a duration), and without a transport', async () => {
      const tr = fake({duration: 0, title: ''});
      const {s, track, r} = await mount(tr);
      expect(track.getAttribute('aria-disabled')).to.equal('true');
      expect(s.matches(':state(disabled)')).to.equal(true);
      await tap(r.left + 100, r.top + r.height / 2);
      track.focus();
      await sendKeys({press: 'ArrowRight'});
      expect(tr.calls).to.deep.equal([]);
      tr.duration.setValue(60);
      expect(await until(() => track.getAttribute('aria-disabled') === 'false')).to.equal(true);
      expect(s.matches(':state(disabled)')).to.equal(false);
      s.transport = null;
      expect(track.getAttribute('aria-disabled')).to.equal('true');
      tr.position.setValue(30);
      await sleep(20);
      expect(track.getAttribute('aria-valuenow'), 'no longer follows the old transport').to.equal('0');
    });

    it('rtl: time runs left to right (taps and arrows are not mirrored)', async () => {
      const tr = fake({duration: 100, position: 50});
      const {track, rail: r} = await mount(tr, {dir: 'rtl'}); // a quarter along the rail (inset half a thumb from the track)
      await tap(r.left + r.width / 4, r.top + r.height / 2);
      expect(tr.calls[0][1]).to.be.closeTo(25, 1);
      track.focus();
      await sendKeys({press: 'ArrowRight'});
      expect(tr.calls.at(-1)[1]).to.be.closeTo(35, 1);
    });

    it('over fromMediaElement: a tap seeks the element', async () => {
      const audio = document.createElement('audio');
      audio.title = 'Tone';
      const rate = 8000, n = 20 * rate, b = new DataView(new ArrayBuffer(44 + n)), put = (o, t) => [...t].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
      put(0, 'RIFF'); b.setUint32(4, 36 + n, true); put(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true);
      b.setUint32(24, rate, true); b.setUint32(28, rate, true); b.setUint16(32, 1, true); b.setUint16(34, 8, true); put(36, 'data'); b.setUint32(40, n, true);
      new Uint8Array(b.buffer, 44).fill(128);
      audio.src = URL.createObjectURL(new Blob([b], {type: 'audio/wav'}));
      const tr = fromMediaElement(audio);
      offs.push(() => tr.dispose());
      expect(await until(() => snapshot(tr).duration > 0)).to.equal(true);
      const {track, r} = await mount(tr);
      expect(await until(() => track.getAttribute('aria-valuemax') === '20')).to.equal(true);
      await tap(r.left + r.width / 2, r.top + r.height / 2);
      expect(audio.currentTime).to.be.closeTo(10, 0.5);
      expect(await until(() => track.getAttribute('aria-valuenow') === '10')).to.equal(true);
    });
  });

  describe('radios(group, transport): the speed', () => {
    const group = async (tr, dir = 'ltr') => {
      host = document.createElement('div');
      host.dir = dir;
      host.innerHTML = '<div id="g"></div>';
      document.body.append(host);
      const g = host.querySelector('#g');
      offs.push(media.radios(g, tr));
      return g;
    };
    const radios = g => [...g.querySelectorAll('[role=radio]')];

    it('a named radio group, the transport\'s rate checked; a click sets the rate', async () => {
      const tr = fake(), g = await group(tr);
      expect(g.getAttribute('role')).to.equal('radiogroup');
      expect(g.getAttribute('aria-label')).to.equal('Speed');
      expect(radios(g).map(b => b.textContent)).to.deep.equal(['0.8×', '1×', '1.25×', '1.5×', '2×']);
      expect(radios(g).map(b => b.getAttribute('aria-checked'))).to.deep.equal(['false', 'true', 'false', 'false', 'false']);
      radios(g)[3].click();
      expect(tr.calls).to.deep.equal([['rate', 1.5]]);
      expect(await until(() => radios(g)[3].getAttribute('aria-checked') === 'true')).to.equal(true);
      tr.rate.setValue(2); // set elsewhere
      expect(await until(() => radios(g)[4].getAttribute('aria-checked') === 'true')).to.equal(true);
      expect(radios(g).map(b => b.tabIndex)).to.deep.equal([-1, -1, -1, -1, 0]);
    });

    it('arrows, Home and End move and select; in rtl the arrows follow what you see', async () => {
      const tr = fake(), g = await group(tr);
      radios(g)[1].focus();
      await sendKeys({press: 'ArrowRight'});
      expect(tr.calls.at(-1)).to.deep.equal(['rate', 1.25]);
      expect(document.activeElement).to.equal(radios(g)[2]);
      await sendKeys({press: 'End'});
      expect(tr.calls.at(-1)).to.deep.equal(['rate', 2]);
      await sendKeys({press: 'Home'});
      expect(tr.calls.at(-1)).to.deep.equal(['rate', 0.8]);
      offs.splice(0).forEach(f => f()); host.remove();
      const t2 = fake(), g2 = await group(t2, 'rtl');
      radios(g2)[1].focus();
      await sendKeys({press: 'ArrowLeft'});
      expect(t2.calls.at(-1), 'left is onward in a right-to-left row').to.deep.equal(['rate', 1.25]);
    });

    it('disabled until the transport is loaded; options and label are options', async () => {
      const tr = fake({duration: 0, title: ''});
      host = document.createElement('div');
      document.body.append(host);
      offs.push(media.radios(host, tr, {rates: [1, 2], label: 'Tempo'}));
      expect(host.getAttribute('aria-label')).to.equal('Tempo');
      expect(radios(host).every(b => b.getAttribute('aria-disabled') === 'true')).to.equal(true);
      radios(host)[1].click();
      expect(tr.calls).to.deep.equal([]);
      tr.title.setValue('Book');
      expect(await until(() => !radios(host)[1].hasAttribute('aria-disabled'))).to.equal(true);
      radios(host)[1].click();
      expect(tr.calls).to.deep.equal([['rate', 2]]);
    });
  });
});
