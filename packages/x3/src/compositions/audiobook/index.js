// @3sln/x3/audiobook: <x3-audiobook>, an audiobook player on @3sln/audiobook's engine and the player controls.
//
//   install(ui)  the driver {css: {audiobook}, dispose()}; installs the player controls and defines <x3-audiobook>
//
// The element owns a detached <audio> (moving the element in the page does not stop the book) and an engine over it.
// Its buttons call its own engine and it registers no commands: an app that wants keys, the palette or the nook on a
// player attaches the one it chooses (player-controls' `attach(el.player)`). The OS media session is opt-in
// (`media-session`), since a page has one. The speed is remembered in `ui.prefs` (`audiobook.rate`, unlisted).
//
//   el.load(book, {position, autoplay})   a promise; book as @3sln/audiobook's timeline
//   el.downloads = createDownloads(…)      optional: shows Download, and a downloaded file plays from the device
//   el.player                              the engine (a transport) for the app's own surfaces
//   media-session / el.mediaSession        this player's book owns the OS media controls (lock screen, headset)
// Events (bubbling, composed): x3-audiobook-progress {id, position, progress, finished, at}; x3-audiobook-ended {id}.
// Parts: cover, title, chapter, times, transport, tools.
import {createPlayer, audioPort} from '@3sln/audiobook';
import {fillMenu} from '../../core/menu.js';
import {single, sheet, uiOf, driverOf} from '../../internal/driver.js';
import {install as installControls, RATES, loaded, snapshot} from '../player-controls/index.js';

const SLEEP = ['off', '15', '30', 'chapter'];

export const AUDIOBOOK_CSS = `
:host{display:block;container-type:inline-size}
.top{display:flex;gap:var(--x3-space-3);align-items:center;margin-block-end:var(--x3-space-2)}
.cover{flex:none;inline-size:4.5rem;aspect-ratio:1;border-radius:var(--x3-radius-2);object-fit:cover;background:var(--x3-surface-2)}
.cover:not([src]){display:none}
.meta{min-inline-size:0;display:grid;gap:.125rem}
.title{font-weight:var(--x3-weight-strong);font-size:var(--x3-text-md);line-height:var(--x3-leading-snug)}
.author{color:var(--x3-fg-muted);font-size:var(--x3-text-sm)}
.chapter{justify-self:start;max-inline-size:100%;min-block-size:0;padding:0;font-size:var(--x3-text-sm);text-align:start;color:var(--x3-fg)}
.chapter span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.times{display:flex;justify-content:space-between;gap:var(--x3-space-2);padding-inline:.5rem;font-size:var(--x3-text-xs);font-variant-numeric:tabular-nums;color:var(--x3-fg-muted);direction:ltr;unicode-bidi:isolate}
.transport{display:flex;justify-content:center;align-items:center;gap:var(--x3-space-1);margin-block:var(--x3-space-2);direction:ltr}
.transport .x3-primary{min-inline-size:3.5rem;min-block-size:3.5rem;border-radius:var(--x3-radius-full)}
.tools{display:flex;justify-content:center;flex-wrap:wrap;gap:var(--x3-space-1)}
.tools button{font-variant-numeric:tabular-nums}
.tools span:empty{display:none}
.err{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:var(--x3-space-2);margin:var(--x3-space-2) 0 0;color:var(--x3-danger-text);font-size:var(--x3-text-sm)}
.err[hidden],[hidden]{display:none}
@container (min-inline-size:34rem){.cover{inline-size:6rem}.title{font-size:var(--x3-text-lg)}}
`;

const HTML = `<div class="top"><img class="cover" part="cover" alt=""><div class="meta">
<div class="title" part="title"></div><div class="author"></div>
<button class="x3-plain chapter" part="chapter" popovertarget="chapters" hidden><span></span><x3-icon key="chevron-down"></x3-icon></button></div></div>
<x3-player-scrubber big-step="30"></x3-player-scrubber>
<div class="times" part="times"><span class="at"></span><span class="left"></span></div>
<div class="transport" part="transport"><button class="x3-quiet" data-verb="prev"><x3-icon key="skip-back"></x3-icon></button><button class="x3-quiet" data-verb="back"><x3-icon key="replay"></x3-icon></button>
<button class="x3-primary" data-verb="toggle"><x3-icon></x3-icon></button><button class="x3-quiet" data-verb="forwardBig"><x3-icon key="forward-skip"></x3-icon></button><button class="x3-quiet" data-verb="next"><x3-icon key="skip-forward"></x3-icon></button></div>
<div class="tools" part="tools"><button class="x3-quiet rate" popovertarget="rates"></button><button class="x3-quiet sleep" popovertarget="sleep"><x3-icon key="timer"></x3-icon><span></span></button>
<button class="x3-quiet dl" hidden><x3-icon></x3-icon><span></span></button></div>
<p class="err" role="status" hidden><span></span><button class="x3-secondary retry"></button></p>
<x3-menu id="chapters" placement="bottom-start"></x3-menu><x3-menu id="rates" placement="top"></x3-menu><x3-menu id="sleep" placement="top"></x3-menu><x3-menu id="dlmenu" placement="top"></x3-menu>`;

/** The audiobook driver for `ui`: defines <x3-audiobook> and installs the player controls it is built on. */
export function install(ui) {
  const controls = installControls(ui);
  return single('audiobook', ui, {}, () => {
    let off = () => {};
    // remembered across books and sessions; a misconfigured store only means it is not remembered
    try { off = ui.prefs.define({id: 'audiobook.rate', type: 'choice', default: 1, listed: false, label: ui.i18n.cell(ui.doc.documentElement, t => t('Speed'), 'x3.player-controls'), options: RATES.map(r => ({value: r, label: `${r}×`}))}); } catch { /* not remembered */ }
    return {controls, css: {audiobook: sheet(ui, AUDIOBOOK_CSS)}, dispose() { off(); }};
  }, define);
}

function define(win) {
  if (win.customElements.get('x3-audiobook')) return;
  win.customElements.define('x3-audiobook', class X3Audiobook extends win.HTMLElement {
    static observedAttributes = ['media-session'];
    #audio; #player; #recover = null; #ui = null; #offs = []; #downloads = null; #book = null; #session = null; #shown = 0;
    constructor() {
      super();
      this.#audio = Object.assign(this.ownerDocument.createElement('audio'), {preload: 'metadata'});
      this.#player = createPlayer({
        media: audioPort(this.#audio),
        resolve: (i, b) => this.#downloads?.blobFor(b.id, i) ?? null,
        onRecover: b => this.#recover?.(b),
        onProgress: p => this.dispatchEvent(new win.CustomEvent('x3-audiobook-progress', {detail: p, bubbles: true, composed: true})),
        onEnded: b => this.dispatchEvent(new win.CustomEvent('x3-audiobook-ended', {detail: {id: b.id}, bubbles: true, composed: true})),
      });
      const root = this.attachShadow({mode: 'open'});
      root.innerHTML = HTML;
      const q = s => root.querySelector(s);
      q('x3-player-scrubber').transport = this.#player;
      q('.retry').addEventListener('click', () => this.#player.retry());
      // the transport row acts on this player's own engine
      const p = this.#player, verbs = {toggle: () => (p.playing.getValue() ? p.pause() : p.play()), back: () => p.skipBy(-10), forwardBig: () => p.skipBy(30), prev: () => p.prev(), next: () => p.next()};
      q('.transport').addEventListener('click', e => { const b = e.target.closest?.('[data-verb]'); if (b && b.getAttribute('aria-disabled') !== 'true') verbs[b.dataset.verb](); });
      q('.dl').addEventListener('click', e => this.#download(e.currentTarget));
      // a menu is filled as it opens, so ticking time never rebuilds one under the pointer
      for (const [id, fill] of [['chapters', () => this.#chapters()], ['rates', () => this.#rates()], ['sleep', () => this.#sleeps()]])
        q(`#${id}`).addEventListener('beforetoggle', e => { if (e.newState === 'open' && this.#ui) fill(); });
    }
    /** The engine: a transport (cells and verbs) over this element's audio. */
    get player() { return this.#player; }
    get book() { return this.#book; }
    /** Before a retry: `book => book with fresh URLs` (or update it in place), e.g. re-signing presigned URLs. */
    get recover() { return this.#recover; }
    set recover(f) { this.#recover = typeof f === 'function' ? f : null; }
    /** Whether this player's book owns the page's OS media session (the `media-session` attribute). Off by default. */
    get mediaSession() { return this.hasAttribute('media-session'); }
    set mediaSession(on) { this.toggleAttribute('media-session', !!on); }
    attributeChangedCallback() { if (this.#ui) this.#claim(); }
    /** Offline copies (`createDownloads`): shows Download, and a downloaded file plays from the device. */
    get downloads() { return this.#downloads; }
    set downloads(d) { this.#downloads = d ?? null; if (this.#ui) this.#wire(); }
    /** Load a book and park (or play) at `position` book seconds. */
    load(book, {position = 0, autoplay = false} = {}) {
      this.#book = book;
      this.#paintBook();
      if (this.#ui) this.#claim();
      return this.#player.load(book, {position, autoplay});
    }
    connectedCallback() {
      if (this.#shown) { win.clearTimeout(this.#shown); this.#shown = 0; } // moved in the page: keep playing
      if (this.#ui) return;
      const ui = this.#ui = uiOf(this);
      if (!ui) return;
      const drv = driverOf('audiobook', this), p = this.#player, root = this.shadowRoot;
      root.adoptedStyleSheets = [...ui.css.shadow, drv?.css.audiobook].filter(Boolean);
      // the speed: the remembered one, and remembered when it changes
      let pref = null;
      try { pref = ui.prefs.cell('audiobook.rate'); } catch { /* not defined: not remembered */ }
      const saved = pref?.getValue();
      if (RATES.includes(saved)) p.setRate(saved);
      this.#offs.push(
        p.rate.onDirty(() => { const r = p.rate.getValue(); if (pref && pref.getValue() !== r) ui.prefs.set('audiobook.rate', r); }),
        ui.i18n.watch(this, () => this.#paint()),
        ...['playing', 'buffering', 'title', 'position', 'duration', 'rate', 'chapter', 'chapters', 'sleep', 'sleepLeft', 'status'].map(k => p[k].onDirty(() => this.#later())),
      );
      this.#wire();
      if (this.#book) this.#claim();
      this.#paint();
    }
    disconnectedCallback() {
      // a move is a disconnect and a connect in one task; only a real removal stops the book
      this.#shown = win.setTimeout(() => {
        this.#shown = 0;
        this.#player.flush();
        this.#player.pause();
        this.#session?.();
        this.#session = null;
        this.#offs.splice(0).forEach(f => f?.());
        this.#offDl?.();
        this.#offDl = null;
        this.#ui = null;
      });
    }
    // with `media-session`, the OS media controls follow the book in this player
    #claim() {
      const b = this.#book, drv = driverOf('audiobook', this);
      this.#session?.();
      this.#session = null;
      if (b && this.mediaSession) this.#session = drv?.controls.session(this.#player, {metadata: () => ({title: b.title ?? '', artist: b.author ?? '', artwork: b.cover ? [{src: b.cover}] : []})}) ?? null;
    }
    #wire() {
      this.#offDl?.();
      const d = this.#downloads;
      this.#offDl = d?.state.onDirty(() => this.#later()) ?? null;
      this.#later();
    }
    #offDl = null;
    #queued = false;
    #later() { if (!this.#queued) { this.#queued = true; queueMicrotask(() => { this.#queued = false; if (this.#ui) this.#paint(); }); } }
    #t(f, scope = 'x3.audiobook') { return this.#ui.i18n.text(this, f, scope); }
    #paintBook() {
      const q = s => this.shadowRoot.querySelector(s), b = this.#book;
      q('.title').textContent = b?.title ?? '';
      q('.author').textContent = b?.author ?? '';
      if (b?.cover) q('.cover').src = b.cover; else q('.cover').removeAttribute('src');
    }
    #paint() {
      const ui = this.#ui, p = this.#player, q = s => this.shadowRoot.querySelector(s);
      if (!ui) return;
      const t = this.#t.bind(this), pc = f => t(f, 'x3.player-controls'), dur = s => ui.i18n.duration(this, s);
      const pos = p.position.getValue(), len = p.duration.getValue(), ch = p.chapter.getValue();
      // the chapter's title is the label, and the way into the list
      const cb = q('.chapter');
      cb.hidden = !ch;
      cb.firstChild.textContent = ch?.title ?? '';
      cb.setAttribute('aria-label', `${ch?.title ?? ''}, ${t(tr => tr('Chapters'))}`);
      q('.at').textContent = dur(pos);
      q('.left').textContent = len ? t(tr => tr('{time} left', {time: dur(len - pos)})) : '';
      // speed and sleep: one quiet button each, the choices in a menu
      const rate = p.rate.getValue(), x = r => `${ui.i18n.number(this, r)}×`, rb = q('.rate');
      rb.textContent = x(rate);
      rb.setAttribute('aria-label', `${pc(tr => tr('Speed'))}: ${x(rate)}`);
      const sleep = p.sleep.getValue(), left = p.sleepLeft.getValue(), sb = q('.sleep');
      sb.lastChild.textContent = left != null ? dur(left) : '';
      sb.setAttribute('aria-label', sleep === 'off' ? pc(tr => tr('Sleep timer')) : `${pc(tr => tr('Sleep timer'))}: ${left != null ? dur(left) : this.#sleepText(sleep)}`);
      sb.setAttribute('aria-pressed', String(sleep !== 'off'));
      // the transport row: labels from x3's player strings, state from the engine; disabled until something is loaded
      const on = loaded(snapshot(p)), playing = p.playing.getValue(), why = pc(tr => tr('Nothing is loaded'));
      const labels = {
        toggle: playing ? pc(tr => tr('Pause')) : pc(tr => tr('Play')),
        back: pc(tr => tr('Back {#} seconds', {count: 10}).singular('Back {#} second')),
        forwardBig: pc(tr => tr('Forward {#} seconds', {count: 30}).singular('Forward {#} second')),
        prev: pc(tr => tr('Previous chapter')), next: pc(tr => tr('Next chapter')),
      };
      for (const b of q('.transport').children) {
        b.setAttribute('aria-label', labels[b.dataset.verb]);
        if (on) b.removeAttribute('aria-disabled'); else b.setAttribute('aria-disabled', 'true');
        if (on) b.removeAttribute('aria-description'); else b.setAttribute('aria-description', why);
      }
      const tb = q('[data-verb=toggle]');
      tb.firstChild.setAttribute('key', playing ? 'pause' : 'play');
      if (playing && p.buffering.getValue()) tb.setAttribute('aria-busy', 'true'); else tb.removeAttribute('aria-busy');
      this.#paintDownload();
      // a book that cannot be reached says so, with a way to try again
      const err = q('.err'), failed = p.status.getValue() === 'error';
      err.hidden = !failed;
      err.firstChild.textContent = failed ? t(tr => tr("Can't play this book right now.")) : '';
      q('.retry').textContent = t(tr => tr('Try again'));
    }
    #sleepText(v) { return this.#t(tr => (v === 'off' ? tr('Off') : v === 'chapter' ? tr('End of chapter') : tr('{#} minutes', {count: +v}).singular('{#} minute')), 'x3.player-controls'); }
    #fill(id, label, items) {
      const m = this.shadowRoot.querySelector(`#${id}`);
      m.setAttribute('label', label);
      fillMenu(m, items);
      for (const b of m.querySelectorAll('[aria-checked]')) b.setAttribute('role', 'menuitemradio'); // one of several
    }
    #chapters() {
      const p = this.#player, at = p.chapter.getValue()?.index;
      this.#fill('chapters', this.#t(tr => tr('Chapters')), p.chapters.getValue().map(c => ({label: c.title || this.#ui.i18n.duration(this, c.at), checked: c.index === at, run: () => p.toChapter(c.index)})));
    }
    #rates() {
      const p = this.#player, rate = p.rate.getValue();
      this.#fill('rates', this.#t(tr => tr('Speed'), 'x3.player-controls'), RATES.map(r => ({label: `${this.#ui.i18n.number(this, r)}×`, checked: r === rate, run: () => p.setRate(r)})));
    }
    #sleeps() {
      const p = this.#player, now = p.sleep.getValue();
      this.#fill('sleep', this.#t(tr => tr('Sleep timer'), 'x3.player-controls'), SLEEP.map(v => ({label: this.#sleepText(v), checked: v === now, run: () => p.setSleep(v)})));
    }
    #paintDownload() {
      const d = this.#downloads, b = this.#book, btn = this.shadowRoot.querySelector('.dl'), t = this.#t.bind(this);
      btn.hidden = !d?.supported || !b;
      if (btn.hidden) return;
      const r = d.get(b.id), s = r?.status ?? 'none', icon = btn.firstChild, label = btn.lastChild;
      const pct = r?.total ? r.received / r.total : 0;
      const busy = s === 'queued' || s === 'downloading';
      icon.setAttribute('key', s === 'done' ? 'check' : busy ? 'cloud-download' : 'download');
      label.textContent = busy ? this.#ui.i18n.number(this, pct, {style: 'percent'}) : '';
      btn.setAttribute('aria-label', t(tr => (s === 'done' ? tr('On this device') : busy ? tr('Cancel download') : s === 'paused' || s === 'error' ? tr('Resume download') : tr('Download'))));
      if (busy) btn.setAttribute('aria-description', t(tr => tr('Downloading {percent}', {percent: label.textContent}))); else btn.removeAttribute('aria-description');
      btn.dataset.state = s;
    }
    #download(btn) {
      const d = this.#downloads, b = this.#book;
      if (!d || !b) return;
      const s = d.get(b.id)?.status;
      if (s === 'queued' || s === 'downloading') return d.cancel(b.id);
      if (s !== 'done') return d.add(b).catch(() => {});
      // on this device: the one thing left to do with it is to remove it
      const m = this.shadowRoot.querySelector('#dlmenu');
      m.setAttribute('label', this.#t(tr => tr('On this device')));
      fillMenu(m, [{label: this.#t(tr => tr('Remove from this device')), icon: 'delete', run: () => d.remove(b.id)}]);
      m.toggle(btn);
    }
  });
}
