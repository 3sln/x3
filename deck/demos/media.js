import {adopt} from './adopt.js';
import {explain} from './explain.js';
import {spine} from './spine.js';
import {fromMediaElement, snapshot, install} from '@3sln/ui/media';
import {derive} from '@3sln/dodo/reactive';

// A small audiobook player: one <audio> element (a generated 90 s tone in three 30 s chapters, no files)
// wrapped in a transport. The buttons, keys, scrubber, speed control and the OS media controls are all
// driven by that one transport, through the player commands.
const wav = seconds => {
  const rate = 8000, n = seconds * rate, b = new DataView(new ArrayBuffer(44 + n));
  const put = (o, t) => [...t].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
  put(0, 'RIFF'); b.setUint32(4, 36 + n, true); put(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true);
  b.setUint32(24, rate, true); b.setUint32(28, rate, true); b.setUint16(32, 1, true); b.setUint16(34, 8, true); put(36, 'data'); b.setUint32(40, n, true);
  for (let i = 0; i < n; i++) b.setUint8(44 + i, 128 + Math.round(6 * Math.sin((2 * Math.PI * (220 + 110 * Math.floor(i / rate / 30)) * i) / rate)));
  return URL.createObjectURL(new Blob([b], {type: 'audio/wav'}));
};
const SAY = {toggle: 'Play/pause', back: 'Back 10 seconds', forward: 'Forward 30 seconds', next: 'Next chapter', prev: 'Previous chapter', seek: 'A seek', rate: 'The speed change'};
const FROM = {key: 'from the keyboard', control: 'from a button', scrubber: 'from the scrubber'};

export default driver => {
  driver.panel('Player', (container, signal) => {
    const ui = adopt(container), {commands} = spine(ui), media = install(ui, {commands});
    const {steps, narrate} = explain(container);
    container.append(steps(
      'Press <b>Play</b>. The time, the scrubber and your system\'s media controls (lock screen, headset, media keys) all follow.',
      'Press <kbd>K</kbd> to pause, <kbd>J</kbd> and <kbd>L</kbd> to skip back and forward: the same commands as the buttons.',
      'Drag the scrubber: the tip previews the time, and it seeks once, when you let go.',
      'Pause from your system\'s media controls: the page follows them too.'));
    const app = document.createElement('div');
    app.innerHTML = `
      <style>
        .pl{display:grid;gap:var(--x3-space-2);max-inline-size:30rem;padding:var(--x3-space-3);border:1px solid var(--x3-line);border-radius:var(--x3-radius-3);font-size:var(--x3-text-sm)}
        .pl .row{display:flex;gap:var(--x3-space-1);align-items:center;flex-wrap:wrap}
        .pl .now{display:flex;justify-content:space-between;gap:var(--x3-space-2);font-variant-numeric:tabular-nums;color:var(--x3-fg-muted)} .pl .now b{color:var(--x3-fg)}
      </style>
      <div class="pl">
        <div class="now"><span><b>Three Tones</b> · <span id="chapter"></span></span><span id="time"></span></div>
        <x3ui-media-scrubber></x3ui-media-scrubber>
        <div class="row"><button class="x3-quiet" data-command="player.prev"></button><button class="x3-quiet" data-command="player.back"></button>
          <button class="x3-primary" data-command="player.toggle"></button>
          <button class="x3-quiet" data-command="player.forward"></button><button class="x3-quiet" data-command="player.next"></button></div>
        <div class="row" id="rates" role="group" aria-label="Speed"></div>
      </div>`;
    container.append(app);
    const say = narrate(), q = s => app.querySelector(s);
    const audio = Object.assign(new Audio(), {src: wav(90), title: 'Three Tones', preload: 'auto'});
    const chapters = [0, 30, 60], chapterAt = t => chapters.findLastIndex(c => c <= t + 0.5);
    const base = fromMediaElement(audio);
    // a transport may add what the element cannot know: chapters here
    const tr = Object.assign(base, {
      next() { const c = chapters.find(x => x > audio.currentTime + 0.5); if (c != null) base.seek(c); },
      prev() { base.seek(chapters.findLast(x => x < audio.currentTime - 3) ?? 0); },
    });
    const offs = [() => base.dispose(), media.commands(tr, {quick: {toggle: 99, seek: 85}}), media.session(tr, {policy: 'chapter'}), commands.bindAll(app)];
    for (const o of commands.get('player.rate').options) {
      const b = q('#rates').appendChild(Object.assign(document.createElement('button'), {className: 'x3-quiet', value: o.value, textContent: o.label}));
      offs.push(commands.bind(b, 'player.rate'));
    }
    let lastRun = 0, wasPlaying = false;
    const onInvoke = ({detail: d}) => {
      const verb = d.name.replace(/^player\./, '');
      if (!SAY[verb]) return;
      lastRun = performance.now();
      say(`${SAY[verb]} ran ${FROM[d.source] ?? 'from the nook or palette'}. Every surface changed with it, because they all read one transport.`);
    };
    commands.addEventListener('invoke', onInvoke);
    // the transport is cells: the time line follows them like every command does
    const now = derive([tr.playing, tr.position, tr.duration], () => snapshot(tr));
    const paint = () => {
      const s = now.getValue(), f = x => ui.i18n.duration(container, x);
      q('#time').textContent = `${f(s.position)} / ${f(s.duration)}`;
      q('#chapter').textContent = `Chapter ${chapterAt(s.position) + 1} of 3`;
      // a play state change no command asked for came from outside the page (or the end of the book)
      if (s.playing !== wasPlaying) {
        const at = performance.now(), {playing} = s;
        setTimeout(() => { if (lastRun < at - 50 && !signal.aborted) say(audio.ended ? 'The end of the book.' : `${playing ? 'Playing' : 'Paused'} from your system's media controls: the page follows the same transport.`); }, 300);
      }
      wasPlaying = s.playing;
    };
    offs.push(now.onDirty(paint)); paint();
    signal.addEventListener('abort', () => {
      audio.pause(); URL.revokeObjectURL(audio.src); audio.removeAttribute('src');
      commands.removeEventListener('invoke', onInvoke);
      offs.forEach(f => f());
      container.replaceChildren();
    });
  });
};
