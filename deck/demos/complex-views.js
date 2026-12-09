import * as toolbar from '@3sln/ui/toolbar';
import * as toastDrv from '@3sln/ui/toast';
import {adopt} from './adopt.js';
import {explain} from './explain.js';
import {commandSystem} from './command-system.js';
import {STYLE} from './complex-views/style.js';
import {createApp} from './complex-views/timeline.js';
import {installGrid} from './complex-views/grid.js';
import {installDetail} from './complex-views/detail.js';
import {installCommands} from './complex-views/commands.js';

// An audio timeline: the patterns of the Complex views card, carried out. One keyboard grid of
// tracks and clips; selection with Shift/Mod (or long-press on touch); actions that change state
// from the toolbar, the clip menu and the keyboard; detail on demand; zoom that keeps its anchor
// and merges tiny clips. Its pieces are the library's: popover/sheet, menu, toolbar, commands, keys.
const btn = (cmd, icon, p, extra = '') => `<button class="x3-quiet${extra}" data-command="timeline.${cmd}" data-priority="${p}"><x3ui-icon key="${icon}"></x3ui-icon></button>`;

export default driver => {
  const phone$ = driver.property('Phone width', {type: 'boolean', defaultValue: false});
  const density$ = driver.property('Density (-1, 0, 1; blank follows the pointer)', {type: 'text', defaultValue: ''});
  driver.panel('Timeline', (container, signal) => {
    const ui = adopt(container), {commands, flags, bindings} = commandSystem(ui);
    toolbar.install(ui, {commands});
    const {steps, narrate} = explain(container);
    const k = c => `<kbd>${bindings.format(c)}</kbd>`;
    container.innerHTML = `<style>${STYLE}</style>
      <div class="cv" id="cv">
        <div class="cv-top"><h3>The Burning, chapter 1</h3><span class="cv-clock" id="clock" aria-label="Playhead"></span></div>
        <div class="cv-bars"><x3ui-toolbar aria-label="Transport and zoom">${btn('play', 'play', 9)}${btn('zoom-out', 'remove', 5)}
          <input type="range" id="zoom" aria-label="Zoom" min="0" max="1" step="0.01" value="0">${btn('zoom-in', 'add', 5)}${btn('fit', 'expand', 4)}</x3ui-toolbar></div>
        <div class="cv-actions" id="actions"><span class="cv-sel" id="sel" aria-live="polite"></span>
          <x3ui-toolbar aria-label="Clip actions">${btn('play', 'play', 9, ' cv-play')}${btn('split', 'chapters', 8)}${btn('inspect', 'inspector', 7)}${btn('mute', 'mute', 6)}${btn('solo', 'headphones', 5)}${btn('retry', 'refresh', 4)}${btn('delete', 'delete', 3)}<hr>${btn('undo', 'undo', 2)}</x3ui-toolbar>
          <button class="x3-quiet cv-done" id="done">Done</button></div>
        <div class="cv-scroll" id="scroll"><div class="cv-body">
          <i class="cv-probe" id="probe-head" style="inline-size:var(--head)"></i><i class="cv-probe" id="probe-min" style="inline-size:var(--head-min)"></i>
          <div class="cv-row cv-ruler" id="ruler" aria-hidden="true"><div class="cv-head">Track</div><div class="cv-lane"></div></div>
          <div class="cv-grid" id="grid" role="grid" aria-label="Timeline" aria-roledescription="timeline" aria-multiselectable="true"></div>
          <div class="cv-playhead" aria-hidden="true"></div><div class="cv-guide" id="guide" aria-hidden="true" hidden></div></div></div>
        <div class="cv-status" id="status" aria-hidden="true"></div>
        <x3ui-popover id="detail"><div class="cv-detail" id="body"></div></x3ui-popover>
        <dialog id="sheet" class="cv-sheet"></dialog>
      </div>`;
    container.prepend(steps(
      `<span class="fine">Click a clip, then <kbd>Shift</kbd>-click another and <kbd>Mod</kbd>-click a third: they are selected, not opened, and the toolbar acts on all of them. Right-click for the same actions as a menu.</span><span class="touch">Tap a clip: its detail opens as a sheet. Press and hold one to start selecting; tap more clips, use the bar at the bottom, then Done.</span>`,
      `<span class="fine">Press <kbd>Tab</kbd> once: the whole timeline is one stop. Move with the arrow keys, <kbd>Home</kbd>, <kbd>End</kbd> and <kbd>PageDown</kbd>; <kbd>Enter</kbd> opens a detail with focus inside, <kbd>Esc</kbd> returns to the clip. ${k('M')} mutes the focused track.</span><span class="touch">Open the red clip and tap Retry; the clip shows progress, then the error is gone from it and from its track.</span>`,
      `<span class="fine">Hold <kbd>Mod</kbd> and scroll over a clip, or press ${k('Mod+-')}: zoom pivots on the pointer or the focused clip. Zoom out until Effects' short clips merge into one counted mark; press <kbd>Enter</kbd> on it.</span><span class="touch">Pinch the timeline, or tap the zoom buttons. Zoomed out, tap the merged mark to zoom into it.</span>`,
      'Scroll sideways: the track headers shrink to initials, and keep a mark for mute, solo and the worst state.'));
    const say = narrate();
    const cv = container.querySelector('#cv'), scroll = container.querySelector('#scroll');
    // Undo toasts sit in the strip below the lanes (above the selection bar on a phone), never over them. The deck shares one
    // toaster per page, so take a fresh one that knows this anchor.
    toastDrv.install(ui).dispose();
    const toaster = toastDrv.install(ui, {anchor: () => scroll});
    const app = createApp({ui, cmd: commands, flags, say, cv, signal, toast: toaster, keyHints: {mute: bindings.format('M'), solo: bindings.format('O')}});
    flags.track(cv, 'timeline');
    flags.track(app.grid, 'timeline-grid');
    installDetail(app);
    installGrid(app);
    const offCommands = installCommands(app);
    // the toolbar's Mute and Solo show the view's own state (the commands hold none)
    const press = () => { for (const [n, c] of [['mute', app.muted], ['solo', app.soloed]]) cv.querySelectorAll(`[data-command="timeline.${n}"]`).forEach(b => b.setAttribute('aria-pressed', String(c.getValue()))); };
    const offPress = [app.muted.onDirty(press), app.soloed.onDirty(press)];
    press();
    const playIcon = app.playing.onDirty(() => cv.querySelectorAll('.cv-bars [data-command="timeline.play"] x3ui-icon, .cv-play x3ui-icon').forEach(i => i.setAttribute('key', app.playing.getValue() ? 'pause' : 'play')));

    container.querySelector('#zoom').addEventListener('input', e => {
      app.zoom(app.fit * (app.max / app.fit) ** +e.target.value, app.anchorXs(true));
      say('Zoomed around the selected clips, or the middle of what you see when nothing is selected.');
    }, {signal});
    container.querySelector('#done').addEventListener('click', () => { app.setSel([]); app.refocus(); say('Selection mode off.'); }, {signal});

    // The header column shrinks over the first part of the scroll (CSS scroll-driven animation; a
    // scroll listener feeds the same CSS where unsupported).
    const fallback = !CSS.supports('animation-timeline: scroll()');
    let raf = 0, collapsed = false;
    scroll.addEventListener('scroll', () => { raf ||= requestAnimationFrame(() => {
      raf = 0;
      const x = Math.abs(scroll.scrollLeft), {full, min} = app.metrics();
      if (fallback) scroll.style.setProperty('--cv-x', `${x}px`);
      if (!collapsed && x > (full - min) / 2 && (collapsed = true)) say('The headers shrank while you scrolled, not after: the clips stay glued to their edge. Marks for mute, solo and problems stay. Hover or focus a header to see it in full.');
      if (collapsed && !x && !(collapsed = false)) say('Back at the start, so the headers are full width again.');
    }); }, {passive: true, signal});

    const ro = new ResizeObserver(() => { app.resize(); cv.querySelectorAll('x3ui-toolbar').forEach(t => t.refresh?.()); });
    ro.observe(cv);
    app.resize();
    const subs = [phone$.subscribe(v => { cv.toggleAttribute('data-phone', !!v); app.hideDetail(); app.resize(); }),
      density$.subscribe(v => { cv.style.setProperty('--x3-density', v?.trim() || null); app.resize(); })];
    signal.addEventListener('abort', () => {
      cancelAnimationFrame(raf); ro.disconnect(); subs.forEach(s => s.unsubscribe()); offCommands(); playIcon(); offPress.forEach(f => f());
      app.pause(); app.timers.forEach(clearTimeout); toaster.dispose(); container.replaceChildren();
    });
  });
};
