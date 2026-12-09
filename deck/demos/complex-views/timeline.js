import {cell} from '@3sln/dodo/reactive';
import {TOTAL, makeTracks, stateOf} from './data.js';
import {laneHtml, headHtml, toolsHtml, headLabel, rulerHtml, morph} from './view.js';

// The timeline's state and geometry: the model (tracks and clips, with undo), the selection, the
// playhead, and zoom that stays anchored on a point. Other modules add the grid, detail and commands.
export function createApp({ui, say, cv, signal, toast, keyHints = {}}) {
  const $ = s => cv.querySelector(s);
  const scroll = $('#scroll'), grid = $('#grid'), ruler = $('#ruler'), clock = $('#clock');
  const probe = n => $(`#probe-${n}`);
  const app = {
    ui, say, cv, scroll, grid, signal, toast, keyHints,
    doc: cell(makeTracks()), sel: cell([]), history: cell([]), playing: cell(false), sec: cell(14), cursorTrack: cell('t1'), zoomRatio: cell(1),
    px: 8, fit: 8, max: 48, fitMode: true, active: null, anchor: null, ph: 14, mode: false, timers: new Set(), target: null,
  };
  const isRtl = () => getComputedStyle(scroll).direction === 'rtl';
  const dir = () => (isRtl() ? -1 : 1);
  const sl = () => Math.abs(scroll.scrollLeft);
  const hitOf = () => parseFloat(getComputedStyle(cv).getPropertyValue('--x3-hit')) || 24;
  const metrics = () => ({full: probe('head').getBoundingClientRect().width, min: probe('min').getBoundingClientRect().width, cw: scroll.clientWidth});
  Object.assign(app, {isRtl, dir, sl, metrics, hitOf});

  app.tracks = () => app.doc.getValue();
  app.trackOf = id => app.tracks().find(t => t.clips.some(c => c.id === id));
  app.clip = id => app.trackOf(id)?.clips.find(c => c.id === id);
  app.flat = () => app.tracks().flatMap(t => t.clips.map(c => c.id));
  app.ids = el => el?.dataset.ids?.split(' ') ?? [];
  app.cellFor = key => (key ? grid.querySelector(`[data-key="${CSS.escape(key)}"]`) ?? grid.querySelector(`[data-ids~="${CSS.escape(key)}"]`) : null);
  app.rowhead = trackId => grid.querySelector(`.cv-row[data-track="${trackId}"] .cv-rowhead`);
  app.cellTrack = el => el?.closest('.cv-row')?.dataset.track;
  /** The tracks an action on "this" reaches: those of the selection, else the track under the cursor. */
  app.targetTracks = (d = app.tracks(), s = app.sel.getValue(), ct = app.cursorTrack.getValue()) =>
    s.length ? [...new Set(d.filter(t => t.clips.some(c => s.includes(c.id))).map(t => t.id))] : [ct];

  // ---- rows (once) and layout (morphs the cells for the current zoom) ----
  grid.innerHTML = app.tracks().map((t, i) => `<div class="cv-row" role="row" aria-rowindex="${i + 1}" data-track="${t.id}"><div class="cv-head" role="presentation">
    <div class="cv-rowhead" role="rowheader" tabindex="-1" data-key="h:${t.id}" aria-haspopup="dialog" aria-expanded="false"></div><span class="cv-tools" aria-hidden="true"></span></div><div class="cv-lane" role="presentation"></div></div>`).join('');
  grid.setAttribute('aria-rowcount', app.tracks().length);

  const within = (box, el) => { for (let n = el; n; n = n.parentNode ?? n.host) if (n === box) return true; return false; };
  const deep = () => { let a = cv.getRootNode().activeElement; while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement; return a; };
  app.layout = () => {
    const had = grid.contains(deep());
    const tracks = app.tracks();
    const hit = hitOf(), tail = hit / 2;
    scroll.style.setProperty('--px', `${app.px}px`);
    scroll.style.setProperty('--tail', `${tail}px`);
    for (const t of tracks) {
      const row = grid.querySelector(`.cv-row[data-track="${t.id}"]`), rh = row.querySelector('.cv-rowhead'), html = headHtml(t);
      row.toggleAttribute('data-muted', t.muted);
      rh.setAttribute('aria-label', headLabel(t));
      rh.setAttribute('data-tip', t.name); // the full name on hover, also when the header shows only initials or a truncated name
      if (rh.dataset.sig !== html) { rh.dataset.sig = html; rh.innerHTML = html; }
      const tools = row.querySelector('.cv-tools'), th = toolsHtml(t, app.keyHints);
      if (tools.dataset.sig !== th) { tools.dataset.sig = th; tools.innerHTML = th; }
      morph(row.querySelector('.cv-lane'), laneHtml(t, app.px, hit, TOTAL * app.px + tail));
    }
    ruler.querySelector('.cv-lane').innerHTML = rulerHtml(app.px);
    app.paint();
    // the focused clip may have been deleted or merged away: keep focus in the grid, on its neighbour
    if (had && !grid.contains(deep())) app.cellFor(app.active)?.focus({preventScroll: true});
  };

  /** Roving tabindex, selection and open marks. Cheap: it only sets attributes. */
  app.paint = () => {
    const sel = new Set(app.sel.getValue()), open = app.target;
    let act = app.cellFor(app.active);
    if (!act) act = grid.querySelector('[role=gridcell]') ?? grid.querySelector('[role=rowheader]');
    if (act) app.active = act.dataset.key;
    for (const c of grid.querySelectorAll('[role=gridcell],[role=rowheader]')) {
      c.tabIndex = c === act ? 0 : -1;
      if (c.matches('[role=gridcell]')) {
        c.setAttribute('aria-selected', String(app.ids(c).some(i => sel.has(i))));
        if (!c.classList.contains('cv-agg')) c.setAttribute('aria-expanded', String(!!open?.clip && open.clip === c.dataset.key));
      } else c.setAttribute('aria-expanded', String(!!open && !open.clip && c.dataset.key === `h:${open.track}`));
    }
    const n = sel.size;
    $('#sel').innerHTML = n ? `<b>${n}</b><span class="cv-w"> selected</span>` : '';
    const was = $('#actions').hasAttribute('data-on');
    // closing the bar (Done, Escape) while focus is in it: focus goes back to the last focused clip, never to <body>
    const inBar = !n && was && within($('#actions'), deep());
    $('#actions').toggleAttribute('data-on', n > 0);
    if (was !== n > 0) $('#actions x3-toolbar').refresh?.(); // the selection's actions came or went: fold again
    if (inBar) app.refocus();
    // the bar docks below the lanes: when it first appears, bring it into view without moving the timeline more than needed
    if (n > 0 && !was && cv.hasAttribute('data-compact')) {
      // never while a finger is still down: the layout would move under it and its lift would press whatever slid there
      app.revealBar = () => { app.revealBar = null; $('#actions').scrollIntoView?.({block: 'nearest'}); };
      if (!app.down) requestAnimationFrame(() => app.revealBar?.());
    }
    cv.toggleAttribute('data-mode', app.mode);
  };

  // ---- model ----
  // Every edit is an undo entry `{id, doc}` (the document before it). A toast holds its entry's id and
  // undoes exactly that edit: once anything else has been done (or Mod+Z took it back) its toast goes.
  let seq = 0, toastOff = null, toastId = 0;
  const syncToast = () => { if (toastOff && toastId !== app.undoId()) toastOff(); };
  app.undoId = () => app.history.getValue().at(-1)?.id;
  app.commit = (fn, message) => {
    const cur = app.doc.getValue(), next = structuredClone(cur), id = ++seq;
    fn(next);
    app.history.setValue([...app.history.getValue(), {id, doc: cur}].slice(-30));
    app.doc.setValue(next);
    const live = new Set(app.flat());
    app.setSel(app.sel.getValue().filter(i => live.has(i)));
    app.layout();
    syncToast();
    if (message) say(message);
    return id;
  };
  /** Undo the latest edit, or (with an id) only that edit, and only while it is the latest. Returns whether it undid. */
  app.undo = id => {
    const h = app.history.getValue();
    if (!h.length || (id != null && h.at(-1).id !== id)) return false;
    app.doc.setValue(h.at(-1).doc);
    app.history.setValue(h.slice(0, -1));
    const live = new Set(app.flat());
    app.setSel(app.sel.getValue().filter(i => live.has(i)));
    app.layout();
    syncToast();
    say('Undone.');
    return true;
  };
  app.setSel = (ids, anchor = app.anchor) => {
    app.sel.setValue(ids);
    app.anchor = ids.length ? anchor ?? ids[0] : null;
    if (!ids.length) app.mode = false;
    app.paint();
  };
  const names = ids => (ids.length === 1 ? `"${app.clip(ids[0])?.label}"` : `${ids.length} clips`);
  app.setFlag = (trackIds, key, on) => {
    const label = key === 'muted' ? 'Muted' : 'Solo';
    app.commit(d => d.filter(t => trackIds.includes(t.id)).forEach(t => { t[key] = on; }),
      `${label} ${on ? 'on' : 'off'} for ${trackIds.map(i => app.tracks().find(t => t.id === i).name).join(', ')}. The header keeps a mark for it, even when it is too narrow to show the button.`);
  };
  app.retry = ids => {
    const bad = ids.filter(i => stateOf(app.clip(i) ?? {}) === 'error');
    if (!bad.length) return;
    app.commit(d => d.forEach(t => t.clips.forEach(c => { if (bad.includes(c.id)) c.working = true; })), `Retrying ${names(bad)}: the clip shows progress while it works.`);
    const t = setTimeout(() => {
      app.timers.delete(t);
      const next = structuredClone(app.doc.getValue());
      next.forEach(tr => tr.clips.forEach(c => { if (bad.includes(c.id) && c.working) Object.assign(c, {working: false, state: '', issues: []}); }));
      app.doc.setValue(next);
      app.layout();
      say(`${names(bad)} narrated again. The error is gone from the clip and from its track's header.`);
    }, 1400);
    app.timers.add(t);
  };
  /** The cell focus goes to when `ids` leave: the next clip in the same track, else the previous one, else its header. */
  const successor = ids => {
    const t = app.trackOf(ids[0]), keep = t.clips.filter(c => !ids.includes(c.id)), at = t.clips.findIndex(c => ids.includes(c.id));
    const next = t.clips.slice(at).find(c => !ids.includes(c.id)) ?? keep.at(-1);
    return next ? next.id : `h:${t.id}`;
  };
  /** One Undo toast at a time (the newest replaces the older, which stay undoable through Mod+Z), below the lanes and above the selection bar. */
  app.toastUndo = (message, id) => {
    if (!toast) return;
    toastOff?.();
    const off = toast.show(message, {
      timeout: cv.hasAttribute('data-compact') && app.sel.getValue().length ? 6000 : 10000,
      undo: () => { if (app.undo(id)) app.refocus(); },
      onClose: () => { if (toastOff === off) { toastOff = null; cv.removeAttribute('data-toast'); } },
    });
    toastOff = off;
    toastId = id;
    cv.setAttribute('data-toast', '');
    // the strip opens between the lanes and the bar: keep what the person is working with in view
    requestAnimationFrame(() => (cv.hasAttribute('data-compact') ? $('#actions[data-on]') ?? $('#status') : $('#status')).scrollIntoView?.({block: 'nearest'}));
  };
  /** Put focus back on the active cell of the grid (after a command run from a menu, the toolbar or a button). */
  const reveal = el => app.reveal(el); // keeps the view unless the clip would be hidden (by the sticky header or the edge)
  app.refocus = () => {
    const to = app.cellFor(app.active);
    if (!to) return;
    to.focus({preventScroll: true});
    reveal(to);
    requestAnimationFrame(() => { if (!grid.contains(deep()) && to.isConnected && !document.querySelector(':popover-open')) to.focus({preventScroll: true}); });
  };
  app.remove = ids => {
    const keepAt = scroll.scrollLeft, to = successor(ids), what = names(ids), was = app.cellFor(app.active)?.dataset.key;
    app.active = to;
    const entry = app.commit(d => d.forEach(t => { t.clips = t.clips.filter(c => !ids.includes(c.id)); }), `Deleted ${what}. Undo brings ${ids.length > 1 ? 'them' : 'it'} back.`);
    app.active = app.cellFor(to) ? to : was;
    app.paint();
    scroll.scrollLeft = keepAt;
    app.refocus();
    app.toastUndo(`Deleted ${what}.`, entry);
  };
  app.splitTargets = (s = app.sel.getValue(), ph = app.ph, d = app.tracks()) => s.filter(i => { const c = d.flatMap(t => t.clips).find(x => x.id === i); return c && c.t < ph && ph < c.t + c.d; });
  app.split = () => {
    const ids = app.splitTargets(), at = Math.floor(app.ph);
    if (!ids.length) return;
    const entry = app.commit(d => d.forEach(t => {
      t.clips = t.clips.flatMap(c => (ids.includes(c.id) && c.t < at && at < c.t + c.d
        ? [{...c, d: at - c.t}, {...c, id: `${c.id}s${at}`, t: at, d: c.t + c.d - at, label: `${c.label} (2)`, state: '', issues: []}] : [c]));
    }), `Split ${names(ids)} at ${Math.floor(at / 60)}:${String(at % 60).padStart(2, '0')}.`);
    app.toastUndo(`Split ${names(ids)}.`, entry);
  };
  /**
   * How far `ids` can move along time, in seconds: `[lo, hi]`, with the time of the edge that stops each way. The clips
   * never overlap a neighbour in their own track and stay inside the piece.
   */
  app.moveRange = ids => {
    const own = new Set(ids), r = {lo: -Infinity, hi: Infinity, loAt: 0, hiAt: TOTAL};
    for (const t of app.tracks()) {
      const others = t.clips.filter(c => !own.has(c.id));
      for (const c of t.clips.filter(x => own.has(x.id))) {
        const left = Math.max(0, ...others.filter(o => o.t + o.d <= c.t).map(o => o.t + o.d));
        const right = Math.min(TOTAL, ...others.filter(o => o.t >= c.t + c.d).map(o => o.t));
        if (left - c.t > r.lo) Object.assign(r, {lo: left - c.t, loAt: left});
        if (right - c.t - c.d < r.hi) Object.assign(r, {hi: right - c.t - c.d, hiAt: right});
      }
    }
    return r;
  };
  /** Move the selected clips along time by `by` seconds (together, stopping at a neighbour or the ends); one undo step. Returns the entry id. */
  app.nudge = (by, {offer} = {}) => {
    const ids = app.sel.getValue(), cs = ids.map(i => app.clip(i)).filter(Boolean);
    if (!cs.length) return 0;
    const {lo, hi} = app.moveRange(ids), asked = by;
    by = Math.max(lo, Math.min(hi, by));
    if (!by) { say('Cannot move further: a neighbouring clip or the end of the piece is in the way.'); return 0; }
    const id = app.commit(d => d.forEach(t => t.clips.forEach(c => { if (ids.includes(c.id)) c.t += by; })),
      `Moved ${names(ids)} by ${by} s${by !== asked ? ', where a neighbouring clip or the end stopped it' : ''}.`);
    if (offer) app.toastUndo(`Moved ${names(ids)}.`, id);
    return id;
  };
  /** Move the selected clips so the first starts at the playhead (stopping at a neighbour). */
  app.moveToPlayhead = () => {
    const cs = app.sel.getValue().map(i => app.clip(i)).filter(Boolean);
    if (cs.length) app.nudge(Math.floor(app.ph) - Math.min(...cs.map(c => c.t)), {offer: true});
  };

  // ---- playhead and transport ----
  const setPh = t => {
    app.ph = Math.max(0, Math.min(TOTAL, t));
    scroll.style.setProperty('--ph', app.ph);
    const f = s => `${Math.floor(s / 60)}:${String(Math.floor(s) % 60).padStart(2, '0')}`;
    clock.textContent = `${f(app.ph)} / ${f(TOTAL)}`;
    app.sec.setValue(Math.floor(app.ph));
  };
  app.setPh = setPh;
  let raf = 0, last = 0;
  const tick = now => {
    raf = 0;
    if (!app.playing.getValue()) return;
    setPh(app.ph + ((now - last) / 1000) * 5);
    last = now;
    if (app.ph >= TOTAL) return app.pause();
    raf = requestAnimationFrame(tick);
  };
  app.pause = () => { app.playing.setValue(false); cancelAnimationFrame(raf); raf = 0; };
  app.togglePlay = () => {
    if (app.playing.getValue()) return app.pause();
    const first = app.clip(app.sel.getValue()[0]);
    if (first && !(first.t <= app.ph && app.ph < first.t + first.d)) setPh(first.t);
    if (app.ph >= TOTAL) setPh(0);
    app.playing.setValue(true);
    last = performance.now();
    raf = requestAnimationFrame(tick);
    say('Playing at 5x so the playhead is easy to follow.');
  };
  app.playFrom = t => { setPh(t); if (!app.playing.getValue()) app.togglePlay(); };

  // ---- zoom, anchored ----
  const xsOf = x => (isRtl() ? scroll.getBoundingClientRect().right - x : x - scroll.getBoundingClientRect().left);
  app.xsOf = xsOf;
  app.timeAt = xs => (xs + sl() - metrics().full) / app.px;
  /** Where the zoom pivots by default: the focused clip, else the playhead, else the middle of what is visible. */
  app.anchorXs = (centre = false) => {
    const {full, min, cw} = metrics(), c = centre ? null : app.cellFor(app.active);
    if (centre) { // the slider: the selection if it is in view, else the middle of what is visible
      const r = app.cellFor(app.sel.getValue()[0])?.getBoundingClientRect(), xs = r && xsOf(r.left + r.width / 2);
      return xs > min && xs < cw ? xs : (cw + min) / 2;
    }
    if (c?.dataset.t) {
      const r = c.getBoundingClientRect(), xs = xsOf(r.left + r.width / 2), from = xsOf(isRtl() ? r.right : r.left), to = xsOf(isRtl() ? r.left : r.right);
      if (to > min && from < cw) return Math.min(cw - 8, Math.max(min + 8, xs)); // a clip wider than the view pivots on its visible part
    }
    const xp = full + app.ph * app.px - sl();
    return xp > min && xp < cw ? xp : (cw + min) / 2;
  };
  app.zoomTo = (px, t, xs) => {
    const {full} = metrics();
    app.px = Math.min(app.max, Math.max(app.fit, px));
    app.fitMode = app.px <= app.fit * 1.001;
    app.layout();
    scroll.scrollLeft = dir() * Math.max(0, full + t * app.px - xs);
    app.syncZoom();
  };
  app.zoom = (px, xs = app.anchorXs()) => app.zoomTo(px, app.timeAt(xs), xs);
  app.zoomBy = (f, xs) => app.zoom(app.px * f, xs);
  app.zoomFit = () => { app.zoomTo(app.fit, 0, 0); scroll.scrollLeft = 0; };
  app.zoomToRange = (t0, t1) => {
    const {min, cw} = metrics(), px = Math.min(app.max, (cw - min - 48) / Math.max(1, t1 - t0));
    app.zoomTo(px, t0, min + 24);
  };
  app.syncZoom = () => {
    const r = app.px / app.fit;
    $('#zoom').value = String(Math.log(r) / Math.log(app.max / app.fit) || 0);
    app.zoomRatio.setValue(r);
  };
  /** Keep a clip's edges clear of the sticky header and inside the viewport. */
  app.reveal = el => {
    el?.scrollIntoView?.({block: 'nearest'});
    if (!el?.dataset.t) return;
    const {full, min, cw} = metrics(), px = app.px, t = +el.dataset.t, d = +el.dataset.d;
    const lo = full - min + t * px - 8, hi = full + (t + d) * px + 8 - cw;
    let s = sl();
    s = Math.max(0, hi <= lo ? Math.min(Math.max(s, hi), lo) : lo);
    if (Math.abs(s - sl()) > 1) scroll.scrollLeft = dir() * s;
  };
  app.resize = () => {
    const rem = parseFloat(getComputedStyle(cv).fontSize) || 16;
    cv.toggleAttribute('data-compact', cv.hasAttribute('data-phone') || cv.getBoundingClientRect().width < 40 * rem);
    const {full, cw} = metrics();
    app.fit = Math.max(1, (cw - full - hitOf() / 2) / TOTAL);
    app.max = Math.max(app.fit * 8, 48);
    app.px = app.fitMode ? app.fit : Math.min(app.max, Math.max(app.fit, app.px));
    app.layout();
    app.syncZoom();
  };
  setPh(app.ph);
  return app;
}
