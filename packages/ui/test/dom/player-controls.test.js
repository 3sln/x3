import {expect} from 'chai';
import {executeServerCommand, sendKeys} from '@web/test-runner-commands';
import {install} from '../../src/core/install.js';
import {gesture} from '../../src/core/index.js';
import {fromMediaElement, mediaSession, snapshot, install as installMedia} from '../../src/compositions/player-controls/index.js';
import {cell} from '../../src/internal/cells.js';
import mediaDemo from '../../../../deck/demos/player-controls.js';

const ui = install(document);
const media = installMedia(ui);
/** The scrubbers under `root` seek `t`. */
const wire = (root, t = tr) => root.querySelectorAll('x3ui-player-scrubber').forEach(s => { s.transport = t; });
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
  offs = [() => tr.dispose(), media.attach(tr, opts)];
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
    expect(ui.commands.get('player.toggle').enabled).to.equal(true);
    await ui.commands.invoke('player.toggle');
    expect(await until(() => snapshot(tr).playing)).to.equal(true);
    expect(ui.commands.get('player.toggle').label).to.equal('Pause');
    await ui.commands.invoke('player.forward');
    expect(snapshot(tr).position).to.be.at.least(9.9, 'forward is one 10 s step');
    await ui.commands.invoke('player.forwardBig');
    expect(snapshot(tr).position).to.be.at.least(19.9, 'the big step clamps to the end');
    await ui.commands.invoke('player.toggle');
    await until(() => !snapshot(tr).playing || snapshot(tr).position >= 19.9);
    audio.pause();
    await ui.commands.invoke('player.seek', {time: 5});
    expect(audio.currentTime).to.be.closeTo(5, 0.2);
    await ui.commands.invoke('player.rate', {rate: 1.5});
    expect(audio.playbackRate).to.equal(1.5);
  });

  it('an untitled element with no media is "nothing playing": commands are unavailable', async () => {
    const bare = document.createElement('audio');
    const t = fromMediaElement(bare);
    const off = media.attach(t);
    expect(ui.commands.get('player.toggle').enabled).to.equal(false);
    expect(ui.commands.get('player.seek').enabled).to.equal(false);
    expect(ui.commands.get('player.toggle').unavailable, 'the reason names what is missing').to.equal('Nothing is loaded');
    off(); t.dispose();
  });

  it('a UI flag `when` keeps its label and specificity on every verb', async () => {
    const bare = document.createElement('audio');
    const t = fromMediaElement(bare, {title: 'Book'});
    ui.flags.define('player.visible', {label: 'Player on screen'});
    const off = media.attach(t, {when: ui.flags.cell('player.visible')});
    const s = ui.commands.get('player.toggle');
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
    expect(await until(() => snapshot(tr).position >= 1.9), 'l skips one step (2 s here)').to.equal(true);
    await sendKeys({press: 'j'});
    expect(await until(() => snapshot(tr).position < 0.5), 'j skips back the same step').to.equal(true);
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
    await ui.commands.invoke('player.toggle');
    await until(() => snapshot(tr).playing);
    expect(ms.playbackState).to.equal('playing');
    off();
    expect(ms.playbackState).to.equal('none');
    expect(ms.metadata).to.equal(null);
  });
});

describe('player commands register themselves while a transport is attached', () => {
  const fake = () => {
    const st = {playing: cell(false), position: cell(0), duration: cell(60), rate: cell(1), title: cell('Book')};
    return {...st, play() { st.playing.setValue(true); }, pause() { st.playing.setValue(false); }, seek(v) { st.position.setValue(v); }, setRate(r) { st.rate.setValue(r); }};
  };
  const has = () => ui.commands.has('player.toggle');
  const scrubberFor = t => {
    host ??= document.body.appendChild(document.createElement('div'));
    const s = host.appendChild(document.createElement('x3ui-player-scrubber'));
    s.transport = t;
    return s;
  };

  it('no player commands exist before anything attaches', () => {
    expect(has()).to.equal(false);
  });

  it('a connected scrubber with a transport registers the player.* commands; removing it removes them', async () => {
    const t = fake(), s = scrubberFor(t);
    expect(await until(() => has())).to.equal(true);
    for (const v of ['toggle', 'back', 'forward', 'backBig', 'forwardBig', 'seek', 'rate']) expect(ui.commands.has(`player.${v}`), v).to.equal(true);
    await ui.commands.invoke('player.toggle');
    expect(t.playing.getValue(), 'the command drives this transport').to.equal(true);
    s.remove();
    expect(await until(() => !has()), 'gone once the scrubber disconnects').to.equal(true);
  });

  it('a scrubber without a transport registers nothing; setting one later attaches it, clearing it releases', async () => {
    host = document.body.appendChild(document.createElement('div'));
    const s = host.appendChild(document.createElement('x3ui-player-scrubber'));
    await sleep(20);
    expect(has()).to.equal(false);
    s.transport = fake();
    expect(await until(() => has())).to.equal(true);
    s.transport = null;
    expect(await until(() => !has())).to.equal(true);
  });

  it('radios() and session() register them too, and their release removes them', async () => {
    const t = fake(), g = document.createElement('div');
    const offR = media.radios(g, t);
    expect(has(), 'radios').to.equal(true);
    offR();
    expect(has()).to.equal(false);
    const offS = media.session(t);
    expect(has(), 'session').to.equal(true);
    offS();
    expect(has()).to.equal(false);
  });

  it('attachments of one transport are refcounted: the commands stay until the last is released', async () => {
    const t = fake(), g = document.createElement('div');
    const s = scrubberFor(t);
    expect(await until(() => has())).to.equal(true);
    const offR = media.radios(g, t), offA = media.attach(t);
    expect(ui.commands.depth('player.toggle'), 'one registration for the transport, however many hold it').to.equal(1);
    offR();
    expect(has(), 'the scrubber and attach() still hold it').to.equal(true);
    s.remove();
    await sleep(20);
    expect(has(), 'attach() still holds it').to.equal(true);
    offA();
    expect(has(), 'the last release removes them').to.equal(false);
    offA(); // releasing twice is harmless
    const offB = media.attach(t);
    expect(has(), 'attaching again registers again').to.equal(true);
    offB();
    expect(has()).to.equal(false);
  });

  it('attach(tr, opts) replaces the defaults of a transport already attached, in place', async () => {
    const t = fake();
    const s = scrubberFor(t);
    expect(await until(() => has())).to.equal(true);
    expect(ui.commands.get('player.toggle').whenLabels).to.deep.equal([]);
    ui.flags.define('pc.visible', {label: 'Player on screen'});
    const off = media.attach(t, {when: ui.flags.cell('pc.visible')});
    expect(ui.commands.depth('player.toggle'), 'replaced, not stacked').to.equal(1);
    expect(ui.commands.get('player.toggle').whenLabels).to.deep.equal(['Player on screen']);
    off();
    expect(has(), 'the scrubber still holds the transport').to.equal(true);
    s.remove();
    expect(await until(() => !has())).to.equal(true);
  });
});

describe('<x3ui-player-scrubber>', () => {
  const mount = async (html = '<x3ui-player-scrubber style="width:400px"></x3ui-player-scrubber>', opts = {}) => {
    await setup(opts);
    host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:50px;top:100px;width:400px';
    host.innerHTML = html;
    document.body.append(host); wire(host);
    await sleep(40);
    const s = host.querySelector('x3ui-player-scrubber'), track = s.shadowRoot.querySelector('.track');
    return {s, track, r: track.getBoundingClientRect()};
  };

  it('install(ui) defines it and returns the media driver; the scrubber adopts the driver\'s sheet', async () => {
    expect(installMedia(ui)).to.equal(media);
    expect('media' in ui).to.equal(false);
    const {s} = await mount();
    expect(s.shadowRoot.adoptedStyleSheets.includes(media.css.scrubber)).to.equal(true);
  });

  it('is a labelled slider with localised value text, and follows the transport', async () => {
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
    const {s, r} = await mount('<div id="elsewhere" style="height:40px;background:#ccc"></div><x3ui-player-scrubber style="width:400px"></x3ui-player-scrubber>');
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
    expect(await until(() => Math.abs(audio.currentTime - 10) < 0.3), 'one step is 10 s, the same as J and L').to.equal(true);
    await sendKeys({press: 'ArrowLeft'});
    expect(await until(() => audio.currentTime < 0.3), 'left then right returns to the same point').to.equal(true);
    await sendKeys({press: 'PageUp'});
    expect(await until(() => Math.abs(audio.currentTime - 20) < 0.3), 'big step 30 s, clamped to the end').to.equal(true);
    await sendKeys({press: 'ArrowLeft'});
    expect(await until(() => Math.abs(audio.currentTime - 10) < 0.3)).to.equal(true);
    await sendKeys({press: 'End'});
    await sendKeys({press: 'Shift+ArrowLeft'});
    expect(await until(() => audio.currentTime < 0.3), 'Shift takes the big step (30 s, clamped to the start)').to.equal(true);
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

  it('rtl: time still runs left to right (rail, taps, knob and keys are not mirrored)', async () => {
    const {s} = await mount('<div dir="rtl"><x3ui-player-scrubber style="width:400px"></x3ui-player-scrubber></div>');
    const track = s.shadowRoot.querySelector('.track'), rr = track.getBoundingClientRect();
    await mouse('down', rr.left + rr.width * 0.25, rr.top + rr.height / 2);
    await mouse('up', rr.left + rr.width * 0.25, rr.top + rr.height / 2);
    await sleep(60);
    expect(audio.currentTime, 'a quarter from the left edge is 25%, in a right-to-left page too').to.be.closeTo(5, 0.5);
    const knob = s.shadowRoot.querySelector('.knob').getBoundingClientRect();
    expect(knob.left + knob.width / 2).to.be.closeTo(rr.left + rr.width * 0.25, 3);
    const fill = s.shadowRoot.querySelector('.fill').getBoundingClientRect();
    expect(fill.left, 'the fill grows from the left').to.be.closeTo(rr.left, 1);
    track.focus();
    await sendKeys({press: 'ArrowRight'});
    expect(await until(() => Math.abs(audio.currentTime - 15) < 0.4), 'ArrowRight is later in every direction').to.equal(true);
    await sendKeys({press: 'ArrowLeft'});
    expect(await until(() => Math.abs(audio.currentTime - 5) < 0.4)).to.equal(true);
  });

  it('works inside a shadow root and cleans up on disconnect', async () => {
    await setup();
    host = document.createElement('div');
    document.body.append(host);
    const root = host.attachShadow({mode: 'open'});
    root.innerHTML = '<x3ui-player-scrubber style="display:block;width:400px"></x3ui-player-scrubber>'; wire(root);
    await sleep(40);
    const s = root.querySelector('x3ui-player-scrubber'), track = s.shadowRoot.querySelector('.track');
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

describe('<x3ui-player-scrubber>: the time bubble, drift, Escape', () => {
  const mount = async () => {
    await setup();
    host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:50px;top:200px;width:400px';
    host.innerHTML = '<x3ui-player-scrubber style="width:400px"></x3ui-player-scrubber>';
    document.body.append(host); wire(host);
    await sleep(40);
    const s = host.querySelector('x3ui-player-scrubber'), track = s.shadowRoot.querySelector('.track');
    return {s, track, tip: s.shadowRoot.querySelector('.tip'), knob: s.shadowRoot.querySelector('.knob'), r: track.getBoundingClientRect()};
  };
  const open = tip => tip.matches(':popover-open');

  it('hovering with a mouse shows the time under the pointer, without moving the knob or seeking; leaving hides it', async () => {
    const {track, tip, r} = await mount();
    const y = r.top + r.height / 2;
    expect(open(tip)).to.equal(false);
    await mouse('move', r.left + r.width / 2, y);
    expect(await until(() => open(tip))).to.equal(true);
    expect(tip.textContent).to.equal('0:10');
    expect(tip.hasAttribute('data-hover'), 'a quieter style than the drag tip').to.equal(true);
    expect(audio.currentTime, 'a hover never seeks').to.be.below(0.3);
    expect(track.getAttribute('aria-valuenow')).to.equal('0');
    const t = tip.getBoundingClientRect();
    expect(t.bottom, 'above the rail').to.be.at.most(r.top + 1);
    expect(t.left + t.width / 2).to.be.closeTo(r.left + r.width / 2, 4);
    await mouse('move', r.left + r.width * 0.75, y);
    await until(() => tip.textContent === '0:15');
    expect(tip.textContent).to.equal('0:15');
    await mouse('move', 5, 5);
    expect(await until(() => !open(tip))).to.equal(true);
  });

  it('while dragging the time bubble follows the thumb, above it, and goes away on release', async () => {
    const {s, tip, knob, r} = await mount();
    const y = r.top + r.height / 2;
    await mouse('down', r.left + 10, y);
    await mouse('move', r.left + 100, y);
    await mouse('move', r.left + 300, y);
    expect(open(tip)).to.equal(true);
    expect(tip.textContent).to.equal('0:15');
    expect(tip.hasAttribute('data-hover')).to.equal(false);
    const t = tip.getBoundingClientRect(), k = knob.getBoundingClientRect();
    expect(t.bottom, 'above the thumb, never under it').to.be.at.most(k.top);
    expect(t.left + t.width / 2, 'centred on the thumb').to.be.closeTo(k.left + k.width / 2, 4);
    expect(t.top).to.be.at.least(0);
    await mouse('up', r.left + 300, y);
    await sleep(60);
    expect(open(tip)).to.equal(false);
    expect(s.matches(':state(dragging)')).to.equal(false);
  });

  it('the bubble is hidden from assistive technology; the slider\'s own value follows the preview during a drag, and Escape restores it', async () => {
    const {track, tip, r} = await mount();
    const y = r.top + r.height / 2;
    expect(tip.getAttribute('aria-hidden')).to.equal('true');
    await mouse('down', r.left + 10, y);
    await mouse('move', r.left + 100, y);
    await mouse('move', r.left + 300, y);
    expect(track.getAttribute('aria-valuenow'), 'the value follows the preview').to.equal('15');
    expect(track.getAttribute('aria-valuetext')).to.include('0:15');
    await sendKeys({press: 'Escape'});
    expect(await until(() => track.getAttribute('aria-valuenow') === '0'), 'Escape puts the position back').to.equal(true);
    expect(track.getAttribute('aria-valuetext')).to.include('0:00');
    await mouse('up', r.left + 300, y);
  });

  it('the bubble is never below the finger: with no room above it sits beside the contact point, inside the visible area', async () => {
    await setup();
    host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:50px;top:0;width:400px';
    host.innerHTML = '<x3ui-player-scrubber style="width:400px"></x3ui-player-scrubber>';
    document.body.append(host); wire(host);
    await sleep(40);
    const track = host.querySelector('x3ui-player-scrubber').shadowRoot.querySelector('.track'), tip = host.querySelector('x3ui-player-scrubber').shadowRoot.querySelector('.tip');
    const r = track.getBoundingClientRect(), y = r.top + r.height / 2;
    await mouse('down', r.left + 10, y);
    await mouse('move', r.left + 100, y);
    await mouse('move', r.left + 300, y);
    const t = tip.getBoundingClientRect();
    expect(open(tip)).to.equal(true);
    expect(t.top, 'not below the pointer').to.be.below(y);
    expect(t.top, 'inside the visible area').to.be.at.least(0);
    expect(t.left > r.left + 300 || t.right < r.left + 300, 'beside the contact point, not over it').to.equal(true);
    await mouse('up', r.left + 300, y);
  });

  it('the bubble is a top-layer popover: a scrolling pane that clips the scrubber cannot clip it', async () => {
    await setup();
    host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:50px;top:200px;width:400px;height:60px;overflow:hidden';
    host.innerHTML = '<x3ui-player-scrubber style="width:400px"></x3ui-player-scrubber>';
    document.body.append(host); wire(host);
    await sleep(40);
    const s = host.querySelector('x3ui-player-scrubber'), r = s.shadowRoot.querySelector('.track').getBoundingClientRect();
    await mouse('down', r.left + 10, r.top + 20);
    await mouse('move', r.left + 200, r.top + 20);
    const tip = s.shadowRoot.querySelector('.tip');
    expect(open(tip)).to.equal(true);
    expect(tip.getBoundingClientRect().top, 'drawn above the pane\'s top edge').to.be.below(200);
    expect(tip.getBoundingClientRect().height, 'visible, not clipped to nothing').to.be.above(10);
    await mouse('up', r.left + 200, r.top + 20);
  });

  it('a drag released far above or below the rail still commits what it previewed', async () => {
    const {s, r} = await mount();
    const seen = [];
    s.addEventListener('x3ui-scrub', e => seen.push(e.detail.value));
    const y = r.top + r.height / 2;
    await mouse('down', r.left + 10, y);
    await mouse('move', r.left + 150, y);
    await mouse('move', r.left + 300, y - 160);
    await mouse('up', r.left + 300, y - 160);
    await sleep(60);
    expect(seen).to.have.length(1);
    expect(audio.currentTime).to.be.closeTo(15, 0.6);
  });

  it('the browser taking the touch for scrolling (pointercancel) mid-drag commits the shown preview', async () => {
    const {s, track, tip, r} = await mount();
    const seen = [];
    s.addEventListener('x3ui-scrub', e => seen.push(e.detail.value));
    const y = r.top + r.height / 2;
    await mouse('down', r.left + 10, y);
    await mouse('move', r.left + 120, y);
    await mouse('move', r.left + 200, y);
    expect(tip.textContent).to.equal('0:10');
    const [c] = gesture.active;
    track.dispatchEvent(new PointerEvent('pointercancel', {pointerId: c.pointerId, bubbles: true, pointerType: 'touch'}));
    await sleep(60);
    expect(seen, 'one commit, not a lost preview').to.have.length(1);
    expect(audio.currentTime).to.be.closeTo(10, 0.6);
    expect(s.matches(':state(dragging)')).to.equal(false);
    expect(open(tip)).to.equal(false);
    expect(gesture.active, 'the claim is released').to.have.length(0);
    await mouse('up', r.left + 200, y);
    await sleep(40);
    expect(seen, 'the later release adds nothing').to.have.length(1);
  });

  it('a cancel with no preview (the browser took a vertical swipe before any horizontal travel) commits nothing', async () => {
    const {s, track, r} = await mount();
    const seen = [];
    s.addEventListener('x3ui-scrub', e => seen.push(e.detail.value));
    const y = r.top + r.height / 2;
    let id = 1;
    track.addEventListener('pointerdown', e => { id = e.pointerId; }, {once: true});
    await mouse('down', r.left + 100, y);
    await mouse('move', r.left + 101, y + 2);
    track.dispatchEvent(new PointerEvent('pointercancel', {pointerId: id, bubbles: true, pointerType: 'touch'}));
    await mouse('up', r.left + 101, y + 2);
    await sleep(40);
    expect(seen).to.have.length(0);
    expect(audio.currentTime).to.be.below(0.3);
  });

  it('Escape during a drag cancels it: nothing commits, nothing else sees the key, and no listener is left behind', async () => {
    const adds = [], removes = [], {addEventListener: add, removeEventListener: remove} = window;
    window.addEventListener = function (t, f, o) { if (t === 'keydown' && f.name === '#esc') adds.push(f); return add.call(this, t, f, o); };
    window.removeEventListener = function (t, f, o) { if (t === 'keydown' && f.name === '#esc') removes.push(f); return remove.call(this, t, f, o); };
    const page = [];
    const onKey = e => page.push(e.key);
    document.addEventListener('keydown', onKey);
    try {
      const {s, tip, r} = await mount();
      const seen = [];
      s.addEventListener('x3ui-scrub', e => seen.push(e.detail.value));
      const y = r.top + r.height / 2;
      for (let i = 0; i < 2; i++) { // twice: a second drag still works, and still leaves nothing
        await mouse('down', r.left + 10, y);
        await mouse('move', r.left + 100, y);
        await mouse('move', r.left + 300, y);
        expect(open(tip)).to.equal(true);
        await sendKeys({press: 'Escape'});
        await sleep(40);
        expect(s.matches(':state(dragging)'), 'cancelled').to.equal(false);
        expect(open(tip)).to.equal(false);
        expect(page, 'the page never saw Escape').to.deep.equal([]);
        expect(gesture.active, 'the claim is released while the button is still down').to.have.length(0);
        await mouse('move', r.left + 350, y);
        await mouse('up', r.left + 350, y);
        await sleep(40);
        expect(seen, 'releasing after the cancel commits nothing').to.have.length(0);
        expect(audio.currentTime).to.be.below(0.3);
      }
      // a completed drag releases its listener too
      await mouse('down', r.left + 10, y);
      await mouse('move', r.left + 150, y);
      await mouse('up', r.left + 150, y);
      await sleep(40);
      expect(seen).to.have.length(1);
      expect(adds.length, 'a keydown listener per drag').to.equal(3);
      expect(removes.filter(f => adds.includes(f)).length, 'every one removed').to.equal(3);
      // not dragging: Escape is nobody's business here
      await sendKeys({press: 'Escape'});
      expect(page).to.deep.equal(['Escape']);
    } finally {
      document.removeEventListener('keydown', onKey);
      window.addEventListener = add; window.removeEventListener = remove;
    }
  });
});

describe('<x3ui-player-scrubber>: ARIA value updates', () => {
  let tr2, pos, scrubber, track, muts;
  const mk = async () => {
    const st = {playing: cell(false), position: cell(30), duration: cell(600), rate: cell(1), title: cell('Book')};
    tr2 = {...st, play() {}, pause() {}, seek(v) { st.position.setValue(v); }, setRate() {}};
    pos = st.position;
    offs = [media.attach(tr2)];
    host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:50px;top:200px;width:400px';
    host.innerHTML = '<x3ui-player-scrubber style="width:400px"></x3ui-player-scrubber>';
    document.body.append(host); wire(host, tr2);
    await sleep(40);
    scrubber = host.querySelector('x3ui-player-scrubber'); track = scrubber.shadowRoot.querySelector('.track');
    muts = [];
    const mo = new MutationObserver(list => list.forEach(m => muts.push(m.attributeName)));
    mo.observe(track, {attributes: true, attributeFilter: ['aria-valuenow', 'aria-valuetext', 'aria-label', 'aria-valuemin', 'aria-valuemax', 'aria-disabled']});
    offs.push(() => mo.disconnect());
  };
  const flush = () => sleep(30);

  it('starts accurate, then ticks move the visuals but write no ARIA at all', async () => {
    await mk();
    expect(track.getAttribute('aria-valuenow')).to.equal('30');
    expect(track.getAttribute('aria-valuetext')).to.equal('0:30 of 10:00');
    const fill0 = track.style.getPropertyValue('--p');
    for (const v of [31, 32, 33, 34]) { pos.setValue(v); await sleep(25); }
    expect(track.style.getPropertyValue('--p'), 'the visual position follows every tick').to.not.equal(fill0);
    expect(muts, 'no aria-* attribute written, not even unchanged ones').to.deep.equal([]);
    expect(track.getAttribute('aria-valuenow')).to.equal('30');
  });

  it('a pause (the position stops) says where it stopped', async () => {
    await mk();
    for (const v of [31, 32, 33]) { pos.setValue(v); await sleep(25); }
    expect(await until(() => track.getAttribute('aria-valuenow') === '33', 2000)).to.equal(true);
    expect(track.getAttribute('aria-valuetext')).to.equal('0:33 of 10:00');
    expect(muts.sort()).to.deep.equal(['aria-valuenow', 'aria-valuetext'], 'only the two values that changed, once');
  });

  it('while playing the value moves at most once per interval', async () => {
    await mk();
    scrubber.ariaInterval = 250;
    let n = 30;
    const t0 = performance.now();
    while (performance.now() - t0 < 1000) { pos.setValue(++n); await sleep(40); }
    const writes = muts.filter(m => m === 'aria-valuenow').length;
    expect(writes, 'not every tick').to.be.below(n - 30);
    expect(writes, 'but not never').to.be.at.least(2);
    expect(writes).to.be.at.most(5);
  });

  it('a jump, focus and the user\'s own keys update at once', async () => {
    await mk();
    pos.setValue(400); await flush();
    expect(track.getAttribute('aria-valuenow'), 'a jump (a seek, a chapter)').to.equal('400');
    pos.setValue(401); await flush();
    expect(track.getAttribute('aria-valuenow')).to.equal('400');
    track.focus();
    expect(track.getAttribute('aria-valuenow'), 'on focus').to.equal('401');
    await sendKeys({press: 'ArrowRight'});
    expect(await until(() => track.getAttribute('aria-valuenow') === '411', 1000), 'on the user\'s input').to.equal(true);
    expect(track.getAttribute('aria-valuetext')).to.equal('6:51 of 10:00');
  });

  it('a new duration rewrites the value text; the label and range are written once', async () => {
    await mk();
    tr2.duration.setValue(700); await flush();
    expect(track.getAttribute('aria-valuemax')).to.equal('700');
    expect(track.getAttribute('aria-valuetext')).to.equal('0:30 of 11:40');
    expect(muts.filter(m => m === 'aria-label' || m === 'aria-valuemin' || m === 'aria-disabled'), 'unchanged values are not rewritten').to.deep.equal([]);
  });
});

describe('player keys are scoped to the player', () => {
  let player, focused, off;
  const mkPlayer = async ({scoped = true} = {}) => {
    const st = {playing: cell(false), position: cell(100), duration: cell(600), rate: cell(1), title: cell('Book')};
    tr = {...st, play() { st.playing.setValue(true); }, pause() { st.playing.setValue(false); }, seek(v) { st.position.setValue(v); }, setRate(r) { st.rate.setValue(r); }};
    host = document.createElement('div');
    host.innerHTML = '<div id="page" style="height:3000px"></div><div id="player"><div id="title" tabindex="0">Title</div><button id="b">b</button></div>';
    document.body.append(host);
    player = host.querySelector('#player');
    off = ui.flags.track(player, 'player');
    focused = scoped ? ui.flags.cell('player.focused') : undefined;
    offs = [media.attach(tr, {focused}), off];
    document.activeElement?.blur();
    scrollTo(0, 0);
  };
  afterEach(() => scrollTo(0, 0));
  const keydowns = [];
  const watch = e => keydowns.push({key: e.key, prevented: e.defaultPrevented});

  it('the focused cell drops the moment focus leaves the player, so a Space straight after a click outside scrolls', async () => {
    await mkPlayer();
    host.insertAdjacentHTML('beforeend', '<p id="prose" style="margin:0;padding:20px">prose</p>');
    const seen = [];
    const spy = e => { if (!e.relatedTarget) seen.push(focused.getValue()); }; // runs after the flags' own focusout handler, before any timer
    document.addEventListener('focusout', spy, true);
    try {
      host.querySelector('#title').scrollIntoView({block: 'center'});
      const t = host.querySelector('#title').getBoundingClientRect();
      await mouse('click', t.left + 5, t.top + 5);
      expect(focused.getValue(), 'focus is in the player').to.equal(true);
      const p = host.querySelector('#prose').getBoundingClientRect();
      await mouse('click', p.left + 5, p.top + 5);
      expect(seen.at(-1), 'already false inside the focusout that left the player').to.equal(false);
    } finally { document.removeEventListener('focusout', spy, true); }
  });

  it('Space scrolls the page when focus is outside the player, and toggles when it is inside', async () => {
    await mkPlayer();
    window.addEventListener('keydown', watch);
    keydowns.length = 0;
    try {
      document.body.focus();
      await sendKeys({press: 'Space'});
      await sleep(60);
      expect(tr.playing.getValue(), 'Space outside the player does not start it').to.equal(false);
      expect(keydowns.at(-1).prevented, 'and the page\'s own scrolling is left alone').to.equal(false);
      expect(window.scrollY, 'the page scrolled').to.be.above(0);
      scrollTo(0, 0);
      host.querySelector('#title').focus();
      await sendKeys({press: 'Space'});
      expect(await until(() => tr.playing.getValue())).to.equal(true);
      expect(keydowns.at(-1).prevented).to.equal(true);
    } finally { window.removeEventListener('keydown', watch); }
  });

  it('the arrows seek only from inside the player; Shift takes the big step; K and J and L work from anywhere', async () => {
    await mkPlayer();
    const pos = () => tr.position.getValue();
    document.body.focus();
    await sendKeys({press: 'ArrowRight'});
    await sleep(50);
    expect(pos(), 'an arrow outside leaves the position alone').to.equal(100);
    host.querySelector('#title').focus();
    await sendKeys({press: 'ArrowRight'});
    expect(await until(() => pos() === 110)).to.equal(true);
    await sendKeys({press: 'ArrowLeft'});
    expect(await until(() => pos() === 100), 'symmetric: back is the same ten').to.equal(true);
    await sendKeys({press: 'Shift+ArrowRight'});
    expect(await until(() => pos() === 130)).to.equal(true);
    document.activeElement.blur();
    await sendKeys({press: 'l'});
    expect(await until(() => pos() === 140), 'L skips from anywhere').to.equal(true);
    await sendKeys({press: 'j'});
    expect(await until(() => pos() === 130)).to.equal(true);
    await sendKeys({press: 'k'});
    expect(await until(() => tr.playing.getValue()), 'K toggles from anywhere').to.equal(true);
  });

  it('without a `focused` cell the page keeps Space and the arrows altogether', async () => {
    await mkPlayer({scoped: false});
    host.querySelector('#title').focus();
    await sendKeys({press: 'ArrowRight'});
    await sendKeys({press: 'Space'});
    await sleep(60);
    expect(tr.position.getValue()).to.equal(100);
    expect(tr.playing.getValue()).to.equal(false);
  });
});

describe('media chrome: tooltips, key names, the speed radio group, motion, RTL', () => {
  it('transport tooltips placed below never cover the scrubber, and media keys read as words', async () => {
    await setup();
    host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:50px;top:200px;width:400px';
    host.innerHTML = '<x3ui-player-scrubber style="width:400px"></x3ui-player-scrubber><button class="x3-quiet" id="b" data-tip-placement="bottom" data-command="player.toggle"></button><button class="x3-quiet" id="c" data-command="player.forward"></button>';
    document.body.append(host); wire(host);
    ui.commands.bindAll(host);
    await sleep(60);
    const scrub = host.querySelector('x3ui-player-scrubber').getBoundingClientRect();
    const tipEl = () => document.querySelector('x3ui-tooltip');
    const b = host.querySelector('#b').getBoundingClientRect();
    await mouse('move', b.left + b.width / 2, b.top + b.height / 2);
    expect(await until(() => tipEl()?.matches(':popover-open'), 4000)).to.equal(true);
    const t = tipEl().getBoundingClientRect();
    expect(t.top, 'below the button').to.be.at.least(b.bottom);
    expect(t.top >= scrub.bottom || t.bottom <= scrub.top, 'clear of the scrubber').to.equal(true);
    const label = tipEl().shadowRoot.textContent;
    expect(label).to.include('Media Play Pause');
    expect(label).to.not.include('MediaPlayPause');
    await mouse('move', 5, 5);
    await until(() => !tipEl().matches(':popover-open'), 2000);
    // control: with no preference the tooltip opens above, which is where the scrubber is
    const c = host.querySelector('#c').getBoundingClientRect();
    await mouse('move', c.left + c.width / 2, c.top + c.height / 2);
    expect(await until(() => tipEl()?.matches(':popover-open'), 4000)).to.equal(true);
    expect(tipEl().getBoundingClientRect().bottom, 'the default placement is above the button').to.be.at.most(c.top + 1);
    await mouse('move', 5, 5);
  });

  describe('the speed radio group', () => {
    let group;
    const radios = () => [...group.querySelectorAll('[role=radio]')];
    const mountGroup = async (dir = 'ltr') => {
      await setup();
      // arrows would seek if the radios did not keep them: bind the arrow keys everywhere, as an app owning the page would
      offs.push(media.attach(tr, {focused: {onDirty: () => () => {}, getValue: () => true}}));
      host = document.createElement('div');
      host.dir = dir;
      host.innerHTML = '<div id="g"></div>';
      document.body.append(host);
      group = host.querySelector('#g');
      offs.push(media.radios(group, tr));
      await sleep(40);
    };

    it('is a radiogroup of radios: named, one checked, roving tab stop', async () => {
      await mountGroup();
      expect(group.getAttribute('role')).to.equal('radiogroup');
      expect(group.getAttribute('aria-label')).to.equal('Speed');
      expect(radios().map(r => r.textContent)).to.deep.equal(['0.8×', '1×', '1.25×', '1.5×', '2×']);
      expect(radios().map(r => r.getAttribute('aria-checked'))).to.deep.equal(['false', 'true', 'false', 'false', 'false']);
      expect(radios().map(r => r.tabIndex)).to.deep.equal([-1, 0, -1, -1, -1]);
      expect(radios().some(r => r.hasAttribute('aria-pressed'))).to.equal(false);
    });

    it('arrows move and select, Home and End jump, they wrap, and the player does not seek', async () => {
      await mountGroup();
      await mouse('down', 5, 5); await mouse('up', 5, 5);
      radios()[1].focus();
      await sendKeys({press: 'ArrowRight'});
      expect(await until(() => audio.playbackRate === 1.25)).to.equal(true);
      expect(document.activeElement).to.equal(radios()[2]);
      expect(radios()[2].getAttribute('aria-checked')).to.equal('true');
      expect(radios()[2].tabIndex).to.equal(0);
      await sendKeys({press: 'ArrowDown'});
      expect(await until(() => audio.playbackRate === 1.5)).to.equal(true);
      await sendKeys({press: 'End'});
      expect(await until(() => audio.playbackRate === 2)).to.equal(true);
      await sendKeys({press: 'ArrowRight'});
      expect(await until(() => audio.playbackRate === 0.8), 'wraps').to.equal(true);
      await sendKeys({press: 'ArrowLeft'});
      expect(await until(() => audio.playbackRate === 2)).to.equal(true);
      await sendKeys({press: 'Home'});
      expect(await until(() => audio.playbackRate === 0.8)).to.equal(true);
      expect(audio.currentTime, 'the arrows never reached the seek keys').to.be.below(0.3);
    });

    it('in a right-to-left row each speed label still reads "1.25×", not "×1.25"', async () => {
      await mountGroup('rtl');
      const b = radios()[2], node = b.firstChild;
      expect(node.textContent).to.equal('1.25×');
      const at = i => { const g = document.createRange(); g.setStart(node, i); g.setEnd(node, i + 1); return g.getBoundingClientRect().left; };
      expect(at(0), 'the number is left of the ×').to.be.below(at(node.textContent.length - 1));
    });

    it('a click selects; in a right-to-left row the arrows follow what you see', async () => {
      await mountGroup('rtl');
      radios()[3].click();
      expect(await until(() => audio.playbackRate === 1.5)).to.equal(true);
      expect(await until(() => radios()[3].getAttribute('aria-checked') === 'true')).to.equal(true);
      radios()[3].focus();
      await sendKeys({press: 'ArrowLeft'});
      expect(await until(() => audio.playbackRate === 2), 'left is visually onward in a right-to-left row').to.equal(true);
    });
  });

  describe('motion, colour and halo', () => {
    const mountScrubber = async () => {
      await setup();
      host = document.createElement('div');
      host.style.cssText = 'position:fixed;left:50px;top:200px;width:400px';
      host.innerHTML = '<x3ui-player-scrubber style="width:400px"></x3ui-player-scrubber>';
      document.body.append(host); wire(host);
      await sleep(40);
      const s = host.querySelector('x3ui-player-scrubber');
      return {s, knob: s.shadowRoot.querySelector('.knob'), rail: s.shadowRoot.querySelector('.rail'), fill: s.shadowRoot.querySelector('.fill')};
    };
    afterEach(() => executeServerCommand('media', {reducedMotion: 'no-preference'}));

    it('the knob\'s grow-on-drag animates normally, and not at all under reduced motion', async () => {
      const {knob, s} = await mountScrubber();
      const dur = () => getComputedStyle(knob).transitionDuration;
      expect(dur()).to.equal('0.12s');
      await executeServerCommand('media', {reducedMotion: 'reduce'});
      expect(await until(() => dur() === '0s'), 'duration multiplied by --x3-motion-scale').to.equal(true);
      const r = s.shadowRoot.querySelector('.track').getBoundingClientRect();
      await mouse('down', r.left + 10, r.top + 20);
      await mouse('move', r.left + 100, r.top + 20);
      expect(getComputedStyle(knob).scale, 'grown at once, no in-between frames').to.equal('1.3');
      await mouse('up', r.left + 100, r.top + 20);
    });

    it('played and unplayed differ by more than hue: the rail is lighter and thinner than the fill', async () => {
      const {rail, fill} = await mountScrubber();
      expect(rail.getBoundingClientRect().height).to.be.below(fill.getBoundingClientRect().height);
      expect(getComputedStyle(rail).backgroundColor).to.not.equal(getComputedStyle(fill).backgroundColor);
    });

    it('the knob\'s halo is a gap in the rails, so it follows whatever surface is behind it (--x3-scrubber-halo paints it instead)', async () => {
      const {s, knob, rail, fill} = await mountScrubber();
      host.style.background = 'rgb(10, 20, 30)';
      for (const part of [rail, fill]) expect(getComputedStyle(part).maskImage, 'the rails are cut out around the knob').to.include('radial-gradient');
      const cut = getComputedStyle(rail).maskImage;
      expect(getComputedStyle(knob).boxShadow, 'no painted ring by default').to.match(/rgba\(0, 0, 0, 0\)|transparent/);
      s.style.setProperty('--x3-scrubber-halo', 'rgb(1, 2, 3)');
      expect(getComputedStyle(knob).boxShadow).to.include('rgb(1, 2, 3)');
    });

    const rgb = c => { const x = document.createElement('canvas').getContext('2d', {willReadFrequently: true}); x.fillStyle = '#000'; x.fillStyle = c; x.fillRect(0, 0, 1, 1); return [...x.getImageData(0, 0, 1, 1).data].slice(0, 3); };
    const lum = ([r, g, b]) => [r, g, b].map(v => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
    const contrast = (a, b) => { const [x, y] = [lum(rgb(a)), lum(rgb(b))].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
    for (const scheme of ['light', 'dark']) {
      it(`the unplayed rail has 3:1 against the page in ${scheme}, and the fill is still a different, thicker line`, async () => {
        const {rail, fill} = await mountScrubber();
        document.documentElement.style.colorScheme = scheme;
        try {
          await sleep(30);
          const bg = getComputedStyle(document.documentElement).backgroundColor;
          expect(contrast(getComputedStyle(rail).backgroundColor, bg), `${scheme} rail vs ${bg}`).to.be.at.least(3);
          expect(getComputedStyle(fill).backgroundColor).to.not.equal(getComputedStyle(rail).backgroundColor);
          expect(fill.getBoundingClientRect().height).to.be.above(rail.getBoundingClientRect().height);
        } finally { document.documentElement.style.colorScheme = ''; }
      });
    }
    for (const [scheme, min] of [['light', 2], ['dark', 1.5]]) {
      it(`the played fill and the unplayed rail differ in lightness in ${scheme}, not only in thickness (${min}:1)`, async () => {
        const {rail, fill, knob} = await mountScrubber();
        document.documentElement.style.colorScheme = scheme;
        try {
          await sleep(30);
          const bg = getComputedStyle(document.documentElement).backgroundColor, bgOf = e => getComputedStyle(e).backgroundColor;
          expect(contrast(bgOf(fill), bgOf(rail)), `${scheme} fill vs rail`).to.be.at.least(min);
          expect(contrast(bgOf(fill), bg), `${scheme} fill vs page`).to.be.at.least(3);
          expect(contrast(bgOf(rail), bg), `${scheme} rail vs page`).to.be.at.least(3);
          expect(bgOf(knob)).to.equal(bgOf(fill));
        } finally { document.documentElement.style.colorScheme = ''; }
      });
    }
  });

  it('RTL: the demo\'s transport keeps left-to-right order and its icons are not mirrored; the layout around it mirrors', async () => {
    const panels = [];
    mediaDemo({property: () => ({subscribe: fn => { fn(false); return {unsubscribe() {}}; }}), panel: (n, f) => panels.push(f)});
    const ac = new AbortController(), wrap = document.createElement('div');
    wrap.dir = 'rtl';
    wrap.style.cssText = 'position:absolute;top:0;left:0;width:420px;background:Canvas;color:CanvasText';
    document.body.append(wrap);
    const container = document.createElement('div');
    wrap.append(container);
    try {
      panels[0](container, ac.signal);
      await sleep(250);
      const x = n => container.querySelector(`[data-command="player.${n}"]`).getBoundingClientRect().left;
      expect(x('prev') < x('back') && x('back') < x('toggle') && x('toggle') < x('forward') && x('forward') < x('next'), 'previous ... next, left to right').to.equal(true);
      for (const n of ['prev', 'back', 'forward', 'next']) {
        const icon = container.querySelector(`[data-command="player.${n}"] x3ui-icon`);
        expect(icon, `${n} has an icon`).to.not.equal(null);
        expect(getComputedStyle(icon).transform, `${n} is not flipped`).to.be.oneOf(['none', 'matrix(1, 0, 0, 1, 0, 0)']);
      }
      const scrub = container.querySelector('x3ui-player-scrubber').shadowRoot.querySelector('.track');
      expect(getComputedStyle(scrub).direction, 'time runs left to right').to.equal('ltr');
      const speed = container.querySelector('#rates');
      expect(speed.getBoundingClientRect().right - speed.firstElementChild.getBoundingClientRect().right, 'the speed row beside it does mirror (starts at the right)').to.be.below(4);
    } finally { ac.abort(); wrap.remove(); }
  });
});

describe('the media demo: focus, RTL readout, checked speed', () => {
  let wrap, ac;
  const mountDemo = async dir => {
    const panels = [];
    mediaDemo({property: () => ({subscribe: fn => { fn(false); return {unsubscribe() {}}; }}), panel: (n, f) => panels.push(f)});
    ac = new AbortController();
    wrap = document.createElement('div');
    wrap.dir = dir;
    wrap.style.cssText = 'position:absolute;top:0;left:0;width:420px;background:Canvas;color:CanvasText';
    document.body.append(wrap);
    const container = document.createElement('div');
    wrap.append(container);
    panels[0](container, ac.signal);
    await sleep(250);
    return container;
  };
  afterEach(() => { ac?.abort(); wrap?.remove(); });

  it('clicking the player\'s own text puts focus in it, so Space and the arrows act on the player', async () => {
    const c = await mountDemo('ltr');
    const title = c.querySelector('.now b'), toggle = c.querySelector('[data-command="player.toggle"]');
    const r = title.getBoundingClientRect();
    await mouse('click', r.left + r.width / 2, r.top + r.height / 2);
    expect(c.querySelector('.pl').contains(document.activeElement), 'focus is inside the player').to.equal(true);
    expect(document.activeElement.matches('body'), 'not dropped on the body').to.equal(false);
    const before = toggle.getAttribute('aria-label') ?? toggle.textContent;
    await sendKeys({press: 'Space'});
    expect(await until(() => (toggle.getAttribute('aria-label') ?? toggle.textContent) !== before), 'Space toggled playback').to.equal(true);
    await sendKeys({press: 'Space'});
  });

  it('in RTL the readout still reads elapsed / total from left to right', async () => {
    const c = await mountDemo('rtl');
    const time = c.querySelector('#time');
    // the duration arrives with the audio's metadata: wait for it rather than racing it under load
    expect(await until(() => /^0:00 \/ 1:30$/.test(time.firstChild?.textContent ?? '')), 'the duration loaded').to.equal(true);
    const node = time.firstChild;
    expect(getComputedStyle(time).direction).to.equal('ltr');
    const at = i => { const g = document.createRange(); g.setStart(node, i); g.setEnd(node, i + 1); return g.getBoundingClientRect().left; };
    expect(at(0), 'elapsed is on the left').to.be.below(at(node.textContent.length - 1));
  });

  it('the checked speed has a cue besides text colour: a fill and an underline bar', async () => {
    const c = await mountDemo('ltr');
    const on = c.querySelector('#rates [aria-checked=true]'), off = c.querySelector('#rates [aria-checked=false]');
    expect(getComputedStyle(on).backgroundColor).to.not.equal(getComputedStyle(off).backgroundColor);
    expect(getComputedStyle(on).boxShadow).to.not.equal('none');
    expect(getComputedStyle(off).boxShadow).to.equal('none');
  });
});
