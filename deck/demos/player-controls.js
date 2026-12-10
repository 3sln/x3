import {fillMenu} from '@3sln/x3';
import {adopt} from './adopt.js';
import {explain} from './explain.js';
import {fromMediaElement, snapshot, install, RATES} from '@3sln/x3/player-controls';
import {derive} from '@3sln/dodo/reactive';

// A small audiobook player: one <audio> element (a generated 90 s tone in three 30 s chapters, no files)
// wrapped in a transport. The scrubber, the speed control and the OS media controls talk to that transport
// directly; the buttons and keys are the demo's own commands, registered for this one transport.
const wav = seconds => {
  const rate = 8000, n = seconds * rate, b = new DataView(new ArrayBuffer(44 + n));
  const put = (o, t) => [...t].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
  put(0, 'RIFF'); b.setUint32(4, 36 + n, true); put(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true);
  b.setUint32(24, rate, true); b.setUint32(28, rate, true); b.setUint16(32, 1, true); b.setUint16(34, 8, true); put(36, 'data'); b.setUint32(40, n, true);
  for (let i = 0; i < n; i++) b.setUint8(44 + i, 128 + Math.round(6 * Math.sin((2 * Math.PI * (220 + 110 * Math.floor(i / rate / 30)) * i) / rate)));
  return URL.createObjectURL(new Blob([b], {type: 'audio/wav'}));
};

export default driver => {
  driver.panel('Player', (container, signal) => {
    const ui = adopt(container), {commands, flags} = ui, media = install(ui);
    const {hint} = explain(container);
    container.append(hint('Keys: <kbd>K</kbd> plays and pauses, <kbd>J</kbd> and <kbd>L</kbd> skip 10 seconds; <kbd>Space</kbd> and the arrows work once you click the player.'));
    const app = document.createElement('div');
    app.innerHTML = `
      <style>
        .pl:focus{outline:none}
        .pl{display:grid;grid-template-columns:minmax(0,1fr);gap:var(--x3-space-2);max-inline-size:30rem;font-size:var(--x3-text-sm)}
        .pl .row{display:flex;gap:var(--x3-space-1);align-items:center;flex-wrap:wrap}
        .pl .transport{flex-wrap:nowrap;gap:0;justify-content:center;direction:ltr}
        .pl .transport button{flex:0 1 auto;min-inline-size:2.75rem;padding-inline:0}
        .pl #rates{flex-wrap:nowrap;gap:0}
        .pl #rates button{flex:1 1 0;min-inline-size:0;padding-inline:.25rem}
        .pl #rates [aria-checked=true]{background-color:var(--x3-surface-2)}
        .pl #ratebtn{display:none}
        @media (pointer:coarse) and (not (pointer:fine)){.pl #rates{display:none}.pl #ratebtn{display:inline-flex;justify-self:center}}
        .pl .now{display:flex;flex-wrap:wrap;justify-content:space-between;gap:var(--x3-space-2);font-variant-numeric:tabular-nums;color:var(--x3-fg-muted)} .pl .now b{color:var(--x3-fg)}
      </style>
      <div class="pl" tabindex="-1">
        <div class="now"><span><b>Three Tones</b> · <span id="chapter"></span></span><span id="time" style="white-space:nowrap;direction:ltr;unicode-bidi:isolate"></span></div>
        <x3-player-scrubber></x3-player-scrubber>
        <div class="row transport"><button class="x3-quiet" data-command="player.prev"></button><button class="x3-quiet" data-command="player.back"></button>
          <button class="x3-primary" data-command="player.toggle"></button>
          <button class="x3-quiet" data-command="player.forward"></button><button class="x3-quiet" data-command="player.next"></button></div>
        <div class="row" id="rates"></div>
        <button class="x3-secondary" id="ratebtn" popovertarget="ratemenu"></button><x3-menu id="ratemenu" label="Speed" placement="top"></x3-menu>
      </div>`;
    container.append(app);
    const q = s => app.querySelector(s);
    const audio = Object.assign(new Audio(), {src: wav(90), title: 'Three Tones', preload: 'auto'});
    const chapters = [0, 30, 60], chapterAt = t => chapters.findLastIndex(c => c <= t + 0.5);
    const base = fromMediaElement(audio);
    // a transport may add what the element cannot know: chapters here
    const tr = Object.assign(base, {
      next() { const c = chapters.find(x => x > audio.currentTime + 0.5); if (c != null) base.seek(c); },
      prev() { base.seek(chapters.findLast(x => x < audio.currentTime - 3) ?? 0); },
    });
    // the plain controls: they need only the transport
    q('x3-player-scrubber').transport = tr;
    const offs = [() => base.dispose(), media.session(tr, {policy: 'chapter'}), media.radios(q('#rates'), tr)];
    // the app's own commands for this player: buttons, keys, the palette and the nook run the same verbs.
    // Space and the arrows act only while focus is in the player, so the page keeps scrolling otherwise.
    const focused = flags.cell('player.focused'), playing = tr.playing, step = d => tr.seek(Math.max(0, tr.position.getValue() + d));
    offs.push(flags.track(app, 'player'), commands.register([
      {name: 'player.toggle', label: derive([playing], p => (p ? 'Pause' : 'Play')), icon: derive([playing], p => (p ? 'pause' : 'play')), quick: 99,
        keys: ['K', 'MediaPlayPause', {keys: ['Space'], when: focused}], run: () => (playing.getValue() ? tr.pause() : tr.play())},
      {name: 'player.back', label: 'Back 10 seconds', icon: 'replay', repeat: true, keys: ['J', {keys: ['ArrowLeft'], when: focused}], run: () => step(-10)},
      {name: 'player.forward', label: 'Forward 10 seconds', icon: 'forward-skip', repeat: true, keys: ['L', {keys: ['ArrowRight'], when: focused}], run: () => step(10)},
      {name: 'player.prev', label: 'Previous chapter', icon: 'skip-back', run: () => tr.prev()},
      {name: 'player.next', label: 'Next chapter', icon: 'skip-forward', run: () => tr.next()},
    ].map(d => ({group: 'Player', ...d}))), commands.bindAll(app));
    // a phone: the speed is one button (the current rate) that opens the choices as a sheet, not a row of five
    const menu = q('#ratemenu'), rateBtn = q('#ratebtn'), x = r => `${ui.i18n.number(container, r)}×`;
    const paintRate = () => {
      const cur = tr.rate.getValue();
      rateBtn.textContent = x(cur);
      rateBtn.setAttribute('aria-label', `Speed: ${x(cur)}`);
      fillMenu(menu, RATES.map(r => ({label: x(r), checked: r === cur, run: () => tr.setRate(r)})));
    };
    offs.push(tr.rate.onDirty(paintRate)); paintRate();
    // the transport is cells: the time line follows them like every command does
    const now = derive([tr.playing, tr.position, tr.duration], () => snapshot(tr));
    const paint = () => {
      const s = now.getValue(), f = x => ui.i18n.duration(container, x);
      q('#time').textContent = `${f(s.position)} / ${f(s.duration)}`;
      q('#chapter').textContent = `Chapter ${chapterAt(s.position) + 1} of 3`;
    };
    offs.push(now.onDirty(paint)); paint();
    signal.addEventListener('abort', () => {
      audio.pause(); URL.revokeObjectURL(audio.src); audio.removeAttribute('src');
      offs.forEach(f => f());
      container.replaceChildren();
    });
  });
};
