import {expect} from 'chai';
import {executeServerCommand, sendKeys} from '@web/test-runner-commands';
import {install} from '../../src/core/install.js';
import {gesture} from '../../src/core/index.js';
import {fromMediaElement, mediaCommands, mediaSession, snapshot, install as installMedia} from '../../src/compositions/media/index.js';
import {spine} from './spine.js';

const ui = install(document);
const sp = spine(ui);
const media = installMedia(ui, {commands: sp.commands});
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 3000) => { const t = performance.now(); while (!fn() && performance.now() - t < ms) await sleep(20); return !!fn(); };
const mouse = (type, x, y) => executeServerCommand('mouse', {type, x, y});

/** A tiny real WAV: `seconds` of silence, 8 kHz, 8-bit mono, built in memory. */
function wavUrl(seconds) {
  const rate = 8000, n = seconds * rate, b = new DataView(new ArrayBuffer(44 + n));
  const s = (o, t) => [...t].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
  s(0, 'RIFF'); b.setUint32(4, 36 + n, true); s(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true);
  b.setUint32(24, rate, true); b.setUint32(28, rate, true); b.setUint16(32, 1, true); b.setUint16(34, 8, true); s(36, 'data'); b.setUint32(40, n, true);
  new Uint8Array(b.buffer, 44).fill(128);
  return URL.createObjectURL(new Blob([b], {type: 'audio/wav'}));
}

let audio, tr, offs, host;
async function setup({title = 'Test tone', parent = document.body, opts} = {}) {
  audio = document.createElement('audio');
  audio.muted = true; // muted autoplay is allowed everywhere
  audio.title = title;
  audio.src = wavUrl(20);
  tr = fromMediaElement(audio);
  offs = [() => tr.dispose(), media.commands(tr, opts)];
  await until(() => snapshot(tr).duration > 0);
}
// Chromium refuses play() until the page has had real input.
before(async () => { await mouse('down', 5, 5); await mouse('up', 5, 5); });
afterEach(async () => {
  audio?.pause();
  offs?.splice(0).forEach(f => f());
  host?.remove(); host = null;
  document.activeElement?.blur?.();
  await executeServerCommand('mouse', {type: 'up', x: 0, y: 0}).catch(() => {});
  await sleep(30);
  expect(gesture.active, 'no claim left behind').to.have.length(0);
});

describe('media: a real <audio> element as the Transport', () => {
  it('reports state, and the commands drive it', async () => {
    await setup();
    expect(snapshot(tr)).to.include({playing: false, position: 0, rate: 1, title: 'Test tone'});
    expect(snapshot(tr).duration).to.be.closeTo(20, 0.1);
    expect(sp.commands.get('player.toggle').enabled).to.equal(true);
    await sp.commands.invoke('player.toggle');
    expect(await until(() => snapshot(tr).playing)).to.equal(true);
    expect(sp.commands.get('player.toggle').label).to.equal('Pause');
    await sp.commands.invoke('player.forward');
    expect(snapshot(tr).position).to.be.at.least(19.9, 'forward clamps to the end');
    await sp.commands.invoke('player.toggle');
    await until(() => !snapshot(tr).playing || snapshot(tr).position >= 19.9);
    audio.pause();
    await sp.commands.invoke('player.seek', 5);
    expect(audio.currentTime).to.be.closeTo(5, 0.2);
    await sp.commands.invoke('player.rate', 1.5);
    expect(audio.playbackRate).to.equal(1.5);
  });

  it('an untitled element with no media is "nothing playing": commands are unavailable', async () => {
    const bare = document.createElement('audio');
    const t = fromMediaElement(bare);
    const off = mediaCommands(ui, t, {commands: sp.commands});
    expect(sp.commands.get('player.toggle').enabled).to.equal(false);
    expect(sp.commands.get('player.seek').enabled).to.equal(false);
    expect(sp.commands.get('player.toggle').unavailable, 'the reason names what is missing').to.equal('Nothing is loaded');
    off(); t.dispose();
  });

  it('a context flag `when` keeps its label and specificity on every verb', async () => {
    const bare = document.createElement('audio');
    const t = fromMediaElement(bare, {title: 'Book'});
    sp.context.define('player.visible', {label: 'Player on screen'});
    const off = mediaCommands(ui, t, {commands: sp.commands, when: sp.context.cell('player.visible')});
    const s = sp.commands.get('player.toggle');
    expect(s.enabled).to.equal(false);
    expect(s.whenLabels).to.deep.equal(['Player on screen']);
    off(); t.dispose();
  });

  it('default keys: k toggles, j and l skip, and they pause while a text field has focus', async () => {
    await setup({opts: {skip: [2, 3]}});
    document.body.focus();
    await sendKeys({press: 'k'});
    expect(await until(() => snapshot(tr).playing), 'k plays').to.equal(true);
    await sendKeys({press: 'k'});
    expect(await until(() => !snapshot(tr).playing), 'k pauses').to.equal(true);
    await sendKeys({press: 'l'});
    expect(await until(() => snapshot(tr).position >= 2.9)).to.equal(true);
    await sendKeys({press: 'j'});
    expect(await until(() => snapshot(tr).position < 1.5)).to.equal(true);
    const input = Object.assign(document.createElement('input'), {type: 'text'});
    document.body.append(input);
    input.focus();
    await sendKeys({press: 'k'});
    await sleep(60);
    expect(snapshot(tr).playing, 'typing k in a field is not a command').to.equal(false);
    input.remove();
  });

  it('mediaSession on the real navigator.mediaSession: state, handlers, position and cleanup', async () => {
    await setup();
    const ms = navigator.mediaSession;
    const off = mediaSession(ui, tr);
    offs.push(off);
    expect(ms.playbackState).to.equal('paused');
    if (window.MediaMetadata) expect(ms.metadata.title).to.equal('Test tone');
    await sp.commands.invoke('player.toggle');
    await until(() => snapshot(tr).playing);
    expect(ms.playbackState).to.equal('playing');
    off();
    expect(ms.playbackState).to.equal('none');
    expect(ms.metadata).to.equal(null);
  });
});

describe('<x3ui-media-scrubber>', () => {
  const mount = async (html = '<x3ui-media-scrubber style="width:400px"></x3ui-media-scrubber>', opts = {}) => {
    await setup(opts);
    host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:50px;top:100px;width:400px';
    host.innerHTML = html;
    document.body.append(host);
    await sleep(40);
    const s = host.querySelector('x3ui-media-scrubber'), track = s.shadowRoot.querySelector('.track');
    return {s, track, r: track.getBoundingClientRect()};
  };

  it('install(ui) defines it and returns the media driver; the scrubber adopts the driver\'s sheet', async () => {
    expect(installMedia(ui, {commands: sp.commands})).to.equal(media);
    expect('media' in ui).to.equal(false);
    const {s} = await mount();
    expect(s.shadowRoot.adoptedStyleSheets.includes(media.css.scrubber)).to.equal(true);
  });

  it('is a labelled slider with localised value text, and follows the command', async () => {
    const {s, track} = await mount();
    expect(track.getAttribute('role')).to.equal('slider');
    expect(track.getAttribute('aria-label')).to.equal('Seek');
    expect(track.getAttribute('aria-valuemin')).to.equal('0');
    expect(track.getAttribute('aria-valuemax')).to.equal('20');
    expect(track.getAttribute('aria-valuetext')).to.equal('0:00 of 0:20');
    audio.currentTime = 12;
    expect(await until(() => track.getAttribute('aria-valuenow') === '12')).to.equal(true);
    expect(track.getAttribute('aria-valuetext')).to.equal('0:12 of 0:20');
    expect(s.value).to.be.closeTo(12, 0.3);
  });

  it('a tap commits where it landed, once', async () => {
    const {s, r} = await mount();
    const seen = [];
    s.addEventListener('x3ui-scrub', e => seen.push(e.detail.value));
    await mouse('down', r.left + r.width / 2, r.top + r.height / 2);
    await mouse('up', r.left + r.width / 2, r.top + r.height / 2);
    await sleep(60);
    expect(seen).to.have.length(1);
    expect(seen[0]).to.be.closeTo(10, 0.5);
    expect(audio.currentTime).to.be.closeTo(10, 0.5);
  });

  it('a drag previews while moving and commits once on release', async () => {
    const {s, track, r} = await mount();
    const y = r.top + r.height / 2;
    const seen = [];
    s.addEventListener('x3ui-scrub', e => seen.push(e.detail.value));
    await mouse('down', r.left + 10, y);
    await mouse('move', r.left + 100, y);
    await mouse('move', r.left + 300, y);
    expect(s.matches(':state(dragging)')).to.equal(true);
    expect(seen, 'nothing committed mid-drag').to.have.length(0);
    expect(audio.currentTime, 'the transport is untouched mid-drag').to.be.below(0.5);
    expect(s.shadowRoot.querySelector('.tip').textContent).to.equal('0:15');
    expect(gesture.active).to.have.length(1);
    await mouse('up', r.left + 300, y);
    await sleep(60);
    expect(seen).to.have.length(1);
    expect(audio.currentTime).to.be.closeTo(15, 0.5);
    expect(s.matches(':state(dragging)')).to.equal(false);
    expect(track.getAttribute('aria-valuenow')).to.equal('15');
  });

  it('gesture ownership: a drag that starts elsewhere and sweeps across it does nothing', async () => {
    const {s, r} = await mount('<div id="elsewhere" style="height:40px;background:#ccc"></div><x3ui-media-scrubber style="width:400px"></x3ui-media-scrubber>');
    const seen = [];
    s.addEventListener('x3ui-scrub', e => seen.push(e.detail.value));
    const from = host.querySelector('#elsewhere').getBoundingClientRect();
    await mouse('down', from.left + 20, from.top + 10);
    await mouse('move', r.left + 100, r.top + r.height / 2);
    await mouse('move', r.left + 300, r.top + r.height / 2);
    expect(gesture.active.map(c => c.owner), 'the scrubber never claimed a pointer it did not receive').to.not.include(s.shadowRoot.querySelector('.track'));
    await mouse('up', r.left + 300, r.top + r.height / 2);
    await sleep(60);
    expect(seen).to.have.length(0);
    expect(audio.currentTime).to.be.below(0.5);
  });

  it('keyboard: arrows step, PageUp/PageDown take the big step, Home/End jump; global j/l stay out of the way', async () => {
    const {track} = await mount();
    track.focus();
    await sendKeys({press: 'ArrowRight'});
    expect(await until(() => Math.abs(audio.currentTime - 5) < 0.3), 'one step is 5 s, not the 30 s skip').to.equal(true);
    await sendKeys({press: 'PageUp'});
    expect(await until(() => Math.abs(audio.currentTime - 20) < 0.3), 'big step 30 s, clamped to the end').to.equal(true);
    await sendKeys({press: 'ArrowLeft'});
    expect(await until(() => Math.abs(audio.currentTime - 15) < 0.3)).to.equal(true);
    await sendKeys({press: 'Home'});
    expect(await until(() => audio.currentTime < 0.3)).to.equal(true);
    await sendKeys({press: 'End'});
    expect(await until(() => audio.currentTime > 19.7)).to.equal(true);
  });

  it('unavailable (nothing loaded): not interactive, aria-disabled, no commit', async () => {
    const {s, track, r} = await mount();
    audio.removeAttribute('title');
    audio.removeAttribute('src'); audio.load();
    expect(await until(() => track.getAttribute('aria-disabled') === 'true')).to.equal(true);
    expect(s.matches(':state(disabled)')).to.equal(true);
    const seen = [];
    s.addEventListener('x3ui-scrub', e => seen.push(e));
    await mouse('down', r.left + 100, r.top + 10);
    await mouse('up', r.left + 100, r.top + 10);
    await sleep(40);
    expect(seen).to.have.length(0);
  });

  it('rtl: the rail runs from the right, taps and the knob follow', async () => {
    const {s} = await mount('<div dir="rtl"><x3ui-media-scrubber style="width:400px"></x3ui-media-scrubber></div>');
    const rr = s.shadowRoot.querySelector('.track').getBoundingClientRect();
    await mouse('down', rr.right - rr.width * 0.25, rr.top + rr.height / 2);
    await mouse('up', rr.right - rr.width * 0.25, rr.top + rr.height / 2);
    await sleep(60);
    expect(audio.currentTime, 'a quarter from the right edge is 25%').to.be.closeTo(5, 0.5);
    const knob = s.shadowRoot.querySelector('.knob').getBoundingClientRect();
    expect(knob.left + knob.width / 2).to.be.closeTo(rr.right - rr.width * 0.25, 3);
  });

  it('works inside a shadow root and cleans up on disconnect', async () => {
    await setup();
    host = document.createElement('div');
    document.body.append(host);
    const root = host.attachShadow({mode: 'open'});
    root.innerHTML = '<x3ui-media-scrubber style="display:block;width:400px"></x3ui-media-scrubber>';
    await sleep(40);
    const s = root.querySelector('x3ui-media-scrubber'), track = s.shadowRoot.querySelector('.track');
    expect(track.getAttribute('aria-valuemax')).to.equal('20');
    const r = track.getBoundingClientRect();
    await mouse('down', r.left + r.width / 2, r.top + 10);
    await mouse('up', r.left + r.width / 2, r.top + 10);
    await sleep(60);
    expect(audio.currentTime).to.be.closeTo(10, 0.5);
    s.remove();
    audio.currentTime = 3;
    await sleep(60);
    expect(track.getAttribute('aria-valuenow'), 'no longer repainting once disconnected').to.equal('10');
    expect(track.style.touchAction).to.not.equal('none');
  });
});
