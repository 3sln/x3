import {adopt} from './adopt.js';
import {fromMediaElement, mediaCommands, mediaSession} from '@3sln/ui/media';

// A real <audio> element (a generated 90 s quiet tone, no files) adapted to a Transport, then given
// player commands, the page's media session and a scrubber. Press k, j, l or the arrow keys, drag
// the scrubber, or use the hardware media keys: all of them run the same commands.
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
    const ui = adopt(container);
    container.innerHTML = `
      <style>
        .md{font:13px system-ui;display:grid;gap:10px;max-width:30rem}
        .md .row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
        .md button{font:inherit;padding:4px 10px;min-height:2rem}
        .md button.x3-unavailable{opacity:.5}
        .md button[aria-pressed=true]{background:#4a6fd833}
        .md output{font-variant-numeric:tabular-nums}
      </style>
      <div class="md">
        <div class="row">
          <button class="x3-quiet" data-command="player.back"></button>
          <button class="x3-quiet" data-command="player.toggle"></button>
          <button class="x3-quiet" data-command="player.forward"></button>
          <button class="x3-quiet" data-command="player.prev"></button>
          <button class="x3-quiet" data-command="player.next"></button>
          <output id="time"></output>
        </div>
        <x3ui-media-scrubber></x3ui-media-scrubber>
        <div class="row" id="rates"></div>
        <div>Keys: <output id="hints"></output>. Page media session: <output id="session">off</output></div>
      </div>`;
    const q = s => container.querySelector(s);
    const audio = Object.assign(new Audio(), {src: wav(90), title: 'Demo tone', preload: 'auto'});
    const chapters = [0, 30, 60].map((start, i) => ({start, title: `Chapter ${i + 1}`}));
    const base = fromMediaElement(audio);
    // A transport may add what the element cannot know: chapters here.
    const tr = Object.assign(base, {
      next() { const c = chapters.find(x => x.start > audio.currentTime); if (c) base.seek(c.start); },
      prev() { base.seek(chapters.findLast(x => x.start < audio.currentTime - 3)?.start ?? 0); },
    });
    const offs = [() => base.dispose(), mediaCommands(ui, tr, {quick: {toggle: 99, seek: 85}}), mediaSession(ui, tr, {policy: 'chapter'})];
    q('#session').textContent = navigator.mediaSession ? 'owned by this demo' : 'not supported here';
    offs.push(ui.commands.bindAll(container));
    for (const o of ui.commands.get('player.rate').options) {
      const b = Object.assign(document.createElement('button'), {className: 'x3-quiet', value: o.value, textContent: o.label});
      q('#rates').append(b);
      offs.push(ui.commands.bind(b, 'player.rate'));
    }
    const paint = () => {
      const s = tr.state(), f = x => ui.i18n.duration(container, x);
      q('#time').textContent = `${f(s.position)} / ${f(s.duration)}`;
      q('#hints').textContent = ['toggle', 'back', 'forward'].map(v => ui.commands.get(`player.${v}`).display.join(' / ')).join('  ·  ');
    };
    tr.addEventListener('change', paint); paint();
    signal.addEventListener('abort', () => {
      audio.pause(); audio.removeAttribute('src');
      tr.removeEventListener('change', paint);
      offs.forEach(f => f());
      container.replaceChildren();
    });
  });
};
