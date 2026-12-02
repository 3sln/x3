import {install} from '@3sln/ui';
import '@3sln/ui/nook';
import touch from '@3sln/ui/nook/touch';

// A tomo-like phone (an iframe, so the nook's fixed overlay and the strip stay inside the phone): a book
// list, a mini player with a real seek bar, and a tab bar whose last cell is the nook dock. The seek bar
// sits right where a sideways swipe from the nook travels; its counter proves it never sees that swipe.
// On a device without a touch screen the touch layer is attached by hand, so a mouse drag works too.
const PAGE = `
<style>
  html,body{margin:0;block-size:100%}
  body{font:14px/1.4 system-ui,sans-serif;background:var(--x3-bg);color:var(--x3-fg);overflow:hidden}
  x3ui-nook-frame{display:block;block-size:100%}
  .app{display:grid;grid-template-rows:auto 1fr auto auto;block-size:100dvh}
  header{padding:14px 16px 6px;font-weight:600;font-size:18px}
  .list{overflow:auto;padding:0 16px;display:grid;gap:10px;align-content:start}
  .book{display:flex;gap:12px;align-items:center;padding:10px;border-radius:12px;background:var(--x3-surface-2)}
  .book i{inline-size:40px;block-size:56px;border-radius:6px;background:var(--x3-accent-soft)}
  .player{padding:8px 16px 10px;border-block-start:1px solid var(--x3-line);display:grid;gap:6px;background:var(--x3-surface-1)}
  .row{display:flex;align-items:center;gap:10px}
  .row b{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .row small{color:var(--x3-fg-muted);font-variant-numeric:tabular-nums}
  .seek{position:relative;block-size:28px;touch-action:none;cursor:pointer}
  .seek::before{content:"";position:absolute;inset:12px 0;border-radius:2px;background:var(--x3-line)}
  .seek i{position:absolute;inset-block:12px;inset-inline-start:0;border-radius:2px;background:var(--x3-accent)}
  .seek b{position:absolute;inset-block-start:6px;inline-size:16px;block-size:16px;margin-inline-start:-8px;border-radius:50%;background:var(--x3-accent)}
  .seek:focus-visible{outline:2px solid var(--x3-focus);outline-offset:2px}
  .tabs{display:flex;border-block-start:1px solid var(--x3-line);padding:0 14px 6px;background:var(--x3-surface-1)}
  .tabs>*{flex:1;display:grid;place-items:center;min-block-size:3.25rem;color:inherit;text-decoration:none;font-size:12px}
  .tabs [aria-current]{color:var(--x3-accent-text)}
  x3ui-nook-frame:state(floating) .tabs{display:none}
  .log{font:11px ui-monospace,monospace;color:var(--x3-fg-muted)}
</style>
<x3ui-nook-frame app="nook-touch-demo" default="on">
  <div class="app">
    <header>Library</header>
    <div class="list">
      <div class="book"><i></i><div><b>The Long Road</b><br><small>12 h 10 min</small></div></div>
      <div class="book"><i></i><div><b>Quiet Rivers</b><br><small>8 h 2 min</small></div></div>
      <div class="book"><i></i><div><b>Paper Moons</b><br><small>6 h 45 min</small></div></div>
      <p class="log">Swipe sideways from More for the quick strip, up for everything; tap for the menu; hold, then
        let go, for nook options. Rest on Seek or Speed, then slide up. A mouse drag works the same.</p>
      <p class="log" id="out">-</p>
    </div>
    <div class="player">
      <div class="row"><b>The Long Road, chapter 4</b><small id="time"></small></div>
      <div class="seek" role="slider" tabindex="0" aria-label="Position"><i></i><b></b></div>
      <div class="log" id="hits">Seek bar: no touches yet</div>
    </div>
    <nav class="tabs" aria-label="Sections">
      <a href="#home">Home</a><a href="#library" aria-current="page">Library</a><a href="#search">Search</a>
      <x3ui-nook-dock label="More"><a href="#more">More</a></x3ui-nook-dock>
    </nav>
  </div>
</x3ui-nook-frame>`;

export default driver => {
  driver.panel('Phone', (container, signal) => {
    const outer = container.ownerDocument ?? document;
    const phone = outer.createElement('iframe');
    phone.title = 'A tomo-like app on a phone';
    phone.style.cssText = 'display:block;inline-size:390px;max-inline-size:100%;block-size:min(700px,calc(100vh - 40px));margin:8px auto;border:10px solid #1c1c1e;border-radius:36px;background:#fff';
    container.append(phone);
    const doc = phone.contentDocument, win = phone.contentWindow;
    doc.documentElement.style.colorScheme = 'light dark';
    doc.body.innerHTML = PAGE;
    const ui = install(doc);
    const $ = s => doc.querySelector(s), say = t => { $('#out').textContent = t; };

    const LEN = 4 * 3600 + 12 * 60;
    let pos = 1520, playing = false, speed = 1, sleep = 0, dark = false, hits = 0;
    const clock = v => `${Math.floor(v / 3600)}:${String(Math.floor(v / 60) % 60).padStart(2, '0')}:${String(Math.floor(v % 60)).padStart(2, '0')}`;
    const seekBar = $('.seek');
    const paint = () => {
      const p = `${(pos / LEN) * 100}%`;
      seekBar.querySelector('i').style.inlineSize = p;
      seekBar.querySelector('b').style.insetInlineStart = p;
      seekBar.setAttribute('aria-valuenow', String(Math.round(pos)));
      seekBar.setAttribute('aria-valuetext', clock(pos));
      $('#time').textContent = `${clock(pos)} / ${clock(LEN)}`;
      ui.commands.changed();
    };
    const setPos = v => { pos = Math.max(0, Math.min(LEN, v)); paint(); };

    // The app's own seek bar: reacts only to gestures that begin on it (ui.gesture).
    const at = e => { const r = seekBar.getBoundingClientRect(); setPos(((e.clientX - r.left) / r.width) * LEN); };
    const offs = [ui.gesture.drag(seekBar, {axis: 'x', threshold: 4,
      onMove: e => at(e), onTap: e => at(e), onEnd: () => { hits++; $('#hits').textContent = `Seek bar: ${hits} drag(s) or tap(s), all started on it`; }})];
    seekBar.setAttribute('aria-valuemin', '0');
    seekBar.setAttribute('aria-valuemax', String(LEN));
    seekBar.addEventListener('keydown', e => {
      const d = {ArrowRight: 15, ArrowLeft: -15}[e.key];
      if (d) { e.preventDefault(); setPos(pos + d); }
    }, {signal});

    offs.push(ui.commands.register([
      {name: 'player.toggle', label: () => (playing ? 'Pause' : 'Play'), icon: () => (playing ? 'pause' : 'play'), group: 'Now playing', quick: 99,
        run: () => { playing = !playing; say(playing ? 'Playing' : 'Paused'); }},
      {name: 'player.back', label: 'Back 15 seconds', icon: 'replay', group: 'Now playing', quick: 90, run: () => { setPos(pos - 15); say('Back 15 s'); }},
      {name: 'player.seek', kind: 'range', label: 'Seek', icon: 'waveform', group: 'Now playing', quick: 85, min: 0, max: LEN, step: 5,
        value: () => pos, format: clock, run: v => { setPos(v); say(`Seek to ${clock(v)}`); }},
      {name: 'player.speed', kind: 'choice', label: 'Speed', icon: 'speed', group: 'Now playing', quick: 70, value: () => speed,
        options: [0.8, 1, 1.25, 1.5, 2].map(v => ({value: v, label: `${v}×`})), run: v => { speed = v; say(`Speed ${v}×`); }},
      {name: 'player.sleep', kind: 'choice', label: 'Sleep timer', icon: 'timer', group: 'Now playing', quick: 60, value: () => sleep,
        options: [{value: 0, label: 'Off'}, {value: 15, label: '15 min'}], run: v => { sleep = v; say(`Sleep timer ${v ? `${v} min` : 'off'}`); }},
      {name: 'view.dark', kind: 'toggle', label: 'Dark reading', icon: 'dark', group: 'View', quick: 40, value: () => dark, run: v => { dark = v; say(`Dark reading ${v ? 'on' : 'off'}`); }},
      {name: 'go.library', label: 'Library', icon: 'library', group: 'Go to', run: () => say('Library')},
      {name: 'go.search', label: 'Search', icon: 'search', group: 'Go to', run: () => say('Search')},
    ]));
    paint();
    // The frame loads the touch layer itself on touch screens; attach it here too everywhere else.
    if (!win.matchMedia('(any-pointer:coarse)').matches) offs.push((l => () => l.dispose())(ui.nook.use(touch)));
    // Removing an iframe unloads its document without disconnecting its elements: disconnect the app first.
    signal.addEventListener('abort', () => { offs.forEach(f => f()); doc.body.replaceChildren(); ui.dispose(); phone.remove(); });
  });
};
