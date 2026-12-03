import {detailHtml} from './view.js';
import {stateOf} from './data.js';

// The detail of a clip or track: an <x3ui-popover> (a sheet on a phone). Opening it moves focus
// inside; Tab stays in it; Escape closes it and focus returns to the clip that opened it.
export function installDetail(app) {
  const {cv, say, signal} = app, root = cv.getRootNode();
  const detail = cv.querySelector('#detail'), body = cv.querySelector('#body');
  let pending = null, undoScroll = null, gen = 0;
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
  const sheetTop = () => win.innerHeight - (detail.shadowRoot.querySelector('.surface')?.offsetHeight ?? detail.getBoundingClientRect().height);
  const spacer = cv.ownerDocument.createElement('div');
  const modal = on => {
    detail.toggleAttribute('aria-modal', on);
    if (on) detail.setAttribute('aria-modal', 'true');
    for (const k of cv.children) if (k !== detail) k.toggleAttribute('inert', on);
  };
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
    if (detail.open) { pending = target; return detail.hide(); }
    app.target = target;
    const clip = target.clip && app.clip(target.clip), track = app.tracks().find(t => t.id === target.track);
    if (!track) return;
    app.setActive(opener(), {focus: false});
    detail.setAttribute('label', clip ? clip.label : track.name);
    detail.setAttribute('presentation', asSheet() ? 'sheet' : 'popover');
    render();
    app.paint();
    ++gen;
    detail.show(opener());
    say(clip ? `${clip.label}: the timeline showed an icon and a tint; ${stateOf(clip) ? 'what is wrong' : 'the details'} and the fix are here. Focus moved into this panel; Escape closes it and returns to the clip.`
      : `${track.name}: its problems are listed here, worst first. Choosing one opens that clip.`);
  };
  app.hideDetail = () => detail.hide();

  // Focus lands on the first control once the popover has taken it (a sheet focuses itself right after this event).
  detail.addEventListener('x3ui-open', () => {
    const my = gen;
    queueMicrotask(() => {
      if (my !== gen || !detail.open) return;
      focusIn();
      if (detail.presentation === 'sheet') modal(true);
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (my !== gen || !detail.open) return;
        if (!body.contains(active())) focusIn();
        if (detail.presentation === 'sheet') clear();
      }));
    });
  }, {signal});
  detail.addEventListener('beforetoggle', e => { if (e.newState === 'closed') modal(false); }, {signal});
  detail.addEventListener('x3ui-close', () => {
    gen++;
    app.target = null;
    undoScroll?.(); undoScroll = null;
    app.paint();
    if (pending) { const t = pending; pending = null; queueMicrotask(() => app.openDetail(t)); }
  }, {signal});

  body.addEventListener('keydown', e => {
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
    if (act === 'retry') app.retry([clip]);
    else if (act === 'play') { const c = app.clip(clip); app.playFrom(c.t); detail.hide(); }
    else if (act === 'mute') app.setFlag([track], 'muted', !app.tracks().find(t => t.id === track).muted);
    else if (act === 'solo') app.setFlag([track], 'solo', !app.tracks().find(t => t.id === track).solo);
    else if (act === 'show') {
      detail.hide();
      queueMicrotask(() => { const c = app.cellFor(clip); if (c) { app.setActive(c); say('Back on the clip in the timeline.'); } });
    } else if (act === 'open') {
      const id = b.dataset.clip, c = app.cellFor(id);
      app.reveal(c);
      app.setSel([id]);
      app.openDetail({track, clip: id});
    }
  }, {signal});

  const off = app.doc.onDirty(() => { if (detail.open && app.target) render(); });
  signal.addEventListener('abort', () => { off(); modal(false); detail.hide(); spacer.remove(); });
}
