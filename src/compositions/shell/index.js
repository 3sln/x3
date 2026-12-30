// @3sln/x3/shell: the app shell, for apps with no nook and for while the nook is off.
// `install(ui, {nook, nav})` returns the shell driver and defines `<x3-shell>`: a skip link, the app's destinations as a
// bottom bar, a rail or a sidebar (by the shell's own width), the page's header (Back, the title, "⋯" for the page's
// actions), and `main`, which is the app's alone. The destinations are `ui.commands` with an `href`, the same ones the nook lists, so
// one declaration drives both modes. Inside an on nook frame the navigation hides and the page's actions become the
// nook's contextual items; off, they are the header's "⋯". The markup is the server's too (`ssr.shell`): links work
// without script, and the element takes them over when it upgrades. `tabs(list)` is the in-page tab pattern.
import {single, uiOf, driverOf} from '../../internal/driver.js';
import {cell, constant, isCell} from '../../internal/cells.js';
import {sheet} from '../../core/sheet.js';
import {focusTo} from '../../core/focus.js';
import {shellCss} from './css.js';
import {navList, head, esc, badge} from './markup.js';

export {shellCss};
/** The shell sheet (the shell, its navigation and header, and `.x3-tabs`): `shell(node)` is the copy for that node's document. */
export const shell = /* @__PURE__ */ sheet(() => shellCss());

const adopt = node => {
  const root = node.getRootNode(), s = root.adoptedStyleSheets && shell(root);
  if (s && !root.adoptedStyleSheets.includes(s)) root.adoptedStyleSheets = [...root.adoptedStyleSheets, s];
};
const read = v => (isCell(v) ? v.getValue() : v);
const FRAME = 'x3-nook-frame';

/**
 * The shell driver for `ui`: `{page(options), current, inNook, items(), open(anchor), dispose()}`. Options: `nook` (the
 * nook driver, so its frame is known before any `<x3-shell>` connects), `nav` (`state => boolean`: which commands are
 * destinations; default every listed command with an `href`), `header` (`el => dispose?`: draws the app's own controls,
 * such as a sync state, into the header, before "⋯"; called for each `<x3-shell>`).
 */
export function install(ui, options = {}) {
  return single('shell', ui, options, () => driver(ui, options), define);
}

function driver(ui, {nook = null, nav = s => !!s.href, header = null} = {}) {
  const doc = ui.doc, root = doc.documentElement, T = s => ui.i18n.text(root, t => t(s), 'x3');
  const pages = [], current = cell(null), inNook = cell(false);
  let frame = null, offFrame = null, offCmds = null, bridged = null, ids = 0;

  /**
   * Page actions as menu items: an item as given, a command name as that command (gone, unlisted, or its `when` does not
   * hold: left out, and a separator with nothing on one side goes too).
   */
  const items = () => (current.getValue()?.actions ?? []).flatMap(a => {
    if (typeof a !== 'string' || a === '-') return [a];
    const s = ui.commands?.get(a);
    return s?.listed && !s.contextual ? [{label: s.label, icon: s.icon, description: s.description ?? undefined, disabled: !s.enabled, keys: s.keys[0],
      run: e => ui.commands.invoke(a, undefined, {source: 'control', event: e})}] : [];
  }).filter((a, i, all) => a !== '-' || (i && all[i - 1] !== '-' && all.slice(i).some(x => x !== '-')));

  // while the nook is on, the page's own items are commands in a group of their own that holds here (it comes first); a
  // command the page names stays where its own group and `when` put it
  const bridge = p => {
    if (bridged === p) return;
    offCmds?.(); offCmds = null; bridged = p;
    if (!p || !ui.commands) return;
    const here = constant(true), group = p.title ?? ui.i18n.cell(root, t => t('More actions'), 'x3');
    offCmds = ui.commands.register(p.actions.filter(a => a && typeof a === 'object' && a.label != null).map((a, i) => ({
      name: `x3.page.${p.id}.${i}`, label: typeof a.label === 'function' ? ui.i18n.cell(root, a.label, 'x3') : a.label,
      description: typeof a.description === 'function' ? ui.i18n.cell(root, a.description, 'x3') : a.description,
      icon: a.icon, group, when: here, disabled: a.disabled || false, ...(a.quick != null && {quick: a.quick}),
      run: (payload, meta) => (a.items ? ui.openMenu(a.items, {anchor: meta?.invoker ?? frame?.anchor, label: ui.i18n.text(root, a.label, 'x3')}) : a.run?.(meta?.event, a)),
    })));
  };
  const sync = () => {
    const on = read(frame?.mode) === 'on';
    inNook.setValue(on);
    bridge(on ? current.getValue() : null);
  };
  const publish = () => { const p = pages.at(-1); current.setValue(p ? {...p} : null); sync(); };
  const setFrame = f => {
    if (!f || f === frame || !isCell(f.mode)) return;
    offFrame?.();
    frame = f;
    offFrame = f.mode.onDirty(sync);
    sync();
  };
  const onChange = e => setFrame(e.composedPath()[0]); // a frame that upgraded or changed (one per document)
  doc.addEventListener('x3-nook-change', onChange);
  if (nook?.frame) setFrame(nook.frame);

  const d = {
    /**
     * Declare the page now shown: `{title, back, actions, nav}`. `title` is a string or a cell, `back` an href or a function,
     * `actions` `fillMenu` items (with `description` and `danger`) and command names; `nav: false` sets the navigation aside
     * while the page shows. Returns `{update(patch), dispose()}`:
     * the newest live page is the current one, and disposing it brings back the one before.
     */
    page(options = {}) {
      const p = {id: ++ids, title: null, back: null, actions: [], ...options};
      pages.push(p);
      publish();
      return {
        update(patch) { if (pages.includes(p)) { Object.assign(p, patch); publish(); } },
        dispose() { const i = pages.indexOf(p); if (i >= 0) { pages.splice(i, 1); publish(); } },
      };
    },
    /** A cell of the current page (`{title, back, actions}`), or null. */
    current,
    /** A cell: true while the page's actions are the nook's (an on nook frame), false while the page shows them itself. */
    inNook,
    items,
    /** Open the page's actions as a menu at `anchor` (an element or a point). Returns the menu, or null when there is none. */
    open: anchor => ui.openMenu?.(items(), {anchor, label: T('More actions'), placement: 'bottom-end'}) ?? null,
    /** The nook frame the shell follows (null without one). */
    get frame() { return frame; },
    nav, setFrame, header,
    dispose() { doc.removeEventListener('x3-nook-change', onChange); offFrame?.(); bridge(null); pages.length = 0; current.setValue(null); },
  };
  return d;
}

let seq = 0;
function define(win) {
  if (win.customElements.get('x3-shell')) return;
  const doc = win.document;
  const icon = k => `<x3-icon key="${esc(k)}"></x3-icon>`;

  win.customElements.define('x3-shell', class X3Shell extends win.HTMLElement {
    #offs = []; #sig = null; #own = false; #nav; #main; #head; #inset = false; #frame = null; #painted = false;

    connectedCallback() {
      const D = driverOf('shell', this), ui = uiOf(this);
      adopt(this);
      this.#parts();
      if (!D || !ui) return;
      const T = s => ui.i18n.text(this, t => t(s), 'x3');
      this.#T = T;
      for (let n = this.parentNode; n; n = n.parentNode ?? n.host) if (n.localName === FRAME) { this.#frame = n; break; }
      if (this.#frame) D.setFrame(this.#frame);
      const ac = new win.AbortController(), o = {signal: ac.signal};
      this.#offs.push(() => ac.abort());
      const nav = () => this.#paintNav(ui, D), hd = () => { this.#paintHead(D); this.#paintAside(D); }, mode = () => this.#paintMode(D);
      if (ui.commands) for (const t of ['registry', 'change']) ui.commands.addEventListener(t, () => { nav(); this.#paintMore(D); }, o);
      this.#offs.push(D.current.onDirty(hd), D.inNook.onDirty(mode), ui.i18n.watch(this, () => { this.#sig = null; this.#labels(); nav(); }));
      // a destination runs its command (an app's router, else the link's own navigation); a modified click stays the browser's
      this.#nav.addEventListener('click', e => {
        const a = e.target.closest?.('a[data-name]'), more = e.target.closest?.('.x3-shell-menu button');
        if (more) { this.#frame?.openMenu({anchor: more}); return; }
        if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || !ui.commands?.has(a.dataset.name)) return;
        e.preventDefault();
        a.closest('details')?.removeAttribute('open');
        ui.commands.invoke(a.dataset.name, undefined, {source: 'control', invoker: a, event: e});
      }, o);
      // the bar's overflow is a disclosure: Escape and a press outside close it (it takes Escape before the page, like an overlay)
      this.#nav.addEventListener('keydown', e => {
        const dt = e.key === 'Escape' && !e.defaultPrevented && e.target.closest?.('details[open]');
        if (dt) { e.preventDefault(); dt.removeAttribute('open'); focusTo(dt.querySelector('summary')); }
      }, o);
      doc.addEventListener('pointerdown', e => { for (const dt of this.#nav.querySelectorAll('details[open]')) if (!e.composedPath().includes(dt)) dt.removeAttribute('open'); }, o);
      this.#head.addEventListener('click', e => {
        const b = e.target.closest?.('button'), p = D.current.getValue();
        if (!b || !p) return;
        if (b.matches('.x3-shell-back')) { typeof p.back === 'function' ? p.back(e) : win.history.back(); return; }
        if (!b.matches('.x3-shell-actions')) return;
        focusTo(b, {preventScroll: true, quiet: true}); // the menu returns focus here (a click does not focus a button everywhere)
        const m = D.open(b);
        if (!m) return;
        b.setAttribute('aria-expanded', 'true');
        m.addEventListener('toggle', ev => ev.newState === 'closed' && b.setAttribute('aria-expanded', 'false'));
      }, o);
      // the bottom bar is the app's own dock: toasts and floating chrome keep above it while it sits at the window's bottom
      const ro = new win.ResizeObserver(() => this.#dock());
      ro.observe(this); ro.observe(this.#nav);
      win.addEventListener('resize', () => this.#dock(), o);
      this.#offs.push(() => { ro.disconnect(); this.#undock(); });
      if (D.header) {
        const end = doc.createElement('div');
        end.className = 'x3-shell-end';
        this.#head.querySelector('.x3-shell-end')?.remove();
        this.#head.querySelector('.x3-shell-actions').before(end);
        const off = D.header(end);
        this.#offs.push(() => { if (typeof off === 'function') off(); end.remove(); });
      }
      this.#labels();
      nav(); hd(); mode();
    }

    disconnectedCallback() { this.#offs.splice(0).forEach(f => f?.()); this.#frame = null; }

    #T = s => s;
    /** Find the server's parts, or make them: the skip link, the nav, the header and `main` (in that order). */
    #parts() {
      const $ = s => this.querySelector(`:scope > ${s}`);
      let main = $('main');
      if (!main) {
        main = doc.createElement('main');
        main.append(...[...this.childNodes].filter(n => !(n.nodeType === 1 && n.matches('.x3-shell-skip,.x3-shell-brand,nav,.x3-shell-head'))));
        this.append(main);
      }
      if (!main.id) main.id = `x3-main-${++seq}`;
      if (!main.hasAttribute('tabindex')) main.tabIndex = -1;
      let nav = $('nav');
      if (!nav) { nav = doc.createElement('nav'); nav.innerHTML = '<ul></ul>'; (this.querySelector(':scope > .x3-shell-head') ?? main).before(nav); }
      nav.classList.add('x3-shell-nav');
      if (this.hasAttribute('label')) nav.setAttribute('aria-label', this.getAttribute('label'));
      if (!$('.x3-shell-skip')) this.insertAdjacentHTML('afterbegin', `<a class="x3-shell-skip" href="#${esc(main.id)}">Skip to content</a>`);
      if (!$('.x3-shell-head')) main.insertAdjacentHTML('beforebegin', head({icon}));
      this.#nav = nav; this.#main = main; this.#head = $('.x3-shell-head');
    }

    #labels() {
      const T = this.#T, skip = this.querySelector(':scope > .x3-shell-skip'), $ = s => this.#head.querySelector(s);
      if (skip) skip.textContent = T('Skip to content');
      $('.x3-shell-back')?.setAttribute('aria-label', T('Back'));
      $('.x3-shell-actions')?.setAttribute('aria-label', T('More actions'));
    }

    /** The destinations from the registry (none registered: the server's links stay), those a dialog suspends too: they are under its scrim. */
    #paintNav(ui, D) {
      if (!ui.commands) return;
      const dests = ui.commands.list({all: true}).filter(s => s.listed && s.label && D.nav(s)).sort((a, b) => b.priority - a.priority || a.order - b.order);
      if (!dests.length && !this.#own) return;
      const T = this.#T, menu = this.#frame && {label: T('More')};
      const sig = JSON.stringify([dests.map(s => [s.name, s.href, String(s.label), s.icon]), !!menu, T('More')]);
      if (sig !== this.#sig) {
        const at = this.#nav.contains(doc.activeElement) ? doc.activeElement : null, name = at?.dataset.name, wasMenu = !!at?.closest('.x3-shell-menu');
        this.#nav.innerHTML = navList(dests.map(s => ({name: s.name, href: s.href, label: String(s.label), icon: s.icon})), {icon, menu, more: T('More')});
        this.#sig = sig; this.#own = true;
        if (at) focusTo(wasMenu ? this.#nav.querySelector('.x3-shell-menu button') : this.#nav.querySelector(`a[data-name="${win.CSS.escape(name ?? '')}"]`));
      }
      for (const a of this.#nav.querySelectorAll('a[data-name]')) {
        const s = ui.commands.get(a.dataset.name);
        if (s?.current) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
        const n = badge(s?.badge); // in place: a count that changes never rebuilds the links
        if (n !== (a.badge ?? '')) {
          a.badge = n;
          for (const el of a.querySelectorAll('.x3-shell-badge,.x3-sr-only')) el.remove();
          a.insertAdjacentHTML('beforeend', n);
        }
        if (s && !s.enabled && !s.suspended) a.setAttribute('aria-disabled', 'true'); else a.removeAttribute('aria-disabled');
      }
    }

    /** The current page's title, Back and "⋯" (no page declared: the server's header stays). */
    #paintHead(D) {
      const p = D.current.getValue() ?? (this.#painted ? {back: null, actions: []} : null), h = this.#head; // a page went: its Back and "⋯" go too
      if (!p) return;
      this.#painted = true;
      const h1 = h.querySelector('h1');
      if (h1 && 'title' in p) h1.textContent = String(read(p.title) ?? '');
      let b = h.querySelector('.x3-shell-back');
      const want = typeof p.back === 'string' ? 'a' : 'button';
      if (b && b.localName !== want) {
        const n = doc.createElement(want);
        if (want === 'button') n.type = 'button';
        n.className = b.className;
        n.setAttribute('aria-label', b.getAttribute('aria-label'));
        n.append(...b.childNodes);
        b.replaceWith(n);
        b = n;
      }
      if (b) {
        if (want === 'a') b.href = p.back;
        b.hidden = !p.back;
      }
      h.querySelector('.x3-shell-actions')?.removeAttribute('popovertarget'); // the client's menu takes over from a server-rendered one
      this.#paintMore(D);
    }

    /** "⋯" shows while it has something to list (a named command comes and goes with its `when`). */
    #paintMore(D) {
      const more = this.#painted && this.#head.querySelector('.x3-shell-actions');
      if (more) more.hidden = D.inNook.getValue() || !D.items().length;
    }

    /** `nav: false` on the page: the navigation goes, and the dock with it now (not in the resize observer, which would loop). */
    #paintAside(D) {
      const off = D.current.getValue()?.nav === false;
      if (off === (this.getAttribute('data-nav') === 'off')) return;
      const lost = off && this.#nav.contains(doc.activeElement);
      if (off) this.setAttribute('data-nav', 'off'); else this.removeAttribute('data-nav');
      this.#dock();
      if (lost) focusTo(this.#head.querySelector('h1'), {quiet: true});
    }

    #paintMode(D) {
      const on = D.inNook.getValue(), at = doc.activeElement, more = this.#head.querySelector('.x3-shell-actions');
      const menus = on ? [...doc.querySelectorAll('x3-menu')].filter(m => m.open && m.invoker === more) : [];
      const lost = on && at && (this.#nav.contains(at) || at === more || menus.some(m => m.contains(at)));
      if (on) this.setAttribute('data-nook', 'on'); else this.removeAttribute('data-nook');
      for (const m of menus) m.hide(); // the actions moved into the nook
      this.#paintHead(D);
      this.#dock();
      // what had focus is gone: once the menu has handed focus back (to a "⋯" that is hidden now), the page's heading takes it
      if (lost) win.setTimeout(() => { const a = doc.activeElement; if (!a || a === doc.body || a === more || this.#nav.contains(a)) focusTo(this.#head.querySelector('h1'), {quiet: true}); });
    }

    #dock() {
      const nav = this.#nav, r = nav.getBoundingClientRect(), cs = win.getComputedStyle(nav);
      const bar = cs.display !== 'none' && r.height > 0 && r.width >= this.clientWidth - 1 && Math.abs(r.bottom - win.innerHeight) < 1;
      if (!bar) return this.#undock();
      this.#inset = true;
      doc.documentElement.style.setProperty('--x3-app-inset-bottom', `${Math.max(0, r.height - parseFloat(cs.paddingBottom))}px`);
    }
    #undock() { if (this.#inset) { this.#inset = false; doc.documentElement.style.removeProperty('--x3-app-inset-bottom'); } }
  });
}

/**
 * In-page tabs over markup (the server's too): `list` is a `[role=tablist]` (class `x3-tabs` for the look) of `[role=tab]`
 * buttons or links, each `aria-controls` its `[role=tabpanel]`. The selected tab is the list's one Tab stop; the arrow keys
 * (mirrored in right-to-left text; Up and Down with `aria-orientation="vertical"`), Home and End move along it, and select as
 * they go unless `manual` (then Enter or Space selects). A link whose panel is not in the page stays a link. Fires `x3-tab`
 * (`detail: {tab, panel}`) on a change. Returns `{select(tab), dispose()}`.
 */
export function tabs(list, {manual = false} = {}) {
  adopt(list);
  const win = list.ownerDocument.defaultView, ac = new win.AbortController(), o = {signal: ac.signal};
  const all = () => [...list.querySelectorAll(':scope > [role=tab]')].filter(t => !t.hidden);
  const panel = t => { const id = t.getAttribute('aria-controls'); return id ? list.getRootNode().querySelector(`#${win.CSS.escape(id)}`) : null; };
  const select = (t, fire = true) => {
    for (const x of all()) {
      const on = x === t, p = panel(x);
      x.setAttribute('aria-selected', String(on));
      x.tabIndex = on ? 0 : -1;
      if (p) p.hidden = !on;
    }
    if (fire) list.dispatchEvent(new win.CustomEvent('x3-tab', {bubbles: true, detail: {tab: t, panel: panel(t)}}));
  };
  select(all().find(t => t.getAttribute('aria-selected') === 'true') ?? all()[0], false);
  const own = e => { const t = e.target.closest?.('[role=tab]'); return t?.parentNode === list ? t : null; };
  list.addEventListener('click', e => {
    const t = own(e);
    if (!t || !panel(t)) return; // a link to another page stays a link
    e.preventDefault();
    if (t.getAttribute('aria-selected') !== 'true') select(t);
  }, o);
  list.addEventListener('keydown', e => {
    const t = own(e), ts = all(), i = ts.indexOf(t);
    if (!t || e.altKey || e.ctrlKey || e.metaKey) return;
    const v = list.getAttribute('aria-orientation') === 'vertical', rtl = win.getComputedStyle(list).direction === 'rtl';
    const step = {ArrowRight: v ? 0 : rtl ? -1 : 1, ArrowLeft: v ? 0 : rtl ? 1 : -1, ArrowDown: v ? 1 : 0, ArrowUp: v ? -1 : 0}[e.key];
    const to = step ? ts[(i + step + ts.length) % ts.length] : e.key === 'Home' ? ts[0] : e.key === 'End' ? ts.at(-1) : null;
    if (to) { e.preventDefault(); to.focus(); if (!manual && panel(to)) select(to); }
    else if (manual && (e.key === 'Enter' || e.key === ' ') && panel(t)) { e.preventDefault(); select(t); }
  }, o);
  return {select: t => select(t), dispose: () => ac.abort()};
}
