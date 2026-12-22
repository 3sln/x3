// <x3-menu> and ui.contextMenu().
//
// A menu is a popover whose children are buttons (role=menuitem), `hr` separators, group
// labels (`role=presentation`) and, for a submenu, a nested <x3-menu> placed right after
// its trigger button (`aria-haspopup="menu"`). Roving focus uses the menu's own root's
// `activeElement`, so it works inside shadow roots. `fillMenu` builds the children from a
// plain item list; contextMenu() wires right-click, long-press and the context-menu key.
// Item styles live in the base sheet (sheets.js), which styles light-DOM children directly.
import {i18n} from './i18n.js';
import {ariaKeys, showKeys} from './keys-display.js';
import {claim} from './gesture.js';
import {uiOf} from './popover.js';
import {focusTo} from './focus.js';


const ENABLED = ':is(button,[role=menuitem],[role=menuitemcheckbox],[role=menuitemradio]):not(:disabled,[aria-disabled=true],[hidden])';
const ITEM = ':scope > ' + ENABLED;
const isMenu = n => n.localName === 'x3-menu';

let ids = 0;
/**
 * Build menu children from items: `'-'` (separator), `{group}`, or
 * `{label, description?, value?, icon?, keys?, checked?, disabled?, danger?, run?, items?}`.
 * `label` and `description` (a second, quieter line) are strings or `tr => message` (translated for the menu's locale).
 * `danger` marks a destructive item. `items` is a submenu.
 */
export function fillMenu(menu, items) {
  const doc = menu.ownerDocument, ui = uiOf(menu);
  const text = l => i18n.text(menu, l, 'x3');
  const out = [];
  for (const it of items) {
    if (it === '-') { out.push(doc.createElement('hr')); continue; }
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
    if (it.icon) { const i = doc.createElement('x3-icon'); i.setAttribute('key', it.icon); b.append(i); }
    const label = doc.createElement('span');
    label.textContent = text(it.label);
    b.append(label);
    if (it.description != null) { // a second line: the name stays the label, the line describes it
      const n = doc.createElement('span'), d = doc.createElement('small'), id = `x3-mi-${++ids}`;
      n.id = `${id}-l`; d.id = `${id}-d`;
      n.textContent = label.textContent; d.textContent = text(it.description);
      label.replaceChildren(n, d);
      b.setAttribute('aria-labelledby', n.id);
      b.setAttribute('aria-describedby', d.id);
    }
    if (it.danger) b.classList.add('x3-tone-danger');
    if (it.keys) {
      const k = doc.createElement('kbd');
      k.textContent = showKeys(it.keys, menu);
      k.ariaHidden = 'true'; // the name is the label; the shortcut is aria-keyshortcuts
      b.append(k);
      b.setAttribute('aria-keyshortcuts', ariaKeys(it.keys));
    }
    b.setAttribute('role', it.checked == null ? 'menuitem' : 'menuitemcheckbox'); // rows rebuilt while the menu is open never pass through opened()
    if (it.checked != null) b.setAttribute('aria-checked', String(!!it.checked));
    if (it.disabled) b.disabled = true;
    if (it.run) b.addEventListener('click', e => it.run(e, it));
    out.push(b);
    if (it.items) {
      b.setAttribute('aria-haspopup', 'menu');
      b.setAttribute('aria-expanded', 'false');
      const sub = doc.createElement('x3-menu');
      sub.setAttribute('label', text(it.label)); // its name, and its sheet's title
      fillMenu(sub, it.items);
      out.push(sub);
    }
  }
  menu.replaceChildren(...out);
  return ui;
}

export function makeMenu(win, Popover) {
  return class X3Menu extends Popover {
    #typed = ''; #typedAt = 0; #hover = 0; #autoLabel = false; #pt = null; #aim = 0; #back = false; #hit = null; #live = false;
    noFocus = false;
    get dragArea() { return this; } // a sheet drags from its head, grip or any item (a tap still selects)
    dragSlop = 10;

    constructor() {
      super();
      this.addEventListener('keydown', e => this.#key(e));
      this.addEventListener('click', e => this.#click(e));
      this.addEventListener('pointerover', e => this.#over(e));
      this.addEventListener('pointermove', e => this.#move(e));
      // a press on this sheet while its submenu sheet is open only goes back (the press closes the submenu)
      this.addEventListener('pointerdown', e => { this.#back = this.#owns(e) && this.presentation === 'sheet' && !!this.querySelector(':scope > x3-menu:popover-open'); });
      this.addEventListener('click', e => { // the item is found before any handler of its own runs (one that disables itself still closes the menu)
        this.#hit = this.#owns(e) ? e.composedPath().find(n => n.parentNode === this && n.matches?.(ENABLED)) : null;
        if (this.#back) { this.#back = false; e.stopPropagation(); }
      }, true);
    }
    get placement() { return this.getAttribute('placement') || (this.parentElement?.closest('x3-menu') ? 'end-start' : 'bottom-start'); }
    refreshText() {
      super.refreshText();
      if (!this.hasAttribute('label') && (!this.hasAttribute('aria-label') || this.#autoLabel)) {
        this.#autoLabel = true;
        this.setAttribute('aria-label', i18n.text(this, tr => tr('Menu'), 'x3'));
      }
    }
    connectedCallback() { super.connectedCallback(); this.setAttribute('role', 'menu'); this.shadowRoot.querySelector('.grip').setAttribute('role', 'menuitem'); } // a menu owns items: its sheet's Close is one
    /** Enabled, visible items of this menu (not those of a submenu). */
    get items() { return [...this.querySelectorAll(ITEM)]; }

    opened() {
      this.#live = false; // hover counts after the pointer moves: a menu opened under a resting pointer is not hovered
      const quiet = this.noFocus;
      this.noFocus = false;
      for (const b of this.querySelectorAll(':scope > button')) {
        if (!b.hasAttribute('role')) b.setAttribute('role', 'menuitem');
        b.tabIndex = -1;
      }
      for (const b of this.querySelectorAll(':scope > [role^=menuitem]')) b.tabIndex = -1;
      if (this.presentation === 'sheet') { // items hand a vertical drag to the sheet unless they have to scroll
        const s = this.shadowRoot.querySelector('.surface'), fit = s.scrollHeight <= s.clientHeight;
        for (const b of this.querySelectorAll(':scope > button')) b.style.touchAction = fit ? 'none' : '';
      }
      if (quiet) return;
      if (this.presentation === 'sheet') super.opened();
      else this.focusInside || focusTo(this.items[0], {preventScroll: true});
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
    #root() { let m = this; for (let p; (p = m.parentElement?.closest('x3-menu')); ) m = p; return m; }

    #click(e) {
      const item = this.#hit;
      if (!item) return;
      if (this.#openSub(item, true)) return;
      const checked = item.getAttribute('role') === 'menuitemcheckbox';
      if (checked) item.setAttribute('aria-checked', String(item.getAttribute('aria-checked') !== 'true'));
      this.dispatchEvent(new win.CustomEvent('x3-select', {bubbles: true, composed: true,
        detail: {value: item.value || item.textContent.trim(), item}}));
      this.#root().hide();
    }

    // Hover makes an item the active (focused) one and, after a short delay, opens its submenu and
    // closes a sibling's; mouse and pen only. While the pointer heads for an open submenu, the switch waits.
    #over(e) {
      clearTimeout(this.#hover); // entering a submenu cancels a pending switch too
      if (e.pointerType === 'touch' || !this.#owns(e)) return;
      const item = e.composedPath().find(n => n.parentNode === this && n.matches?.('button,[role^=menuitem]'));
      if (!item || !this.#live) return;
      if (item.matches(ENABLED)) focusTo(item, {preventScroll: true, quiet: true}); // hover: never a ring
      const run = () => {
        if (performance.now() - this.#aim < 250) return void (this.#hover = setTimeout(run, 100));
        for (const s of this.querySelectorAll(':scope > x3-menu')) if (s !== this.#sub(item)) s.hide();
        if (this.#sub(item)?.open === false) this.#openSub(item, false);
      };
      this.#hover = setTimeout(run, 200);
    }
    // Is the pointer moving towards this menu's open submenu (a ray through the last two points hits its near edge)?
    #move(e) {
      const p = this.#pt, s = this.querySelector(':scope > x3-menu:popover-open');
      this.#pt = e;
      if (!this.#live && (this.#live = e.movementX !== 0 || e.movementY !== 0)) this.#over(e); // the first real move: a fake one after layout has none
      if (!s || !p || e.pointerType === 'touch') return;
      const r = s.getBoundingClientRect(), dx = e.clientX - p.clientX;
      const t = ((e.clientX < r.left ? r.left : r.right) - e.clientX) / dx, y = e.clientY + t * (e.clientY - p.clientY);
      if (dx && t > 0 && y > r.top && y < r.bottom) this.#aim = performance.now();
    }

    #key(e) {
      if (!this.#owns(e)) return;
      const items = this.items;
      const at = this.getRootNode().activeElement; // tree-scoped: correct inside shadow roots
      const i = items.indexOf(at);
      const go = n => { e.preventDefault(); items[(n + items.length) % items.length]?.focus(); };
      const rtl = win.getComputedStyle(this).direction === 'rtl';
      const forward = rtl ? 'ArrowLeft' : 'ArrowRight', back = rtl ? 'ArrowRight' : 'ArrowLeft';
      // a grid: the side arrows step along the cells, up and down by a row
      const grid = this.hasAttribute('grid'), row = grid ? items.filter(b => b.offsetTop === items[0]?.offsetTop).length : 1;
      if (e.key === 'ArrowDown') go(i + row);
      else if (e.key === 'ArrowUp') go(i < 0 ? -1 : i - row);
      else if (grid && (e.key === forward || e.key === back)) go(i + (e.key === forward ? 1 : -1));
      else if (e.key === 'Home') go(0);
      else if (e.key === 'End') go(-1);
      else if (e.key === forward && this.#sub(at)) { e.preventDefault(); this.#openSub(at, true); }
      else if (e.key === back && this.parentElement?.closest('x3-menu')) { e.preventDefault(); this.hide(); }
      else if ((e.key === 'Enter' || e.key === ' ') && at && this.#sub(at)) { e.preventDefault(); this.#openSub(at, true); }
      else if (e.key === 'Tab') { // leave the whole stack and carry on from the invoker (no preventDefault: the browser tabs from it)
        const root = this.#root(), from = root.invoker;
        root.hide();
        from?.focus();
      }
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

/**
 * Open a menu from code (a row's menu from a keyboard shortcut): `menu` is an `<x3-menu>` or an item list (built, then
 * removed once it closes, inside an open modal when there is one). `anchor` is an element or a point `{x, y}`; `label`
 * names it and titles its sheet. Returns the menu, or null when there is nothing to show or it is already open.
 */
export function openMenu(ui, menu, {anchor, label, placement = 'bottom-start'} = {}) {
  if (!menu || (Array.isArray(menu) && !menu.length)) return null;
  let el = menu;
  if (Array.isArray(menu)) {
    el = ui.doc.createElement('x3-menu');
    (ui.layers.topModal?.container ?? ui.doc.body).append(el); // inside an open modal, or it would be inert
    fillMenu(el, menu);
    el.addEventListener('toggle', e => { if (e.newState === 'closed') el.remove(); });
  }
  if (el.open) return null;
  el.setAttribute('placement', el.getAttribute('placement') || placement);
  if (label) el.setAttribute('label', label);
  el.show(anchor);
  return el;
}

export const LONG_PRESS = 480;

/**
 * Right-click, long-press (touch and pen, 480 ms) and Shift+F10 / the context-menu key.
 * `menu` is an `<x3-menu>`, an item list, or `(ctx) => items | element | null` evaluated at
 * open time (`ctx = {item, x, y, source}`). `{for: selector}` delegates to matching descendants,
 * so a list of rows needs one set of listeners. `label` (string or `(ctx) => string`) names the
 * menu and titles its sheet; it defaults to the item's aria-label or first line of text. The item
 * carries `x3-pressing` while held and while its menu is open. Returns a disposer.
 */
export function contextMenu(ui, target, menu, {onOpen, for: selector, placement = 'bottom-start', label} = {}) {
  const win = ui.win;
  const ac = new win.AbortController(), o = {signal: ac.signal};
  const added = !target.classList.contains('x3-context');
  if (added) target.classList.add('x3-context'); // -webkit-touch-callout:none (inherited), so iOS's callout does not race ours
  let timer = 0, sx = 0, sy = 0, held = null;
  const press = item => { held?.classList.remove('x3-pressing'); (held = item)?.classList.add('x3-pressing'); };
  const pick = e => (selector ? e.composedPath().find(n => n.matches?.(selector) && target.contains(n)) : target);

  const open = (pt, item, source) => {
    const ctx = {item, x: pt.x, y: pt.y, source};
    const made = typeof menu === 'function' ? menu(ctx) : menu;
    if (!made || made.open || (Array.isArray(made) && !made.length)) return press(null);
    onOpen?.(source, item);
    press(item);
    const el = openMenu(ui, made, {anchor: pt, placement, label: typeof label === 'function' ? label(ctx) : label ?? (item.getAttribute('aria-label') || item.innerText?.trim().split('\n')[0])});
    el.addEventListener('x3-close', () => held === item && press(null), {once: true});
    return el;
  };

  target.addEventListener('contextmenu', e => {
    const item = pick(e);
    if (!item) return;
    e.preventDefault();
    open({x: e.clientX, y: e.clientY}, item, e.isTrusted ? 'pointer' : 'keyboard'); // Shift+F10 and the menu key come as an untrusted one (light.js)
  }, o);

  target.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' || !e.isPrimary) return;
    const item = pick(e);
    if (!item) return;
    sx = e.clientX; sy = e.clientY;
    clearTimeout(timer);
    press(item);
    timer = setTimeout(() => {
      timer = 0;
      win.navigator.vibrate?.(8);
      const el = open({x: sx, y: sy}, item, 'long-press');
      // The menu claims the pointer: the lift then lands inside the popover, so it is not light
      // dismissed, and gesture swallows the click that follows it.
      if (el) claim(e, {owner: el, suppressClick: true});
    }, LONG_PRESS);
  }, o);
  // a hold that ends before the menu opens drops the pressed look
  const stop = () => { if (timer) { clearTimeout(timer); timer = 0; press(null); } };
  target.addEventListener('pointermove', e => { if (Math.hypot(e.clientX - sx, e.clientY - sy) > 8) stop(); }, o);
  target.addEventListener('pointerup', stop, o);
  target.addEventListener('pointercancel', stop, o);

  return () => {
    clearTimeout(timer);
    press(null);
    ac.abort();
    if (added) target.classList.remove('x3-context');
  };
}
