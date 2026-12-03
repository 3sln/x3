import {install} from '@3sln/ui';
import * as nook from '@3sln/ui/nook';
import * as toast from '@3sln/ui/toast';
import touch from '@3sln/ui/nook/touch';
import {explain} from './explain.js';
import {spine} from './spine.js';
import {cell, derive} from '@3sln/dodo/reactive';

// An audiobook app on a phone (an iframe, so the nook's overlay and strip stay inside the phone): a book
// list, a mini player with a real seek bar, and a tab bar whose last cell is the nook dock. The seek bar
// sits right where a sideways swipe from the nook travels, and never reacts to it. On a device without a
// touch screen the touch layer is attached by hand, so a mouse drag works too.
const LEN = 4 * 3600 + 12 * 60;
const PAGE = `
<style>
  html,body{margin:0;block-size:100%}
  body{font:14px/1.4 system-ui,sans-serif;background:var(--x3-bg);color:var(--x3-fg);overflow:hidden}
  x3ui-nook-frame{display:block;block-size:100%}
  .app{display:grid;grid-template-rows:auto 1fr auto auto;block-size:100dvh}
  header{padding:12px 16px 6px;font-weight:600;font-size:18px}
  .list{overflow:hidden;padding:0 16px;display:grid;gap:10px;align-content:start}
  .book{display:flex;gap:12px;align-items:center;padding:8px;border-radius:12px;background:var(--x3-surface-2)}
  .book i{inline-size:40px;block-size:56px;border-radius:6px;background:var(--x3-accent-soft)}
  .player{padding:6px 16px 4px;border-block-start:1px solid var(--x3-line);display:grid;gap:6px;background:var(--x3-surface-1)}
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
</style>
<x3ui-nook-frame app="nook-touch-demo" default="on">
  <div class="app">
    <header>Library</header>
    <div class="list">
      <div class="book"><i></i><div><b>The Long Road</b><br><small>12 h 10 min</small></div></div>
      <div class="book"><i></i><div><b>Quiet Rivers</b><br><small>8 h 2 min</small></div></div>
      <div class="book"><i></i><div><b>Paper Moons</b><br><small>6 h 45 min</small></div></div>
    </div>
    <div class="player">
      <div class="row"><b>The Long Road, chapter 4</b><small id="time"></small></div>
      <div class="seek" role="slider" tabindex="0" aria-label="Position" aria-valuemin="0" aria-valuemax="${LEN}"><i></i><b></b></div>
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
    phone.title = 'An audiobook app on a phone';
    phone.style.cssText = 'display:block;box-sizing:border-box;inline-size:min(360px,100%);block-size:424px;margin:0 auto;border:8px solid #1c1c1e;border-radius:28px;background:#fff';
    const {steps, narrate} = explain(container);
    container.append(steps(
      '<b>Tap</b> More (the nook): the menu, with everything the app can do.',
      '<b>Swipe sideways</b> from More toward the middle: the quick strip shows above your finger. Slide to Back 15 seconds and let go. The seek bar you crossed doesn\'t move.',
      '<b>Swipe up</b> from More: the menu again. Or rest on Speed in the strip, then slide up to pick a speed.',
      '<b>Hold</b> More until the ring fills, then let go: the nook\'s own options.'), phone);
    const say = narrate();
    say('No touch screen? Drag with the mouse, or turn on touch in your browser\'s device toolbar (DevTools, Ctrl+Shift+M or ⌘⇧M) and reload.');
    const doc = phone.contentDocument, win = phone.contentWindow;
    doc.documentElement.style.colorScheme = 'light dark';
    doc.body.innerHTML = PAGE;
    const ui = install(doc), {commands, settings} = spine(ui), toaster = toast.install(ui), n = nook.install(ui, {commands, settings, toast: toaster});
    const $ = s => doc.querySelector(s);
    // the player's state is cells: the commands read them, so the strip and the seek bar always agree
    const pos = cell(1520), playing = cell(false), speed = cell(1), dark = cell(false);
    let hits = 0;
    const clock = v => `${Math.floor(v / 3600)}:${String(Math.floor(v / 60) % 60).padStart(2, '0')}:${String(Math.floor(v % 60)).padStart(2, '0')}`;
    const seekBar = $('.seek');
    const paint = () => {
      const v = pos.getValue(), p = `${(v / LEN) * 100}%`;
      seekBar.querySelector('i').style.inlineSize = p;
      seekBar.querySelector('b').style.insetInlineStart = p;
      seekBar.setAttribute('aria-valuenow', String(Math.round(v)));
      seekBar.setAttribute('aria-valuetext', clock(v));
      $('#time').textContent = `${clock(v)} / ${clock(LEN)}`;
    };
    const setPos = v => pos.setValue(Math.max(0, Math.min(LEN, v)));

    // The app's own seek bar: reacts only to gestures that begin on it (ui.gesture).
    const at = e => { const r = seekBar.getBoundingClientRect(); setPos(((e.clientX - r.left) / r.width) * LEN); };
    const offs = [pos.onDirty(paint), ui.gesture.drag(seekBar, {axis: 'x', threshold: 4,
      onMove: e => at(e), onTap: e => at(e), onEnd: () => { seekBar.dataset.touches = String(++hits); }})];
    seekBar.addEventListener('keydown', e => { const d = {ArrowRight: 15, ArrowLeft: -15}[e.key]; if (d) { e.preventDefault(); setPos(pos.getValue() + d); } }, {signal});
    offs.push(commands.register([
      {name: 'player.toggle', label: derive([playing], p => (p ? 'Pause' : 'Play')), icon: derive([playing], p => (p ? 'pause' : 'play')), group: 'Now playing', quick: 99,
        run: () => playing.update(p => !p)},
      {name: 'player.back', label: 'Back 15 seconds', icon: 'replay', group: 'Now playing', quick: 90, run: () => setPos(pos.getValue() - 15)},
      {name: 'player.seek', kind: 'range', label: 'Seek', icon: 'waveform', group: 'Now playing', quick: 85, min: 0, max: LEN, step: 5,
        value: pos, format: clock, run: v => setPos(v)},
      {name: 'player.speed', kind: 'choice', label: 'Speed', icon: 'speed', group: 'Now playing', quick: 70, value: speed,
        options: [0.8, 1, 1.25, 1.5, 2].map(v => ({value: v, label: `${v}×`})), run: v => speed.setValue(v)},
      {name: 'view.dark', kind: 'toggle', label: 'Dark reading', icon: 'dark', group: 'View', quick: 40, value: dark, run: v => dark.setValue(v)},
      {name: 'go.library', label: 'Library', icon: 'library', group: 'Go to', run() {}},
      {name: 'go.search', label: 'Search', icon: 'search', group: 'Go to', run() {}},
    ]));
    // what just happened, in words (the commands themselves just change the app)
    const on = (t, type, fn) => { t.addEventListener(type, fn); offs.push(() => t.removeEventListener(type, fn)); };
    on(commands, 'invoke', ({detail: d}) => d.source === 'strip' && say(`${commands.get(d.name).label} ran from the quick strip. ${d.name === 'player.back'
      ? 'The seek bar never moved: a swipe that starts on the nook belongs to the nook until you lift your finger.' : 'Actions close the strip; switches keep it open.'}`));
    on(n.frame, 'x3ui-nook-open', ({detail: {view}}) => view === 'menu' ? say('The menu: everything the app can do, grouped. A tap and a swipe up both open it.')
      : view === 'options' && say('Nook options: your own settings for the nook (side, sensitivity, vibration). Apps can\'t add to it.'));
    paint();
    // The frame loads the touch layer itself on touch screens; attach it here too everywhere else.
    if (!win.matchMedia('(any-pointer:coarse)').matches) offs.push((l => () => l.dispose())(n.frame.use(touch)));
    // Removing an iframe unloads its document without disconnecting its elements: disconnect the app first.
    signal.addEventListener('abort', () => { offs.forEach(f => f()); doc.body.replaceChildren(); n.dispose(); toaster.dispose(); ui.dispose(); container.replaceChildren(); });
  });
};
