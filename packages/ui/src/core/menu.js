// <x3ui-menu> and ui.contextMenu().
//
// A menu is a popover whose children are buttons (role=menuitem), `hr` separators, group
// labels (`role=presentation`) and, for a submenu, a nested <x3ui-menu> placed right after
// its trigger button (`aria-haspopup="menu"`). Roving focus uses the menu's own root's
// `activeElement`, so it works inside shadow roots. `fillMenu` builds the children from a
// plain item list; contextMenu() wires right-click, long-press and the context-menu key.
import {i18n} from './i18n.js';
import {showKeys} from './keys-display.js';
import {claim} from './gesture.js';
import {uiOf} from './popover.js';

export const MENU_CSS = `
::slotted(:is(button,[role^=menuitem])){border:0;background:none;font:inherit;cursor:pointer;margin:0;display:flex;align-items:center;gap:var(--x3-space-3);inline-size:100%;min-block-size:var(--x3-row-h);
  padding:0 var(--x3-space-3);border-radius:calc(var(--x3-radius-float) - var(--x3-space-1));text-align:start;
  font-size:var(--x3-control-text);color:var(--x3-fg);--x3-icon-size:var(--x3-icon-control);--x3-icon-color:var(--x3-fg-muted);outline-offset:-2px;}
::slotted(:is(button,[role^=menuitem]):hover),::slotted(:is(button,[role^=menuitem]):focus-visible),::slotted([aria-expanded=true]){background:var(--x3-state-hover);}
::slotted(:is(button,[role^=menuitem]):focus-visible){outline:none;}
::slotted(:is(button,[role^=menuitem]):disabled),::slotted([aria-disabled=true]){color:var(--x3-fg-subtle);cursor:default;}
::slotted([aria-checked=true])::after{content:"\\2713";margin-inline-start:auto;}
::slotted([aria-haspopup=menu])::after{content:"\\203A";margin-inline-start:auto;}
:host(:dir(rtl)) ::slotted([aria-haspopup=menu])::after{content:"\\2039"}
::slotted(.x3-tone-danger){color:var(--x3-danger-text);--x3-icon-color:var(--x3-danger-text);}
::slotted(hr){margin:var(--x3-space-1) var(--x3-space-3);border:0;border-top:1px solid var(--x3-line);}
::slotted([role=presentation]){padding:var(--x3-space-2) var(--x3-space-3) var(--x3-space-1);font-size:var(--x3-text-xs);
  color:var(--x3-fg-muted);font-weight:var(--x3-weight-strong);letter-spacing:var(--x3-tracking-caps);text-transform:uppercase;}
:host(:state(sheet)) ::slotted(:is(button,[role^=menuitem])){min-block-size:3rem;font-size:var(--x3-text-md);}
@media (forced-colors:active){
  ::slotted(:is(button,[role^=menuitem]):focus-visible),::slotted([aria-expanded=true]){outline:2px solid Highlight;outline-offset:-2px;}
  ::slotted(:is(button,[role^=menuitem]):disabled),::slotted([aria-disabled=true]){color:GrayText;}
}
`;

const ITEM = ':scope > :is(button,[role=menuitem],[role=menuitemcheckbox],[role=menuitemradio]):not(:disabled,[aria-disabled=true],[hidden])';
const isMenu = n => n.localName === 'x3ui-menu';

/**
 * Build menu children from items: `'-'` (separator), `{group}`, or
 * `{label, value?, icon?, keys?, checked?, disabled?, danger?, run?, items?}`.
 * `label` is a string or `tr => message` (translated for the menu's locale). `items` is a submenu.
 */
export function fillMenu(menu, items) {
  const doc = menu.ownerDocument, ui = uiOf(menu);
  const text = l => i18n.text(menu, l, 'x3ui');
  const out = [];
  for (const it of items) {
    if (it === '-' || it?.separator) { out.push(doc.createElement('hr')); continue; }
    if (it.group != null) {
      const g = doc.createElement('div');
      g.setAttribute('role', 'presentation');
      g.textContent = text(it.group);
      out.push(g);
      continue;
    }
    const b = doc.createElement('button');
    b.type = 'button';
    b.value = it.value ?? '';
    if (it.icon) { const i = doc.createElement('x3ui-icon'); i.setAttribute('key', it.icon); b.append(i); }
    const label = doc.createElement('span');
    label.textContent = text(it.label);
    b.append(label);
    if (it.keys) {
      const k = doc.createElement('kbd');
      k.textContent = showKeys(it.keys, menu);
      b.append(k);
      b.setAttribute('aria-keyshortcuts', it.keys);
    }
    if (it.checked != null) { b.setAttribute('role', 'menuitemcheckbox'); b.setAttribute('aria-checked', String(!!it.checked)); }
    if (it.disabled) b.disabled = true;
    if (it.danger) b.classList.add('x3-tone-danger');
    if (it.run) b.addEventListener('click', e => it.run(e, it));
    out.push(b);
    if (it.items) {
      b.setAttribute('aria-haspopup', 'menu');
      b.setAttribute('aria-expanded', 'false');
      const sub = doc.createElement('x3ui-menu');
      sub.setAttribute('placement', 'end-start');
      sub.setAttribute('aria-label', label.textContent);
      fillMenu(sub, it.items);
      out.push(sub);
    }
  }
  menu.replaceChildren(...out);
  return ui;
}

export function makeMenu(win, Popover) {
  return class X3Menu extends Popover {
    #typed = ''; #typedAt = 0; #hover = 0; #autoLabel = false;
    noFocus = false;

    constructor() {
      super();
      this.addEventListener('keydown', e => this.#key(e));
      this.addEventListener('click', e => this.#click(e));
      this.addEventListener('pointerover', e => this.#over(e));
    }
    get sheetNames() { return ['popover', 'menu']; }
    get placement() { return this.getAttribute('placement') || (this.parentElement?.closest('x3ui-menu') ? 'end-start' : 'bottom-start'); }
    refreshText() {
      super.refreshText();
      if (!this.hasAttribute('aria-label') || this.#autoLabel) {
        this.#autoLabel = true;
        this.setAttribute('aria-label', i18n.text(this, tr => tr('Menu'), 'x3ui'));
      }
    }
    connectedCallback() { super.connectedCallback(); this.setAttribute('role', 'menu'); }
    /** Enabled, visible items of this menu (not those of a submenu). */
    get items() { return [...this.querySelectorAll(ITEM)]; }

    opened() {
      const quiet = this.noFocus;
      this.noFocus = false;
      for (const b of this.querySelectorAll(':scope > button')) {
        if (!b.hasAttribute('role')) b.setAttribute('role', 'menuitem');
        b.tabIndex = -1;
      }
      for (const b of this.querySelectorAll(':scope > [role^=menuitem]')) b.tabIndex = -1;
      if (quiet) return;
      if (this.presentation === 'sheet') { this.tabIndex = -1; this.focus({preventScroll: true}); }
      else this.items[0]?.focus({preventScroll: true});
    }

    #owns = e => e.composedPath().find(isMenu) === this;
    #sub = item => (item?.getAttribute('aria-haspopup') === 'menu' && isMenu(item.nextElementSibling ?? {}) ? item.nextElementSibling : null);
    #openSub(item, focusFirst) {
      const sub = this.#sub(item);
      if (!sub) return false;
      item.setAttribute('aria-expanded', 'true');
      sub.addEventListener('toggle', e => { if (e.newState === 'closed') item.setAttribute('aria-expanded', 'false'); }, {once: true});
      sub.noFocus = !focusFirst; // hover opens without taking focus
      sub.show(item);
      return true;
    }
    #root() { let m = this; for (let p; (p = m.parentElement?.closest('x3ui-menu')); ) m = p; return m; }

    #click(e) {
      if (!this.#owns(e)) return;
      const item = e.composedPath().find(n => n.parentNode === this && n.matches?.(ITEM.replace(':scope > ', '')));
      if (!item) return;
      if (this.#openSub(item, true)) return;
      const checked = item.getAttribute('role') === 'menuitemcheckbox';
      if (checked) item.setAttribute('aria-checked', String(item.getAttribute('aria-checked') !== 'true'));
      this.dispatchEvent(new win.CustomEvent('x3ui-select', {bubbles: true, composed: true,
        detail: {value: item.value || item.textContent.trim(), item}}));
      this.#root().hide();
    }

    // Hover opens a submenu after a short delay and closes a sibling's; mouse and pen only.
    #over(e) {
      if (e.pointerType === 'touch' || !this.#owns(e)) return;
      const item = e.composedPath().find(n => n.parentNode === this && n.matches?.('button,[role^=menuitem]'));
      clearTimeout(this.#hover);
      if (!item) return;
      this.#hover = setTimeout(() => {
        for (const s of this.querySelectorAll(':scope > x3ui-menu')) if (s !== this.#sub(item)) s.hide();
        if (this.#sub(item)?.open === false) this.#openSub(item, false);
      }, 200);
    }

    #key(e) {
      if (!this.#owns(e)) return;
      const items = this.items;
      const at = this.getRootNode().activeElement; // tree-scoped: correct inside shadow roots
      const i = items.indexOf(at);
      const go = n => { e.preventDefault(); items[(n + items.length) % items.length]?.focus(); };
      const rtl = win.getComputedStyle(this).direction === 'rtl';
      const forward = rtl ? 'ArrowLeft' : 'ArrowRight', back = rtl ? 'ArrowRight' : 'ArrowLeft';
      if (e.key === 'ArrowDown') go(i + 1);
      else if (e.key === 'ArrowUp') go(i < 0 ? -1 : i - 1);
      else if (e.key === 'Home') go(0);
      else if (e.key === 'End') go(-1);
      else if (e.key === forward && this.#sub(at)) { e.preventDefault(); this.#openSub(at, true); }
      else if (e.key === back && this.parentElement?.closest('x3ui-menu')) { e.preventDefault(); this.hide(); }
      else if ((e.key === 'Enter' || e.key === ' ') && at && this.#sub(at)) { e.preventDefault(); this.#openSub(at, true); }
      else if (e.key === 'Tab') this.#root().hide();
      else if (e.key.length === 1 && /\S/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const now = performance.now();
        this.#typed = (now - this.#typedAt < 600 ? this.#typed : '') + e.key.toLowerCase();
        this.#typedAt = now;
        const hit = items.find(b => b.textContent.trim().toLowerCase().startsWith(this.#typed));
        if (hit) { e.preventDefault(); hit.focus(); }
      }
    }
  };
}

export const LONG_PRESS = 480;

/**
 * Right-click, long-press (touch and pen, 480 ms) and Shift+F10 / the context-menu key.
 * `menu` is an `<x3ui-menu>`, an item list, or `(ctx) => items | element | null` evaluated at
 * open time (`ctx = {item, x, y, source}`). `{for: selector}` delegates to matching descendants,
 * so a list of rows needs one set of listeners. Returns a disposer.
 */
export function contextMenu(ui, target, menu, {onOpen, for: selector, placement = 'bottom-start'} = {}) {
  const win = ui.win, doc = ui.doc;
  const ac = new win.AbortController(), o = {signal: ac.signal};
  const added = !target.classList.contains('x3-context');
  if (added) target.classList.add('x3-context'); // -webkit-touch-callout:none (inherited), so iOS's callout does not race ours
  let timer = 0, sx = 0, sy = 0;
  const pick = e => (selector ? e.composedPath().find(n => n.matches?.(selector) && target.contains(n)) : target);

  const open = (pt, item, source) => {
    const made = typeof menu === 'function' ? menu({item, x: pt.x, y: pt.y, source}) : menu;
    if (!made || (Array.isArray(made) && !made.length)) return null;
    let el = made;
    if (Array.isArray(made)) {
      el = doc.createElement('x3ui-menu');
      (ui.layers.topModal?.container ?? doc.body).append(el); // inside an open modal, or it would be inert
      fillMenu(el, made);
      el.addEventListener('toggle', e => { if (e.newState === 'closed') el.remove(); });
    }
    if (el.open) return null;
    onOpen?.(source, item);
    el.setAttribute('placement', el.getAttribute('placement') || placement);
    el.show(pt);
    return el;
  };

  target.addEventListener('contextmenu', e => {
    const item = pick(e);
    if (!item) return;
    e.preventDefault();
    open({x: e.clientX, y: e.clientY}, item, 'pointer');
  }, o);

  target.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' || !e.isPrimary) return;
    const item = pick(e);
    if (!item) return;
    sx = e.clientX; sy = e.clientY;
    clearTimeout(timer);
    timer = setTimeout(() => {
      win.navigator.vibrate?.(8);
      const el = open({x: sx, y: sy}, item, 'long-press');
      // The menu claims the pointer: the lift then lands inside the popover, so it is not light
      // dismissed, and gesture swallows the click that follows it.
      if (el) claim(e, {owner: el, suppressClick: true});
    }, LONG_PRESS);
  }, o);
  const cancel = e => { if (!e || Math.hypot(e.clientX - sx, e.clientY - sy) > 8) clearTimeout(timer); };
  target.addEventListener('pointermove', cancel, o);
  target.addEventListener('pointerup', () => clearTimeout(timer), o);
  target.addEventListener('pointercancel', () => clearTimeout(timer), o);

  target.addEventListener('keydown', e => {
    if (e.key !== 'ContextMenu' && !(e.shiftKey && e.key === 'F10')) return;
    const item = pick(e);
    if (!item) return;
    e.preventDefault();
    const r = (e.composedPath()[0] ?? item).getBoundingClientRect();
    open({x: r.left + 16, y: r.bottom}, item, 'keyboard');
  }, o);

  return () => {
    clearTimeout(timer);
    ac.abort();
    if (added) target.classList.remove('x3-context');
  };
}
