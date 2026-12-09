import {fillMenu} from '@3sln/ui';
import {adopt} from './adopt.js';
import {explain} from './explain.js';
import {commandSystem} from './command-system.js';
import {fromMediaElement, snapshot, install, RATES} from '@3sln/ui/player-controls';
import {playerCommands} from '@3sln/ui/player-controls/commands';
import {derive} from '@3sln/dodo/reactive';

// A small audiobook player: one <audio> element (a generated 90 s tone in three 30 s chapters, no files)
// wrapped in a transport. The scrubber, the speed control and the OS media controls talk to that transport
// directly; the buttons and keys are player commands (the optional command-system layer) over the same transport.
const wav = seconds => {
  const rate = 8000, n = seconds * rate, b = new DataView(new ArrayBuffer(44 + n));
  const put = (o, t) => [...t].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
  put(0, 'RIFF'); b.setUint32(4, 36 + n, true); put(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true);
  b.setUint32(24, rate, true); b.setUint32(28, rate, true); b.setUint16(32, 1, true); b.setUint16(34, 8, true); put(36, 'data'); b.setUint32(40, n, true);
  for (let i = 0; i < n; i++) b.setUint8(44 + i, 128 + Math.round(6 * Math.sin((2 * Math.PI * (220 + 110 * Math.floor(i / rate / 30)) * i) / rate)));
  return URL.createObjectURL(new Blob([b], {type: 'audio/wav'}));
};
const SAY = {toggle: 'Play/pause', back: 'Back 10 seconds', forward: 'Forward 10 seconds', backBig: 'Back 30 seconds', forwardBig: 'Forward 30 seconds', next: 'Next chapter', prev: 'Previous chapter', seek: 'A seek', rate: 'The speed change'};
const FROM = {key: 'from the keyboard', control: 'from a button'};

export default driver => {
  driver.panel('Player', (container, signal) => {
    const ui = adopt(container), {commands, flags} = commandSystem(ui), media = install(ui);
    const {steps, narrate} = explain(container);
    container.append(steps(
      'Press <b>Play</b>. The time, the scrubber and your system\'s media controls (lock screen, headset, media keys) all follow.',
      'With a keyboard, press <kbd>K</kbd> to pause, <kbd>J</kbd> and <kbd>L</kbd> to skip 10 seconds (<kbd>Shift</kbd> for 30): the same commands as the buttons. <kbd>Space</kbd> and the arrow keys work while focus is in the player: click anywhere on it, even the title.',
      'Drag the scrubber with a finger or the mouse: the time bubble follows (above your finger), <kbd>Esc</kbd> cancels, and it seeks once, when you let go. With a mouse, hover the scrubber to see the time under the pointer.',
      'Long-press a button with a finger, or hover it with a mouse, to see its name; on a phone the name stays for a moment after you lift.',
      'Pause from your system\'s media controls: the page follows them too.'));
    const app = document.createElement('div');
    app.innerHTML = `
      <style>
        .pl:focus{outline:none}
        .pl{display:grid;grid-template-columns:minmax(0,1fr);gap:var(--x3-space-2);max-inline-size:30rem;padding:var(--x3-space-3);border:1px solid var(--x3-line);border-radius:var(--x3-radius-3);font-size:var(--x3-text-sm)}
        .pl .row{display:flex;gap:var(--x3-space-1);align-items:center;flex-wrap:wrap}
        .pl .transport{flex-wrap:nowrap;gap:0;justify-content:center;direction:ltr}
        .pl .transport button{flex:0 1 auto;min-inline-size:2.75rem;padding-inline:0}
        .pl #rates{flex-wrap:nowrap;gap:0}
        .pl #rates button{flex:1 1 0;min-inline-size:0;padding-inline:.25rem}
        .pl #rates [aria-checked=true]{background-color:var(--x3-surface-2);box-shadow:inset 0 -.15rem 0 currentColor}
        .pl #ratebtn{display:none}
        @media (pointer:coarse) and (not (pointer:fine)){.pl #rates{display:none}.pl #ratebtn{display:inline-flex;justify-self:center}}
        .pl .now{display:flex;flex-wrap:wrap;justify-content:space-between;gap:var(--x3-space-2);font-variant-numeric:tabular-nums;color:var(--x3-fg-muted)} .pl .now b{color:var(--x3-fg)}
      </style>
      <div class="pl" tabindex="-1">
        <div class="now"><span><b>Three Tones</b> · <span id="chapter"></span></span><span id="time" style="white-space:nowrap;direction:ltr;unicode-bidi:isolate"></span></div>
        <x3ui-player-scrubber></x3ui-player-scrubber>
        <div class="row transport"><button class="x3-quiet" data-command="player.prev"></button><button class="x3-quiet" data-command="player.back"></button>
          <button class="x3-primary" data-command="player.toggle"></button>
          <button class="x3-quiet" data-command="player.forward"></button><button class="x3-quiet" data-command="player.next"></button></div>
        <div class="row" id="rates"></div>
        <button class="x3-secondary" id="ratebtn" popovertarget="ratemenu"></button><x3ui-menu id="ratemenu" label="Speed" placement="top"></x3ui-menu>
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
    // the plain controls: they need only the transport
    q('x3ui-player-scrubber').transport = tr;
    const offs = [() => base.dispose(), media.session(tr, {policy: 'chapter'}), media.radios(q('#rates'), tr)];
    // the optional command layer: buttons, keys, the palette and the nook run the same transport's verbs
    offs.push(playerCommands(ui, tr, {commands, quick: {toggle: 99, seek: 85}, focused: flags.cell('player.focused')}), commands.bindAll(app), flags.track(app, 'player'));
    // a phone: the speed is one button (the current rate) that opens the choices as a sheet, not a row of five
    const menu = q('#ratemenu'), rateBtn = q('#ratebtn'), x = r => `${ui.i18n.number(container, r)}×`;
    const paintRate = () => {
      const cur = tr.rate.getValue();
      rateBtn.textContent = x(cur);
      rateBtn.setAttribute('aria-label', `Speed: ${x(cur)}`);
      fillMenu(menu, RATES.map(r => ({label: x(r), checked: r === cur, run: () => tr.setRate(r)})));
    };
    offs.push(tr.rate.onDirty(paintRate)); paintRate();
    let lastRun = 0, wasPlaying = false;
    const onInvoke = ({detail: d}) => {
      const verb = d.name.replace(/^player\./, '');
      if (!SAY[verb]) return;
      lastRun = performance.now();
      say(`${SAY[verb]} ran ${FROM[d.source] ?? 'from the nook or palette'}. Every surface changed with it, because they all read one transport.`);
    };
    commands.addEventListener('invoke', onInvoke);
    // the scrubber is not a command: it seeks the transport itself
    app.addEventListener('x3ui-scrub', () => { lastRun = performance.now(); say('A seek ran from the scrubber. Every surface changed with it, because they all read one transport.'); }, {signal});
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
