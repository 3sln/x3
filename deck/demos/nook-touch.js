import * as nook from '@3sln/x3/nook';
import * as toast from '@3sln/x3/toast';
import {tutorial} from '@3sln/x3/nook/tutorial';
import {explain} from './explain.js';
import {deviceFrame, installOnDevice} from './device.js';
import {cell, derive} from '@3sln/dodo/reactive';

// An audiobook app on a phone (an iframe, so the nook's overlay stays inside the phone): a book list, a mini player with
// a seek bar a swipe from the nook crosses without moving it, and a tab bar the handle overlays. The page installs in
// touch mode, so a mouse drag works like a finger.
const LEN = 4 * 3600 + 12 * 60;
const PAGE = `
<style>
  html,body{margin:0;block-size:100%}
  body{font:14px/1.4 system-ui,sans-serif;background:var(--x3-bg);color:var(--x3-fg);overflow:hidden}
  x3-nook-frame{display:block;block-size:100%}
  .app{display:grid;grid-template-rows:auto 1fr auto auto;block-size:100dvh}
  /* the nook overlays the app: nothing here makes room for it. The bars pad with the safe area (--x3-inset-*), their backgrounds run to the edge */
  header{padding:calc(12px + var(--x3-inset-top)) calc(16px + var(--x3-inset-right)) 6px calc(16px + var(--x3-inset-left));font-weight:600;font-size:18px}
  .list{overflow:hidden;padding:0 calc(16px + var(--x3-inset-right)) 0 calc(16px + var(--x3-inset-left));display:grid;gap:10px;align-content:start}
  .book{display:flex;gap:12px;align-items:center;padding:8px;border-radius:12px;background:var(--x3-surface-2)}
  .book i{inline-size:40px;block-size:56px;border-radius:6px;background:var(--x3-surface-3)}
  .player{box-sizing:border-box;min-block-size:68px;padding:6px calc(16px + var(--x3-inset-right)) 4px calc(16px + var(--x3-inset-left));border-block-start:1px solid var(--x3-line);display:grid;gap:6px;background:var(--x3-surface-1)}
  .row{display:flex;align-items:center;gap:10px}
  .row b{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .row small{color:var(--x3-fg-muted);font-variant-numeric:tabular-nums}
  .seek{position:relative;block-size:28px;touch-action:none;cursor:pointer}
  .seek::before{content:"";position:absolute;inset:12px 0;border-radius:2px;background:var(--x3-line)}
  .seek i{position:absolute;inset-block:12px;inset-inline-start:0;border-radius:2px;background:var(--x3-accent)}
  .seek b{position:absolute;inset-block-start:6px;inline-size:16px;block-size:16px;margin-inline-start:-8px;border-radius:50%;background:var(--x3-accent)}
  .seek:focus-visible{outline:2px solid var(--x3-focus);outline-offset:2px}
  .tabs{display:flex;padding:0 var(--x3-inset-right) var(--x3-inset-bottom) var(--x3-inset-left);border-block-start:1px solid var(--x3-line);background:var(--x3-surface-1)}
  .tabs>*{flex:1;display:grid;place-items:center;min-block-size:3.25rem;padding:0;border:0;background:none;color:inherit;font:inherit;font-size:12px;cursor:pointer}
  .tabs [aria-current]{color:var(--x3-accent-text)}
  .find{margin:0 16px 8px;padding:10px 12px;border:1px solid var(--x3-line);border-radius:10px;background:var(--x3-surface-1);color:inherit;font:inherit;min-block-size:44px;box-sizing:border-box}
  .find[hidden]{display:none}
  .empty{color:var(--x3-fg-muted);padding:8px 4px}
</style>
<x3-nook-frame app="nook-touch-demo" default="on">
  <div class="app">
    <header>Library</header>
    <div class="list"><input class="find" type="search" placeholder="Search your books" aria-label="Search your books" hidden><div class="books" style="display:grid;gap:10px"></div></div>
    <div class="player">
      <div class="row"><b>The Long Road, chapter 4</b><small id="time"></small></div>
      <div class="seek" role="slider" tabindex="0" aria-label="Position" aria-valuemin="0" aria-valuemax="${LEN}"><i></i><b></b></div>
    </div>
    <nav class="tabs" aria-label="Sections">
      <button type="button" data-view="home">Home</button><button type="button" data-view="library" aria-current="page">Library</button><button type="button" data-view="search">Search</button>
      <button type="button" id="more" aria-haspopup="dialog">More</button>
    </nav>
  </div>
</x3-nook-frame>`;

export default driver => {
  driver.panel('Phone', (container, signal) => {
    const {frame: phone, stage, bar} = deviceFrame(container, signal, {title: 'An audiobook app on a phone'});
    container.append(bar, stage);
    stage.layout();
    const {hint} = explain(container);
    container.prepend(hint('A touch phone: drag with the mouse as a finger. Tap the dot at the bottom right for the menu, or press and hold it, then slide, for the quick items.'));
    const doc = phone.contentDocument, win = phone.contentWindow;
    doc.documentElement.style.colorScheme = 'light dark';
    doc.body.innerHTML = PAGE;
    const ui = installOnDevice(doc, {app: 'nook-touch-demo'}), {commands, prefs: preferences} = ui, toaster = toast.install(ui), n = nook.install(ui, {toast: toaster, tutorial: tutorial({
      steps: [{id: 'speed', target: {command: 'player.speed'}, text: 'Speed: listen faster or slower, per book or for everything.'}], // the app's own step
    })});
    const $ = s => doc.querySelector(s);
    // the app's own bars (the player and the tab bar) are the room the nook's hint, strips and menus keep clear of
    const bars = [$('.player'), $('.tabs')], room = () => doc.documentElement.style.setProperty('--x3-app-inset-bottom', `${bars.reduce((sum, b) => sum + b.offsetHeight, 0) - parseFloat(win.getComputedStyle($('.tabs')).paddingBottom)}px`); // the safe area is core's own reserve: not counted twice
    const watch = new win.ResizeObserver(room);
    bars.forEach(b => watch.observe(b));
    room();
    // the player's state is cells: commands start from them (seek's time starts at the position), so the strip and the seek bar agree
    const pos = cell(1520), playing = cell(false), speed = cell(1);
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

    // The app's three views: a tab switches them here (nothing in the phone navigates the frame)
    const BOOKS = [['The Long Road', '12 h 10 min'], ['Quiet Rivers', '8 h 2 min'], ['Paper Moons', '6 h 45 min']];
    const find = $('.find'), list = $('.books'), view = cell('library');
    const show = () => {
      const v = view.getValue(), q = find.value.trim().toLowerCase();
      $('header').textContent = {home: 'Home', library: 'Library', search: 'Search'}[v];
      find.hidden = v !== 'search';
      const rows = v === 'home' ? BOOKS.slice(0, 1) : BOOKS.filter(([t]) => v !== 'search' || t.toLowerCase().includes(q));
      const row = ([t, d]) => { const e = doc.createElement('div'); e.className = 'book'; e.innerHTML = '<i></i><div><b></b><br><small></small></div>'; e.querySelector('b').textContent = t; e.querySelector('small').textContent = d; return e; };
      const none = Object.assign(doc.createElement('div'), {className: 'empty', textContent: 'No books match.'});
      list.replaceChildren(...(rows.length ? rows.map(row) : [none]));
      for (const b of doc.querySelectorAll('.tabs [data-view]')) b.dataset.view === v ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
    };
    const go = v => { view.setValue(v); show(); if (v === 'search') find.focus(); };
    for (const b of doc.querySelectorAll('.tabs [data-view]')) b.addEventListener('click', () => go(b.dataset.view));
    find.addEventListener('input', show);
    // any other link in the page stays in the page: the phone is an about:blank frame that inherits the deck's address
    doc.addEventListener('click', e => { if (e.target.closest?.('a[href]')) e.preventDefault(); });
    show();

    // The app's own seek bar: reacts only to gestures that begin on it (ui.gesture).
    const at = e => { const r = seekBar.getBoundingClientRect(); setPos(((e.clientX - r.left) / r.width) * LEN); };
    const offs = [pos.onDirty(paint), ui.gesture.drag(seekBar, {axis: 'x', threshold: 4,
      onMove: e => at(e), onTap: e => at(e), onEnd: () => { seekBar.dataset.touches = String(++hits); }})];
    seekBar.addEventListener('keydown', e => { const d = {ArrowRight: 15, ArrowLeft: -15}[e.key]; if (d) { e.preventDefault(); setPos(pos.getValue() + d); } }, {signal});
    offs.push(commands.register([
      {name: 'player.toggle', label: derive([playing], p => (p ? 'Pause' : 'Play')), icon: derive([playing], p => (p ? 'pause' : 'play')), group: 'Now playing', quick: 99,
        run: () => playing.update(p => !p)},
      {name: 'player.back', label: 'Back 15 seconds', icon: 'replay', group: 'Now playing', quick: 90, run: () => setPos(pos.getValue() - 15)},
      {name: 'player.seek', label: 'Seek', icon: 'waveform', group: 'Now playing', quick: 85, run: ({time}) => setPos(time),
        params: [{id: 'time', label: 'Seek', type: 'range', min: 0, max: LEN, step: 5, format: clock, default: pos}]},
      {name: 'player.speed', label: 'Speed', icon: 'speed', group: 'Now playing', quick: 70, run: ({rate}) => speed.setValue(rate),
        params: [{id: 'rate', label: 'Speed', type: 'choice', default: speed, options: [0.8, 1, 1.25, 1.5, 2].map(v => ({value: v, label: `${v}×`}))}]},
      {name: 'player.bookmark', label: 'Bookmark here', icon: 'bookmark', group: 'Now playing', quick: 30, run: () => toaster.show(`Bookmarked at ${clock(pos.getValue())}`)},
      {name: 'go.library', label: 'Library', icon: 'library', group: 'Go to', run: () => go('library')},
      {name: 'go.search', label: 'Search', icon: 'search', group: 'Go to', run: () => go('search')},
    ]),
    // a preference with `quick` is a nook item too: a switch that flips in the strip
    preferences.define({id: 'view.dark', label: 'Dark reading', icon: 'dark', group: 'View', type: 'toggle', default: false, quick: 40}));
    const more = $('#more');
    more.addEventListener('click', () => n.openMenu({anchor: more}), {signal});
    paint();
    // Removing an iframe unloads its document without disconnecting its elements: disconnect the app first.
    signal.addEventListener('abort', () => { watch.disconnect(); offs.forEach(f => f()); doc.body.replaceChildren(); n.dispose(); toaster.dispose(); ui.dispose(); container.replaceChildren(); });
  });
};
