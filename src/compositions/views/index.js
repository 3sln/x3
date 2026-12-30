// @3sln/x3/views: changing what shows inside a surface that stays open. `install(ui)` defines `<x3-views>` and returns
// `{navigator(container, options), dialog(options), dispose()}`.
//
//   <x3-views selected="b"><section slot="a">…</section><section slot="b">…</section></x3-views>
//
// The element shows one of the views the app keeps in it; `swipe` lays them side by side to be swiped through. The navigator is a
// stack (after Flutter's Navigator): `push(builder)` goes deeper and resolves with what `pop(value)` was given. Neither touches
// the browser's history: `onChange` reports a change, and a bridge is the app's. `dialog` is a dialog whose content the app
// renders, with a navigator in it.
import {single, uiOf} from '../../internal/driver.js';
import {sheet} from '../../core/sheet.js';
import {LAYERS} from '../../core/tokens.js';
import {stage} from './stage.js';

const VIEWS_CSS = () => `${LAYERS}@layer x3.base{
:where(.x3-nav){position:relative;min-inline-size:0}
:where(.x3-nav[data-moving]){overflow-x:clip}
:where(.x3-nav-view){min-inline-size:0}
.x3-nav-view[hidden]{display:none}
:where(.x3-nav-view[data-out]){position:absolute;inset-inline:0;pointer-events:none}
:where(.x3-nav-head){display:flex;align-items:center;gap:var(--x3-space-2);min-inline-size:0;margin-block-end:var(--x3-space-4)}
:where(.x3-nav-head)>:where(h2){flex:1;min-inline-size:0;margin:0;overflow-wrap:break-word}
:where(.x3-nav-head)>:where(h2):focus{outline:none}
:where(.x3-nav-head)>:where(.x3-nav-back){order:-1;flex:none;margin-block:calc(-1 * var(--x3-space-2));margin-inline-start:calc(-1 * var(--x3-space-2))}
:where(.x3-nav-head)>:where(.x3-nav-back:dir(rtl))>*{scale:-1 1}
:where(.x3-nav-head)>:where([hidden]){display:none}
}`;
/** The navigator's and the dialog header's sheet: `views(node)` is the copy for that node's document. */
export const views = /* @__PURE__ */ sheet(() => VIEWS_CSS());
const adopt = node => {
  const root = node.getRootNode(), s = root.adoptedStyleSheets && views(root);
  if (s && !root.adoptedStyleSheets.includes(s)) root.adoptedStyleSheets = [...root.adoptedStyleSheets, s];
};

// each view is a box around its slot, as high as the element (a stretched grid item, so a percentage works in it), so the app's own elements are never styled, hidden or moved
const ELEMENT = /* @__PURE__ */ sheet(`:host{display:grid;grid-template-columns:minmax(0,1fr);position:relative;min-inline-size:0}
.track{display:grid;grid-template-columns:minmax(0,1fr);min-inline-size:0}
:host([hidden]){display:none}
:host([data-moving]){overflow-x:clip}
.view{min-inline-size:0}
.view[hidden]{display:none}
.view[data-out]{position:absolute;inset-inline:0;pointer-events:none}
.track[data-swipe]{display:flex;overflow-x:auto;overflow-y:hidden;overscroll-behavior-x:contain;scroll-snap-type:x mandatory;scrollbar-width:none}
.track[data-swipe]::-webkit-scrollbar{display:none}
.track[data-swipe]>.view{flex:0 0 100%;scroll-snap-align:start;scroll-snap-stop:always}`);

/** The views driver for `ui`: `{navigator(container, options), dialog(options), dispose()}`. */
export function install(ui) {
  return single('views', ui, {}, () => {
    const live = new Set();
    const make = (container, options) => {
      const n = navigator(ui, container, options), end = n.dispose;
      live.add(n);
      n.dispose = () => { live.delete(n); end(); };
      return n;
    };
    return {navigator: make, dialog: options => dialog(ui, make, options), dispose() { for (const n of [...live]) n.dispose(); }};
  }, define);
}

/**
 * A stack of views in `container`, one shown at a time. Options: `heading` (an element outside the views that names the
 * current one and takes a new view's focus, instead of the view's own heading), `onChange({key, title, depth, direction})`.
 */
function navigator(ui, container, {heading = null, onChange} = {}) {
  const {win, doc} = ui, ac = new win.AbortController(), o = {signal: ac.signal};
  const routes = []; // the current one last: {key, title, canPop, box, roots, cleanup, resolve, scroll, focus}
  adopt(container);
  container.classList.add('x3-nav');
  const show = stage(ui, container, {heading: () => heading});
  const top = () => routes.at(-1) ?? null;
  let asking = false;

  const make = (view, {key = null, title = null, canPop} = {}) => {
    const box = doc.createElement('div'), r = {key, title, canPop, box, roots: () => [box], cleanup: null};
    box.className = 'x3-nav-view';
    r.popped = new Promise(resolve => { r.resolve = resolve; });
    container.append(box);
    if (typeof view === 'function') r.cleanup = view(box, api) ?? null; else box.append(view);
    return r;
  };
  const drop = r => { if (typeof r.cleanup === 'function') r.cleanup(); r.box.remove(); };
  const go = (a, b, direction, gone = []) => show.change(a, b, {direction, kind: ui.env().compact ? 'slide' : 'fade',
    before: () => onChange?.({key: b.key, title: b.title, depth: routes.length, direction}), done: () => gone.forEach(drop)});
  /** Back to the route at `i`; the one on top answers `value`, those between answer nothing. */
  const popTo = (i, value) => {
    const a = top(), gone = routes.splice(i + 1);
    for (const r of gone.toReversed()) r.resolve(r === a ? value : undefined);
    go(a, top(), 'back', gone);
  };

  const api = {
    /**
     * Go deeper, to `view`: a function given the view's empty element (and this navigator), which renders into it and may
     * return its cleanup, or an element. Options: `title`, `key`, `canPop` (`() => boolean`, or a promise of one: asked by
     * `maybePop`, Escape and Back). Resolves with what `pop(value)` was given, or undefined.
     */
    push(view, options) {
      const a = top(), r = make(view, options);
      routes.push(r);
      go(a, r, a ? 'forward' : 'none');
      return r.popped;
    },
    /** Put `view` in the current one's place. Takes what `push` takes. */
    replace(view, options) {
      const a = routes.pop(), r = make(view, options);
      routes.push(r);
      a?.resolve();
      go(a ?? null, r, 'none', a ? [a] : []);
      return r.popped;
    },
    /** Go back one view, answering its `push` with `value`. False on the first view: there is nowhere to go. */
    pop(value) {
      if (routes.length < 2) return false;
      popTo(routes.length - 2, value);
      return true;
    },
    /** Go back to the view `key`, or to the first one with none given. False when it is not under the current one. */
    popTo(key) {
      const i = key === undefined ? 0 : routes.findLastIndex(r => r.key === key);
      if (i < 0 || i >= routes.length - 1) return false;
      popTo(i);
      return true;
    },
    /** Go back one view if it lets go (`canPop`). Resolves false when there is nowhere to go, so the surface can close. */
    async maybePop(value) {
      const r = top();
      if (routes.length < 2) return false;
      if (asking) return true;
      asking = true;
      try { if ((await (r.canPop?.() ?? true)) && r === top()) api.pop(value); } finally { asking = false; }
      return true;
    },
    /** Change the current view's title. */
    setTitle(title) { const r = top(); if (r) { r.title = title; onChange?.({key: r.key, title, depth: routes.length, direction: 'none'}); } },
    /** The current view's key, or null. */
    get current() { return top()?.key ?? null; },
    /** How many views deep: 1 on the first. */
    get depth() { return routes.length; },
    dispose() {
      ac.abort();
      show.finish();
      for (const r of routes.splice(0).reverse()) { r.resolve(); drop(r); }
      container.classList.remove('x3-nav');
    },
  };

  // in a dialog, Escape and a phone's Back go back one view before they close it; a press on the scrim still closes it
  const dlg = container.closest('dialog');
  if (dlg) {
    const esc = e => { if (e.key === 'Escape' && !e.defaultPrevented && dlg.open && routes.length > 1) { e.preventDefault(); e.stopPropagation(); api.maybePop(); } };
    container.addEventListener('keydown', esc, o); // bubbling: what is in the view may take it first
    let scrim = false;
    dlg.addEventListener('keydown', e => { scrim = false; if (!container.contains(e.target)) esc(e); }, {capture: true, signal: ac.signal});
    dlg.addEventListener('pointerdown', e => { scrim = e.target === dlg; }, o);
    dlg.addEventListener('cancel', e => { if (e.target === dlg && !scrim && routes.length > 1) { e.preventDefault(); api.maybePop(); } scrim = false; }, o);
  }
  return api;
}

let seq = 0;
/**
 * A dialog whose content the app renders: `render(el, {close, nav, dialog})` fills `el` and may return its cleanup. A sheet on a
 * phone, named by `title`; `nav.push(render, {title, tools})` goes deeper, with a Back button beside the title. `tools` is an
 * element (or a list) at the end of the title's line. Typing in it counts as unsaved input (or pass `dirty`). Also:
 * `presentation`, `returnFocus`, `className`. Resolves with what `close(value)` was given, or '' when it was dismissed.
 */
async function dialog(ui, make, {title, render, tools, presentation = 'auto', dirty, returnFocus, className, parent} = {}) {
  const {doc} = ui, dlg = doc.createElement('dialog'), head = doc.createElement('div'), h = doc.createElement('h2'), body = doc.createElement('div'), back = doc.createElement('button');
  let touched = false, value = '';
  if (className) dlg.className = className;
  h.id = `x3-views-${++seq}`;
  dlg.setAttribute('aria-labelledby', h.id);
  head.className = 'x3-nav-head';
  back.type = 'button';
  back.className = 'x3-quiet x3-round x3-nav-back';
  back.hidden = true;
  back.innerHTML = '<x3-icon key="back"></x3-icon>';
  head.append(h, back);
  dlg.append(head, body);
  (parent ?? doc.body).append(dlg);
  const T = s => ui.i18n.text(dlg, s, 'x3'); // a string, or `tr => string`
  const extras = new Map(); // route key -> its tools
  let shown = title;
  const label = () => { h.textContent = T(shown); back.setAttribute('aria-label', T(tr => tr('Back'))); };
  const unwatch = ui.i18n.watch(dlg, label);
  label();
  const nav = make(body, {heading: h, onChange: v => {
    shown = v.title ?? title;
    label();
    back.hidden = v.depth < 2;
    while (back.nextSibling) back.nextSibling.remove(); // the title keeps its place, and so the focus
    back.after(...[].concat(extras.get(v.key) ?? []));
  }});
  const push = nav.push, tooled = f => (view, {key = `x3-${++seq}`, tools: t, ...rest} = {}) => { extras.set(key, t); return f(view, {...rest, key}); };
  nav.push = tooled(push);
  nav.replace = tooled(nav.replace);
  const close = (v = '') => { value = v; dlg.close(typeof v === 'string' ? v : ''); };
  back.addEventListener('click', () => nav.maybePop());
  for (const t of ['input', 'change']) dlg.addEventListener(t, () => { touched = true; });
  try {
    nav.push(el => render(el, {close, nav, dialog: dlg}), {title, tools});
    const result = await ui.dialog(dlg, {dirty: dirty ?? (() => touched), returnFocus}).show({presentation});
    return value === '' ? result : value;
  } finally {
    // the result is out; the content stays until the dialog has left the screen
    Promise.allSettled(dlg.getAnimations().map(a => a.finished)).then(() => { unwatch(); nav.dispose(); ui.dialog(dlg).dispose(); dlg.remove(); });
  }
}

function define(win) {
  if (win.customElements.get('x3-views')) return;
  const doc = win.document;
  win.customElements.define('x3-views', class X3Views extends win.HTMLElement {
    static observedAttributes = ['selected', 'swipe'];
    #views = new Map(); #track; #stage = null; #mo = null; #ro = null; #at = null; #soon = false; #ac = null; #timer = 0; #swiped = false;

    constructor() {
      super();
      const root = this.attachShadow({mode: 'open'});
      root.adoptedStyleSheets = [ELEMENT(doc)];
      root.innerHTML = '<div class="track" part="track"></div>';
      this.#track = root.firstChild;
    }
    connectedCallback() {
      this.#ac = new win.AbortController();
      this.#stage = stage(uiOf(this), this);
      this.#mo = new win.MutationObserver(() => this.#sync());
      this.#mo.observe(this, {childList: true});
      let wide = 0;
      this.#ro = new win.ResizeObserver(() => { if (this.clientWidth !== wide) { wide = this.clientWidth; if (this.swipe) this.#scroll(false); } });
      this.#ro.observe(this);
      // the swipe ended: `scrollend` where there is one, else no scroll for a moment
      const o = {signal: this.#ac.signal};
      if ('onscrollend' in win) this.#track.addEventListener('scrollend', () => this.#landed(), o);
      else this.#track.addEventListener('scroll', () => { win.clearTimeout(this.#timer); this.#timer = win.setTimeout(() => this.#landed(), 120); }, o);
      this.#sync();
    }
    disconnectedCallback() {
      this.#ac?.abort(); this.#mo?.disconnect(); this.#ro?.disconnect(); this.#stage?.finish();
      win.clearTimeout(this.#timer);
    }
    // together: a renderer may set the attribute before or after the views it names
    attributeChangedCallback() {
      if (this.#soon || !this.isConnected) return;
      this.#soon = true;
      win.queueMicrotask(() => this.settleAttributes());
    }
    /** Take changed attributes in now instead of in the microtask. */
    settleAttributes() { if (!this.#soon) return; this.#soon = false; if (this.isConnected) this.#sync(); }

    /** The name of the view shown (the `selected` attribute; the first view without one). */
    get selected() { return this.getAttribute('selected') ?? this.#at?.name ?? null; }
    set selected(name) { if (name == null) this.removeAttribute('selected'); else this.setAttribute('selected', name); }
    /** Whether the views are swiped through, side by side. */
    get swipe() { return this.hasAttribute('swipe'); }
    set swipe(on) { this.toggleAttribute('swipe', !!on); }
    /** The views' names, in order. */
    get views() { return [...this.#views.keys()]; }

    #sync() {
      // nested, and both change: the outer one first, since each remembers the page's scroll position for the view it leaves
      const outer = this.parentElement?.closest('x3-views');
      if (outer) outer.settleAttributes();
      for (const c of this.children) this.#mo.observe(c, {attributes: true, attributeFilter: ['slot']}); // observing one again does nothing
      const names = new Set([...this.children].map(c => c.slot).filter(Boolean)), track = this.#track, swipe = this.swipe;
      for (const [name, v] of this.#views) if (!names.has(name)) { this.#views.delete(name); if (v !== this.#at) v.box.remove(); }
      const next = new Map([...names].map(name => [name, this.#views.get(name) ?? this.#make(name)]));
      this.#views = next;
      let i = 0;
      for (const v of next.values()) { if (track.children[i] !== v.box) track.insertBefore(v.box, track.children[i] ?? null); i++; }
      const want = this.getAttribute('selected'), b = want == null ? next.get(this.#at?.name) ?? next.values().next().value : next.get(want); // a name with no view yet: what shows stays
      const was = track.hasAttribute('data-swipe');
      if (swipe !== was) { this.#stage.finish(); track.toggleAttribute('data-swipe', swipe); }
      if (swipe) {
        const moved = b && b !== this.#at;
        if (b) {
          if (this.#at && !next.has(this.#at.name)) this.#at.box.remove();
          this.#at = b;
        }
        for (const v of next.values()) { v.box.hidden = false; v.box.inert = v !== this.#at; } // the page beside is seen as it comes in, and only then reached
        if (moved || !was) this.#scroll(was && !this.#swiped);
        this.#swiped = false;
        return;
      }
      if (was) for (const v of next.values()) { v.box.hidden = v !== this.#at; v.box.inert = false; }
      if (!b || b === this.#at) return;
      const a = this.#at, order = [...next.keys()], from = a ? order.indexOf(a.name) : -1;
      this.#at = b;
      // the order of the views is the direction: a later one comes from the end side, and going back it leaves that way
      this.#stage.change(a, b, {direction: a ? (from < 0 || order.indexOf(b.name) > from ? 'forward' : 'back') : 'none', kind: this.getAttribute('motion') ?? 'slide',
        done: () => {
          if (a && !this.#views.has(a.name)) a.box.remove();
          if (a) this.dispatchEvent(new win.CustomEvent('x3-settled', {bubbles: true, detail: {selected: b.name, from: a.name}}));
        }});
    }
    #make(name) {
      const box = doc.createElement('div'), slot = doc.createElement('slot');
      box.className = 'view';
      box.setAttribute('part', 'view');
      box.hidden = true;
      slot.name = name;
      box.append(slot);
      return {name, box, roots: () => slot.assignedElements()};
    }

    #scroll(smooth) {
      const v = this.#at;
      if (!v || !v.box.isConnected) return;
      const by = v.box.getBoundingClientRect().left - this.#track.getBoundingClientRect().left;
      if (Math.abs(by) < 1) return;
      const calm = uiOf(this)?.env().reducedMotion;
      this.#track.scrollBy({left: by, behavior: smooth && !calm ? 'smooth' : 'instant'});
    }
    /** A swipe came to rest: the view in the middle is the selected one. */
    #landed() {
      if (!this.swipe) return;
      const r = this.#track.getBoundingClientRect(), mid = r.left + r.width / 2;
      const v = [...this.#views.values()].find(x => { const b = x.box.getBoundingClientRect(); return b.left <= mid && b.right > mid; });
      if (!v || v === this.#at) return;
      this.#swiped = true;
      this.selected = v.name;
      this.dispatchEvent(new win.CustomEvent('x3-select', {bubbles: true, detail: {selected: v.name}}));
    }
  });
}
