import {detailHtml} from './view.js';
import {stateOf} from './data.js';

// The detail of a clip or track: an anchored <x3ui-popover> on a wide window with a fine pointer, a modal
// <dialog> bottom sheet otherwise (the browser makes the whole page behind it inert). Opening it moves focus
// inside; Tab stays in it; Escape or its Close button closes it and focus returns to the clip that opened it.
export function installDetail(app) {
  const {cv, say, signal} = app, root = cv.getRootNode();
  const detail = cv.querySelector('#detail'), body = cv.querySelector('#body'), sheet = cv.querySelector('#sheet');
  const sheetH = app.ui.dialog(sheet);
  let pending = null, undoScroll = null, gen = 0, openedAt = 0;
  const isOpen = () => detail.open || sheet.open;
  const active = () => root.activeElement;

  const scrollParent = el => {
    for (let n = el; n; n = n.parentElement ?? n.getRootNode().host) {
      const o = getComputedStyle(n).overflowY;
      if (/auto|scroll/.test(o) && n.scrollHeight > n.clientHeight) return n;
    }
    return document.scrollingElement;
  };
  const opener = () => (app.target.clip ? app.cellFor(app.target.clip) : app.rowhead(app.target.track));
  const render = () => {
    const had = body.contains(active());
    body.innerHTML = detailHtml(app.tracks(), app.target);
    if (had) focusIn();
  };
  const focusIn = () => (body.querySelector('[data-primary]') ?? body.querySelector('h4'))?.focus({preventScroll: true});

  // A phone (or a touch tablet, or a narrow window) gets the sheet; a fine pointer on a wide window gets the
  // popover anchored to the clip, even when the timeline itself is laid out compactly.
  const win = cv.ownerDocument.defaultView;
  const asSheet = () => cv.hasAttribute('data-phone') || (cv.hasAttribute('data-compact') && !(win.matchMedia('(pointer:fine)').matches && win.innerWidth >= 1024));
  const sheetTop = () => win.innerHeight - sheet.offsetHeight;
  const spacer = cv.ownerDocument.createElement('div');
  /** A sheet covers the bottom of the screen: scroll the clip it is about above it, adding room below the timeline when the page cannot scroll that far. */
  const clear = () => {
    const r = opener()?.getBoundingClientRect(), need = r ? r.bottom - (sheetTop() - 12) : 0;
    if (!(need > 0)) return;
    const sp = scrollParent(cv), was = sp.scrollTop, room = sp.scrollHeight - sp.clientHeight - sp.scrollTop;
    if (need > room) { spacer.style.blockSize = `${need - room}px`; cv.after(spacer); }
    sp.scrollBy({top: need});
    undoScroll = () => { spacer.remove(); sp.scrollTop = was; };
  };

  /** target: {track} or {track, clip}. */
  app.openDetail = target => {
    if (isOpen()) { pending = target; return app.hideDetail(); }
    app.target = target;
    const clip = target.clip && app.clip(target.clip), track = app.tracks().find(t => t.id === target.track);
    if (!track) return;
    app.setActive(opener(), {focus: false});
    const asS = asSheet();
    (asS ? sheet : detail).append(body);
    body.toggleAttribute('data-sheet', asS);
    sheet.setAttribute('aria-label', clip ? clip.label : track.name);
    detail.setAttribute('label', clip ? clip.label : track.name);
    detail.setAttribute('presentation', 'popover');
    render();
    app.paint();
    ++gen;
    openedAt = performance.now();
    if (asS) { sheetH.show({presentation: 'sheet'}); opened(); } else detail.show(opener());
    say(clip ? `${clip.label}: the timeline showed an icon and a tint; ${stateOf(clip) ? 'what is wrong' : 'the details'} and the fix are here. Focus moved into this panel; Escape closes it and returns to the clip.`
      : `${track.name}: its problems are listed here, worst first. Choosing one opens that clip.`);
  };
  app.hideDetail = () => { detail.hide(); if (sheet.open) sheetH.close(''); };

  // Focus lands on the first control once the popover or the dialog has taken it.
  const opened = () => {
    const my = gen;
    queueMicrotask(() => {
      if (my !== gen || !isOpen()) return;
      focusIn();
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (my !== gen || !isOpen()) return;
        if (!body.contains(active())) focusIn();
        if (sheet.open) clear();
      }));
    });
  };
  const closed = () => {
    gen++;
    app.target = null;
    undoScroll?.(); undoScroll = null;
    app.paint();
    if (pending) { const t = pending; pending = null; queueMicrotask(() => app.openDetail(t)); }
  };
  detail.addEventListener('x3ui-open', opened, {signal});
  detail.addEventListener('x3ui-close', closed, {signal});
  sheet.addEventListener('close', closed, {signal});

  body.addEventListener('keydown', e => {
    // an Enter that opened the detail may still be repeating: it must not press the control focus just landed on
    if (e.key === 'Enter' && (e.repeat || performance.now() - openedAt < 400) && e.target.closest('[data-act]:not([data-act=close])')) return e.preventDefault();
    if (e.key !== 'Tab') return;
    const items = [...body.querySelectorAll('button:not(:disabled)')], i = items.indexOf(active());
    if (!items.length) return;
    if (!e.shiftKey && i === items.length - 1) { e.preventDefault(); items[0].focus(); }
    else if (e.shiftKey && i <= 0) { e.preventDefault(); items.at(-1).focus(); }
  }, {signal});

  body.addEventListener('click', e => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const {track, clip} = app.target, act = b.dataset.act;
    if (act === 'close') app.hideDetail();
    else if (act === 'retry') app.retry([clip]);
    else if (act === 'move') { app.setSel([clip]); app.hideDetail(); queueMicrotask(() => { app.moveToPlayhead(); app.refocus(); }); }
    else if (act === 'play') { const c = app.clip(clip); app.playFrom(c.t); app.hideDetail(); }
    else if (act === 'mute') app.setFlag([track], 'muted', !app.tracks().find(t => t.id === track).muted);
    else if (act === 'solo') app.setFlag([track], 'solo', !app.tracks().find(t => t.id === track).solo);
    else if (act === 'show') {
      app.hideDetail();
      queueMicrotask(() => { const c = app.cellFor(clip); if (c) { app.setActive(c); say('Back on the clip in the timeline.'); } });
    } else if (act === 'open') {
      const id = b.dataset.clip, c = app.cellFor(id);
      app.reveal(c);
      app.setSel([id]);
      app.openDetail({track, clip: id});
    }
  }, {signal});

  const off = app.doc.onDirty(() => { if (isOpen() && app.target) render(); });
  signal.addEventListener('abort', () => { off(); app.hideDetail(); sheetH.dispose(); spacer.remove(); });
}
