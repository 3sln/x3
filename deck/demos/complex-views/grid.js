import {TOTAL} from './data.js';
const CELL = '[role=gridcell],[role=rowheader]';

// The timeline as one keyboard grid (one tab stop, roving focus), selection with Shift and Mod,
// long-press selection mode on touch, the clip menu, and pinch / Mod+wheel zoom.
export function installGrid(app) {
  const {grid, scroll, cv, say, signal, ui} = app, root = cv.getRootNode(), o = {signal};
  let last = 'mouse', suppress = false, press = null, pinch = null, drag = null;
  const rowCells = el => [...el.closest('.cv-row').querySelectorAll(CELL)];
  const center = c => +c.dataset.t + +c.dataset.d / 2;

  app.setActive = (c, {focus = true, extend = false} = {}) => {
    if (!c) return;
    app.active = c.dataset.key;
    app.cursorTrack.setValue(app.cellTrack(c));
    if (extend && c.matches('[role=gridcell]')) selectRange(app.ids(c).at(-1));
    app.paint();
    if (focus) { c.focus({preventScroll: true}); app.reveal(c); }
  };
  const selectRange = to => {
    const flat = app.flat(), a = flat.indexOf(app.anchor ?? app.sel.getValue()[0] ?? to), b = flat.indexOf(to);
    app.setSel(flat.slice(Math.min(a, b), Math.max(a, b) + 1), flat[a]);
    say(`${app.sel.getValue().length} selected. Shift extends from the first clip you picked; the toolbar's clip actions now apply to all of them.`);
  };
  const toggle = ids => {
    const s = new Set(app.sel.getValue()), all = ids.every(i => s.has(i));
    ids.forEach(i => (all ? s.delete(i) : s.add(i)));
    app.setSel([...s], ids[0]);
  };
  const vertical = (c, by) => {
    const rows = [...grid.querySelectorAll('.cv-row')], i = rows.indexOf(c.closest('.cv-row')), row = rows[i + by];
    if (!row) return c;
    const cells = [...row.querySelectorAll(CELL)];
    if (c.matches('[role=rowheader]')) return cells[0];
    const at = center(c), clips = cells.slice(1);
    return clips.reduce((a, b) => (Math.abs(center(b) - at) < Math.abs(center(a) - at) ? b : a), clips[0] ?? cells[0]);
  };
  const page = (c, by) => {
    const cells = rowCells(c), clips = cells.filter(x => x.dataset.t), {min, cw} = app.metrics();
    const to = (c.dataset.t ? center(c) : 0) + by * ((cw - min) / app.px) * 0.9;
    const pick = by > 0 ? clips.find(x => center(x) >= to) ?? clips.at(-1) : [...clips].reverse().find(x => center(x) <= to) ?? clips[0];
    return pick ?? c;
  };

  grid.addEventListener('keydown', e => {
    const c = e.target.closest?.(CELL);
    if (!c || e.target.closest('button')) return;
    last = 'key';
    const fwd = app.isRtl() ? 'ArrowLeft' : 'ArrowRight', back = app.isRtl() ? 'ArrowRight' : 'ArrowLeft', mod = e.metaKey || e.ctrlKey;
    let to = null;
    if (e.key === fwd || e.key === back) {
      if (e.altKey && app.sel.getValue().length) { e.preventDefault(); return app.nudge(e.key === fwd ? 1 : -1); }
      const cells = rowCells(c);
      to = cells[Math.max(0, Math.min(cells.length - 1, cells.indexOf(c) + (e.key === fwd ? 1 : -1)))];
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') to = vertical(c, e.key === 'ArrowDown' ? 1 : -1);
    else if (e.key === 'Home' || e.key === 'End') {
      const cells = mod ? [...grid.querySelectorAll(CELL)] : rowCells(c);
      to = e.key === 'Home' ? cells[0] : cells.at(-1);
    } else if (e.key === 'PageDown' || e.key === 'PageUp') to = page(c, e.key === 'PageDown' ? 1 : -1);
    else if (e.key === 'Enter') {
      e.preventDefault();
      if (e.repeat) return; // a held key opens the detail once, it never goes on to press what is inside
      if (c.classList.contains('cv-agg')) return zoomGroup(c);
      if (c.matches('[role=gridcell]')) app.setSel(app.ids(c));
      return app.openDetail(c.matches('[role=gridcell]') ? {track: app.cellTrack(c), clip: c.dataset.key} : {track: app.cellTrack(c)});
    } else return;
    e.preventDefault();
    if (to) app.setActive(to, {extend: e.shiftKey});
  }, o);

  // Escape clears the selection, wherever focus is in the view (grid or toolbar). It is consumed only then:
  // with nothing selected (and nothing open: an open detail takes its own Escape first) it is the page's.
  cv.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing || !app.sel.getValue().length || e.target.closest?.('x3ui-popover,x3ui-menu,dialog')) return;
    e.preventDefault();
    e.stopPropagation();
    app.setSel([]);
    const a = root.activeElement;
    if (!a || a === a.ownerDocument.body) app.refocus(); // focus was in the bar that just went away
    say('Selection cleared.');
  }, o);

  // any key (Tab included) makes the next focus a keyboard one: it is scrolled clear of the sticky header
  root.addEventListener('keydown', () => { last = 'key'; }, {...o, capture: true});
  grid.addEventListener('focusin', e => {
    const c = e.target.closest?.(CELL);
    if (!c) return;
    if (c.dataset.key !== app.active) { app.active = c.dataset.key; app.cursorTrack.setValue(app.cellTrack(c)); app.paint(); }
    if (last === 'key') app.reveal(c);
  }, o);

  const zoomGroup = c => {
    const t = +c.dataset.t, d = +c.dataset.d;
    app.zoomToRange(t, t + d);
    say('Zoomed in on the merged clips: at this size each has room to show its own state.');
    const into = app.cellFor(c.dataset.ids.split(' ')[0]);
    if (into) app.setActive(into);
  };

  // ---- pointer ----
  const startLong = e => {
    const c = e.target.closest?.('[role=gridcell]:not(.cv-agg)');
    if (!c || e.pointerType === 'mouse' || !e.isPrimary) return;
    const x = e.clientX, y = e.clientY;
    c.classList.add('x3-pressing');
    press = {c, x, y, timer: setTimeout(() => {
      press.fired = true;
      c.classList.remove('x3-pressing');
      app.mode = true;
      suppress = true;
      navigator.vibrate?.(8);
      toggle(app.ids(c));
      app.setActive(c, {focus: false});
      say('Selection mode: tap more clips to add or remove them. The bar below acts on all of them; Done leaves the mode.');
    }, 480)};
  };
  // A drag that starts on a selected clip moves the selection along time: a mouse drags any selected clip,
  // touch drags once selection mode is on (anywhere else a touch drag pans). The move snaps to whole seconds, the
  // playhead and neighbouring edges, stops at a neighbouring clip (a guide marks the edge) and is one undo step.
  const SNAP = 6;
  const guide = cv.querySelector('#guide');
  const showGuide = t => { if (t == null) guide.hidden = true; else { guide.hidden = false; guide.style.setProperty('--g', t); } };
  const startDrag = e => {
    const c = e.target.closest?.('[role=gridcell]');
    if (!e.isPrimary || !c || c.getAttribute('aria-selected') !== 'true' || e.button || e.shiftKey || e.metaKey || e.ctrlKey) return;
    if (e.pointerType !== 'mouse' && !app.mode) return;
    const cells = [...grid.querySelectorAll('[role=gridcell][aria-selected=true]')];
    const ids = cells.flatMap(app.ids), own = new Set(ids);
    const edges = [app.ph, ...app.flat().filter(i => !own.has(i)).flatMap(i => [app.clip(i).t, app.clip(i).t + app.clip(i).d])];
    drag = {x: e.clientX, c, cells, edges, ids, range: app.moveRange(ids), dt: 0, on: false};
    if (e.pointerType === 'mouse') try { c.setPointerCapture(e.pointerId); } catch { /* a synthetic pointer */ }
  };
  const dragTo = e => {
    const dx = (e.clientX - drag.x) * app.dir();
    if (!drag.on && Math.abs(dx) < 8) return;
    if (!drag.on) { drag.on = true; navigator.vibrate?.(4); }
    const raw = dx / app.px, t0 = +drag.c.dataset.t, d0 = +drag.c.dataset.d, {lo, hi, loAt, hiAt} = drag.range;
    let best = null, at = null;
    for (const v of [t0, t0 + d0]) for (const g of drag.edges) { const off = g - (v + raw); if (Math.abs(off) * app.px <= SNAP && (best === null || Math.abs(off) < Math.abs(best))) { best = off; at = g; } }
    const want = Math.round(best === null ? raw : raw + best);
    drag.dt = Math.max(lo, Math.min(hi, want));
    drag.stopped = drag.dt !== want;
    drag.snapped = best !== null && !drag.stopped;
    showGuide(drag.stopped ? (drag.dt === lo ? loAt : hiAt) : drag.snapped ? at : null);
    for (const c of drag.cells) c.style.translate = `${drag.dt * app.px * app.dir()}px 0`;
  };
  const endDrag = commit => {
    if (!drag) return;
    const {dt, on, cells, snapped, stopped} = drag;
    drag = null;
    showGuide(null);
    for (const c of cells) c.style.translate = '';
    if (!on) return;
    suppress = true;
    setTimeout(() => { suppress = false; }, 400);
    if (commit && dt) { if (app.nudge(dt, {offer: true})) say(`Moved by ${dt} s${stopped ? ', stopped at the neighbouring clip' : snapped ? ', snapped to the playhead or a neighbouring edge' : ''}. Undo puts it back.`); }
  };
  const endLong = () => { if (press) { clearTimeout(press.timer); press.c.classList.remove('x3-pressing'); press = null; } };
  grid.addEventListener('pointerdown', e => {
    last = e.pointerType;
    app.down = e.pointerType !== 'mouse';
    startLong(e);
    startDrag(e);
  }, {...o, capture: true});
  grid.addEventListener('pointermove', e => {
    if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 8) endLong();
    if (drag) dragTo(e);
  }, o);
  const lifted = () => { app.down = false; if (app.revealBar) setTimeout(() => app.revealBar?.(), 450); };
  grid.addEventListener('pointerup', () => { lifted(); if (press?.fired) setTimeout(() => { suppress = false; }, 400); endLong(); endDrag(true); }, o);
  grid.addEventListener('pointercancel', () => { lifted(); endLong(); endDrag(false); suppress = false; }, o);

  grid.addEventListener('click', e => {
    const tool = e.target.closest('[data-tool]'), c = e.target.closest(CELL);
    if (suppress) { suppress = false; return; }
    if (tool) return app.setFlag([app.cellTrack(tool)], tool.dataset.tool === 'mute' ? 'muted' : 'solo', tool.getAttribute('aria-pressed') !== 'true');
    if (!c) { if (app.sel.getValue().length) { app.setSel([]); say('Selection cleared.'); } return; }
    const touch = last !== 'mouse' && last !== 'key';
    if (c.matches('[role=rowheader]')) { app.setActive(c, {focus: false}); return app.openDetail({track: app.cellTrack(c)}); }
    if (c.classList.contains('cv-agg')) return zoomGroup(c);
    const ids = app.ids(c);
    app.setActive(c, {focus: !touch});
    if (touch) {
      if (app.mode) return toggle(ids);
      return app.openDetail({track: app.cellTrack(c), clip: ids[0]});
    }
    if (e.shiftKey) selectRange(ids[0]);
    else if (e.metaKey || e.ctrlKey) { toggle(ids); say(`${app.sel.getValue().length} selected. Mod-click adds or removes one clip.`); }
    else { app.setSel(ids); say(`"${app.clip(ids[0]).label}" selected, not opened: the toolbar's clip actions apply to it. Press Enter or double-click for its detail.`); }
  }, o);
  grid.addEventListener('dblclick', e => {
    const c = e.target.closest('[role=gridcell]:not(.cv-agg)');
    if (c && last === 'mouse') app.openDetail({track: app.cellTrack(c), clip: c.dataset.key});
  }, o);
  app.ruler = app.cv.querySelector('#ruler');
  app.ruler.addEventListener('click', e => {
    if (e.target.closest('.cv-head')) return;
    app.setPh(Math.round(app.timeAt(app.xsOf(e.clientX))));
    say('Playhead moved. Split cuts the selected clips here, and zoom can pivot on it.');
  }, o);

  // the clip menu: the same commands as the toolbar, at the pointer or under the focused clip
  const NAMES = ['play', 'split', '-', 'mute', 'solo', 'retry', '-', 'inspect', 'delete'];
  const ICONS = {play: 'play', split: 'chapters', mute: 'mute', solo: 'headphones', retry: 'refresh', inspect: 'inspector', delete: 'delete'};
  const offMenu = ui.contextMenu(grid, ({item, source}) => {
    if (source === 'long-press' || (source === 'pointer' && last !== 'mouse')) return null;
    if (item.matches('[role=gridcell]') && !app.ids(item).every(i => app.sel.getValue().includes(i))) app.setSel(app.ids(item));
    app.setActive(item, {focus: false});
    const cmd = app.ui.commands;
    return NAMES.map(n => {
      if (n === '-') return '-';
      const s = cmd.get(`timeline.${n}`);
      return {label: s.label, icon: ICONS[n], keys: s.keys?.[0], disabled: !s.enabled, checked: n === 'mute' ? app.muted.getValue() : n === 'solo' ? app.soloed.getValue() : undefined, run: () => cmd.invoke(`timeline.${n}`, undefined, {source: 'menu'})};
    });
  }, {for: CELL, label: ({item}) => item.getAttribute('aria-label')});

  // ---- zoom by wheel and pinch ----
  scroll.addEventListener('wheel', e => {
    if (!(e.ctrlKey || e.metaKey)) return;
    e.preventDefault();
    // one wheel notch (100 px, or 3 lines) is one zoom step, on Ctrl and Meta alike; a pinch's small deltas scale down from it
    const notch = Math.max(-1.5, Math.min(1.5, (e.deltaY * (e.deltaMode === 0 ? 1 : 33)) / 100));
    app.zoomBy(1.4 ** -notch, app.xsOf(e.clientX));
    say('Zoomed around the pointer: the moment under it stays put, so you do not lose your place.');
  }, {...o, passive: false});
  const dist = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY) || 1;
  scroll.addEventListener('touchstart', e => {
    if (e.touches.length !== 2) return;
    endLong();
    endDrag(false);
    pinch = {d: dist(e.touches), px: app.px};
  }, {...o, passive: true});
  scroll.addEventListener('touchmove', e => {
    if (!pinch || e.touches.length !== 2) return;
    if (e.cancelable) e.preventDefault();
    const mid = (e.touches[0].clientX + e.touches[1].clientX) / 2;
    app.zoom(pinch.px * (dist(e.touches) / pinch.d), app.xsOf(mid));
  }, {...o, passive: false});
  const endPinch = e => { if (pinch && e.touches.length < 2) { pinch = null; say('Pinched: the point between your fingers stayed under them.'); } };
  scroll.addEventListener('touchend', endPinch, o);
  scroll.addEventListener('touchcancel', endPinch, o);

  signal.addEventListener('abort', () => { endLong(); offMenu(); });
}
