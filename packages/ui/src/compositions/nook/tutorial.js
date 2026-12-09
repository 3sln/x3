// @3sln/ui/nook/tutorial: the nook's guided tour, built on @3sln/ui/tour. Optional: the nook never imports this file. An app that
// wants the tour imports it and hands it to the nook (`install(ui, {tutorial: tutorial(options)})`), so an app that does not
// carries none of it. The `tutorial` attribute on <x3ui-nook-frame> says how it starts: `auto`, `offer` or (absent) never by itself.
// See deck/nook.md.
import {tour} from '../tour/index.js';
import {sheet} from '../../internal/driver.js';
import {matches} from '../../core/keys-identity.js';
import {showKeys} from '../../core/keys-display.js';
import {inwardOf} from './position.js';
import {uiOf} from '../../internal/driver.js';

export const TUTORIAL_CSS = `
.tut{inset:auto;margin:0;max-inline-size:min(19rem,calc(100vw - 32px));padding:var(--x3-space-3);border:0;border-radius:var(--x3-radius-float);
  background:var(--x3-surface-inverse);color:var(--x3-fg-inverse);box-shadow:var(--x3-elevation-float);font:var(--x3-text-sm)/1.4 var(--x3-font-ui)}
.tut p{margin:0 0 var(--x3-space-2)}
.tut div{display:flex;flex-wrap:wrap;gap:var(--x3-space-1)}
.tut button{min-block-size:2.75rem;padding:0 var(--x3-space-3);border:1px solid currentColor;border-radius:var(--x3-radius-2);background:none;color:inherit;font:inherit;font-weight:600;cursor:pointer}
.tut button:last-child{margin-inline-start:auto;border-color:transparent;background:var(--x3-accent);color:var(--x3-accent-ink)}
@media (forced-colors:active){.tut{border:1px solid CanvasText}.tut button,.tut button:last-child{border-color:ButtonText}}
`;

/**
 * Which tour a person gets: `'touch'` or `'desktop'`. It follows the input the device has (the primary pointer is coarse), never the
 * device's name. Apps and demos that force a medium pass their own `medium(ui)` to `tutorial()`.
 */
export const medium = ui => (ui.env().touch ? 'touch' : 'desktop');

const MODIFIER = /^(Alt|Control|Meta|Shift|AltGraph)$/;
const KEYS = {'nook.menu': ['Alt+M'], 'nook.across': ['Alt+ArrowLeft', 'Alt+ArrowRight'], 'nook.down': ['Alt+ArrowUp', 'Alt+ArrowDown'], 'nook.find': ['Mod+K'], 'nook.options': ['Alt+,'],
  'quick.1': ['Alt+1'], 'quick.9': ['Alt+9']};
const SETTLE = 800; // ms the app must stay ready (nook on screen, nothing open, no press) before a tour starts or is offered

/**
 * The nook tour as a driver for `install(ui, {tutorial})`. Options: `steps` (the app's own steps, shown after the built-in ones, or a
 * function `(defaults, {frame, medium}) => steps` that returns the whole list), `medium(ui)` (see `medium`), and `wait` (ms a step
 * waits for its target; the tour module's default). Returns `{start(frame, at), attach(frame, ui), add(step, {after, before}), steps(frame)}`.
 */
export function tutorial(options = {}) {
  const extra = [], tours = new WeakMap();
  const pick = options.medium ?? medium;

  /** A step's targets, in the nook's terms: a command's tile, a group, a quick slot, the menu, its search, its options, the handle. */
  const NOOK = ['command', 'group', 'quick', 'menu', 'search', 'options', 'handle'];
  const nookTarget = t => t && typeof t === 'object' && !t.nodeType && !('rect' in t) && NOOK.some(k => k in t);

  function api(frame, ui) {
    const {doc, win} = ui;
    const T = (s, p) => String(ui.i18n.for(frame, 'x3ui.tutorial')(s, p));
    const cmds = frame.commands, bindings = cmds?.bindings, env = {mac: !!bindings?.isMac};
    const combos = name => { const k = bindings?.keysOf(name) ?? []; return (k.length ? k : KEYS[name] ?? []).filter(c => !/\s/.test(String(c).trim())); };
    const show = (...names) => names.flatMap(combos).map(c => showKeys(c, frame)).join(' / ');
    const allow = (...names) => { const list = names.flatMap(combos); return e => MODIFIER.test(e.key) || list.some(c => { try { return matches(c, e, env); } catch { return false; } }); };
    const menu = () => frame.root.querySelector('x3ui-popover.menu');
    const menuOpen = () => !!menu()?.open;
    const mark = () => { const h = frame.handle, r = (h?.firstElementChild ?? h)?.getBoundingClientRect(); return r && {x: r.left + r.width / 2, y: r.top + r.height / 2}; };
    const part = el => el?.shadowRoot?.querySelector('[part=surface]') ?? el;
    const tile = name => { const m = menu(); return m && [...m.querySelectorAll('.groups .tile, .qr .tile')].find(t => t.dataset.name === name); };

    /** The element or point a nook step names, for the tour module. */
    const aim = t => {
      if (!nookTarget(t)) return t;
      if (t.command) return () => tile(t.command);
      if (t.quick) return () => menu()?.querySelectorAll('.qr .tile')[t.quick - 1];
      if (t.group) return () => [...(menu()?.querySelectorAll('.groups .gs') ?? [])].find(s => s.firstChild.textContent === t.group);
      if (t.menu) return () => part(menu());
      if (t.search) return () => menu()?.querySelector('.find');
      if (t.options) return () => menu()?.querySelector('.opt');
      return () => frame.handle;
    };
    /** A rectangle around the handle's mark as far as a swipe may start from it (the swipe zone, when the frame has one). */
    const reach = () => {
      const c = mark(), h = frame.handle?.getBoundingClientRect();
      if (!c || !h) return null;
      const z = frame.hasAttribute('swipe-zone') ? parseFloat(frame.getAttribute('swipe-zone')) || 72 : 0;
      return {rect: z ? {left: c.x - z, top: c.y - z, right: c.x + z, bottom: c.y + z} : h};
    };
    /** Where a finger travels from the mark for a swipe `across`, `down` (up or down: toward the middle) or `diagonal`. */
    const along = kind => () => {
      const c = mark();
      if (!c) return null;
      const i = inwardOf(frame.position), sx = i.x || (c.x < win.innerWidth / 2 ? 1 : -1), sy = i.y || (c.y < win.innerHeight / 2 ? 1 : -1);
      const d = kind === 'across' ? [150, 0] : kind === 'down' ? [0, 150] : [110, 110];
      return {x: Math.max(8, Math.min(win.innerWidth - 8, c.x + sx * d[0])), y: Math.max(8, Math.min(win.innerHeight - 8, c.y + sy * d[1]))};
    };

    /** The room a swipe of this kind uses (its path and the strip or pill drawn beside it): the callout stays out of it. */
    const swipeBox = kind => () => {
      const c = mark(), e = along(kind)();
      return c && e && {rect: {left: Math.min(c.x, e.x) - 120, top: Math.min(c.y, e.y) - 120, right: Math.max(c.x, e.x) + 120, bottom: Math.max(c.y, e.y) + 120}};
    };
    const listOpen = () => !!frame.root.querySelector('.kn:popover-open');
    const optionsMenu = () => { const m = [...frame.root.querySelectorAll('x3ui-menu')].find(x => x.open); return m && (m.shadowRoot?.querySelector('[part=surface], .surface') ?? m); };
    /** The arrow toward the app along the edge, as the lists read it (so the tour names the key that works at this spot). */
    const inwardKey = () => { const x = inwardOf(frame.position).x; return showKeys((x ? x > 0 : !frame.matches(':dir(rtl)')) ? 'ArrowRight' : 'ArrowLeft', frame); };
    // a list the step is about stays usable: its own keys (arrows, typing, Enter, Backspace) pass while it is open
    const allowList = (...names) => { const a = allow(...names); return e => a(e) || (listOpen() && (/^Arrow|^(Enter|Backspace|Home|End| )$/.test(e.key) || (e.key.length === 1 && !e.altKey && !e.ctrlKey && !e.metaKey) || /^Digit[1-9]$/.test(e.code))); };

    /** Advance the step when `test` passes on an event the frame fires (after the app's own handlers: the tour runs next later). */
    const when = (type, test) => ctx => {
      const id = ctx.tour.step, go = () => win.setTimeout(() => { if (ctx.tour.step === id) ctx.tour.next(); }, 0);
      frame.addEventListener(type, e => test(e) && go(), {signal: ctx.signal});
    };
    const opened = (...views) => Object.assign(when('x3ui-nook-open', e => views.includes(e.detail?.view)), {menu: views.includes('menu')});
    /**
     * A swipe of this kind (`'quick'`, `'groups'` or `'menu'`: the diagonal), finished: the touch layer's own trace says what the recogniser
     * decided. A swipe that lets go on an item or group runs it or opens the menu after the step has moved on, which is why the menu
     * is not what the groups and diagonal steps wait for.
     */
    const swiped = kind => ctx => {
      const was = frame.trace;
      frame.trace = true;
      ctx.signal.addEventListener('abort', () => { frame.trace = was; });
      let seen = false;
      when('x3ui-nook-trace', e => { if (kind === 'menu' ? e.detail.phase === 'menu' : e.detail.strip === kind) seen = true; return seen && e.detail.end !== undefined; })(ctx);
    };
    const moved = ctx => { const at = frame.position; when('x3ui-nook-change', () => frame.position !== at)(ctx); };

    /**
     * What the nook has up that the callout must stay clear of (it is drawn above the tour, so the card moves instead): a strip and its
     * caption, the hold panel, a list, the move outlines and their caption, an options panel, the menu's grip, a toast.
     */
    const surfaces = () => {
      const out = [], top = doc.querySelector('x3ui-toasts:popover-open');
      for (const p of frame.root.querySelectorAll(':popover-open')) {
        if (p.matches('.tut,.hint')) continue;
        if (p.matches('.ml')) out.push(...p.children);
        else if (p.matches('.mv')) out.push(...p.querySelectorAll('.cp,.sp'));
        else if (p.matches('x3ui-popover.menu')) out.push(p.shadowRoot?.querySelector('[part=grip]')); // the menu itself is the step's target, or not on screen
        else if (p.matches('x3ui-popover,x3ui-menu')) out.push(part(p));
        else out.push(p);
      }
      return [...out, top].filter(Boolean);
    };

    /** The built-in steps for a medium, as nook steps (see `steps`). */
    const defaults = m => (m === 'touch' ? [
      {id: 'tap', target: {handle: true}, far: {handle: true}, title: () => T('Tap the nook'), body: () => T('This is the nook. Tap it to open the menu: everything this app can do.'), listen: opened('menu')},
      {id: 'menu', target: {menu: true}, far: {handle: true}, placement: 'top', title: () => T('The menu'), body: () => T('Your quick items are on top, then everything else in groups. Press and hold an item to pin it as a quick item.')},
      {id: 'across', target: reach, gesture: along('across'), far: {handle: true}, avoid: [swipeBox('across')], title: () => T('Swipe across'), body: () => T('Swipe from the nook toward the middle of the screen, along the edge, for your quick items. Slide to one and let go to run it.'), listen: swiped('quick')},
      {id: 'down', target: reach, gesture: along('down'), far: {handle: true}, avoid: [swipeBox('down')], title: () => T('Swipe up or down'), body: () => T('Swipe straight toward the middle of the screen, up or down, for the groups. Slide inward to open one.'), listen: swiped('groups')},
      {id: 'diagonal', target: reach, gesture: along('diagonal'), far: {handle: true}, avoid: [swipeBox('diagonal')], title: () => T('Swipe diagonally'), body: () => T('Swipe toward the middle at an angle to open the menu.'), listen: swiped('menu')},
      {id: 'move', target: reach, gesture: true, far: {handle: true}, title: () => T('Move the nook'), body: () => T('Hold the nook until the ring fills, then drag it to another spot and let go.'), listen: moved},
    ] : [
      {id: 'tap', target: {handle: true}, keys: allow('nook.menu'), title: () => T('Open the menu'), body: () => T('Click the nook, or press {keys}, to open the menu.', {keys: show('nook.menu')}), listen: opened('menu')},
      {id: 'menu', target: {menu: true}, placement: 'left', title: () => T('Around the menu'), body: () => T('The arrow keys move between items. Start typing to search, press Backspace to go back and Escape to close.')},
      {id: 'across', target: {handle: true}, keys: allowList('nook.across'), passEscape: listOpen, avoid: [() => frame.root.querySelector('.kn:popover-open .card')], title: () => T('Quick items'), body: () => T('Press {keys} to step through your quick items. Type to narrow them down, Enter runs one. The list stays open: try it, then choose Next.', {keys: show('nook.across')})},
      {id: 'down', target: {handle: true}, keys: allowList('nook.down'), passEscape: listOpen, avoid: [() => frame.root.querySelector('.kn:popover-open .card')], title: () => T('Groups'), body: () => T('Press {keys} to step through the groups. {open} opens one, Backspace goes back. The list stays open: try it, then choose Next.', {keys: show('nook.down'), open: inwardKey()})},
      {id: 'digits', target: {handle: true}, keys: e => e.key === 'Alt', title: () => T('Numbered quick items'), body: () => T('Hold {alt} to see your quick items numbered. {keys} runs one without opening anything.', {alt: showKeys('Alt', frame), keys: `${show('quick.1')} … ${show('quick.9')}`}), listen: opened('quick')},
      {id: 'find', target: {handle: true}, title: () => T('Find anything'), body: () => T('Press {keys} to search every action in the app.', {keys: show('nook.find')})},
      {id: 'move', target: () => optionsMenu() ?? frame.handle, keys: allow('nook.options'), title: () => T('Move the nook'), body: () => T('Drag the nook to another spot, or choose Move nook in the nook options ({keys}).', {keys: show('nook.options')}), listen: moved},
    ]);
    /** The nook steps now: the built-in ones for the medium, then the app's (or what the app's `steps(defaults)` returns). */
    function list() {
      const m = pick(ui), base = defaults(m).map(s => ({...s, medium: m}));
      const mine = typeof options.steps === 'function' ? options.steps(base, {frame, medium: m}) : [...base, ...(options.steps ?? [])];
      const all = mine.flatMap(s => s);
      for (const {step, after, before} of extra) {
        const at = all.findIndex(s => s.id === (after ?? before));
        all.splice(at < 0 ? all.length : at + (after ? 1 : 0), 0, step);
      }
      return all.filter(s => !s.medium || s.medium === m);
    }
    /** A nook step as a tour step: nook targets resolved, the menu opened where a step points into it, the nook's own surfaces closed elsewhere. */
    function convert(s) {
      const {listen, gesture, target, far, medium: _m, ...rest} = s, t = aim(target);
      const inMenu = nookTarget(target) && NOOK.some(k => k !== 'handle' && target[k]); // in the menu: a spotlight to look at, not to press
      const ann = [...(rest.annotations ?? []), ...(gesture ? [{type: 'gesture', gesture: {from: mark, to: gesture === true ? undefined : gesture}}] : [])];
      return {...(inMenu ? {inert: true} : {}), ...(nookTarget(target) && target.menu ? {reserve: () => { const m = menu(); return [m?.shadowRoot?.querySelector('[part=grip]'), m?.querySelector('.mhd'), m?.querySelector('.qs:not([hidden])')]; },
        cap: px => menu()?.style.setProperty('--x3nk-cap', `${Math.round(px)}px`)} : {}), ...rest, avoid: [...(rest.avoid ?? []), surfaces], target: t, ...(far ? {far: aim(far)} : {}), annotations: ann.length ? ann : undefined,
        async before(ctx) {
          if (inMenu) { if (!menuOpen()) await frame.open('menu'); } else {
            // a step that is not about the menu keeps it shut: a swipe that let go on a group opens it a moment after the step began
            frame.close();
            if (!listen?.menu) frame.addEventListener('x3ui-nook-open', e => e.detail?.view === 'menu' && win.setTimeout(() => frame.close()), {signal: ctx.signal});
          }
          ctx.signal.addEventListener('abort', () => menu()?.style.removeProperty('--x3nk-cap')); // the sheet was capped to leave the card's bar a strip
          listen?.(ctx);
          return rest.before?.(ctx);
        }};
    }
    return {list, convert, T, doc, win};
  }

  const driver = {
    /** The nook steps for `frame` now (built-in, then the app's), as plain step objects: reorder or drop them from `options.steps(defaults)`. */
    steps: frame => api(frame, uiOf(frame)).list(),
    /** Add a step for every tour: `add(step, {after: 'id'})` or `{before: 'id'}`; by default at the end. Returns a function that takes it out. */
    add(step, where = {}) {
      const rec = {step, ...where};
      extra.push(rec);
      return () => { const i = extra.indexOf(rec); if (i >= 0) extra.splice(i, 1); };
    },
    /** Run the tour on `frame` from step `at` (an index or an id); resolves with how it ended (`'done'`, `'skipped'`, `'stopped'`, `'missing'`). */
    start(frame, at = 0) {
      const ui = uiOf(frame), a = api(frame, ui);
      let t = tours.get(frame);
      if (t?.active) return t.run;
      const steps = a.list().map(a.convert);
      const id = typeof at === 'string' ? Math.max(0, a.list().findIndex(s => s.id === at)) : at;
      const instance = tour(ui, {id: 'nook', steps, persist: {read: () => !!frame.prefs.toured, write: v => frame.setPref({toured: v})}, wait: options.wait,
        onEnd: () => { frame.close(); frame.setPref({hinted: true}); }});
      frame.dispatchEvent(new ui.win.CustomEvent('x3ui-nook-open', {bubbles: true, composed: true, detail: {view: 'tour'}})); // the first-run hint and the offer step aside
      const run = instance.start(id);
      tours.set(frame, t = {get active() { return instance.active; }, run});
      return run;
    },
    /** Called by the frame when it connects: starts or offers the tour by itself when the app asked (`tutorial="auto"` or `"offer"`). Returns the cleanup. */
    attach(frame, ui) {
      const a = api(frame, ui), {doc, win} = a;
      let timer = 0, banner = null, pressed = false, off = false, tried = false, was = false;
      const press = e => { pressed = e.type === 'pointerdown'; };
      for (const t of ['pointerdown', 'pointerup', 'pointercancel']) win.addEventListener(t, press, {capture: true, passive: true});
      const busy = () => !!frame.root.querySelector(':popover-open:not(.tut)') || tours.get(frame)?.active;
      const ready = () => !off && frame.isConnected && frame.tutorial !== 'off' && frame.prefs && !frame.prefs.toured && !!frame.handle && !frame.suspended
        && !doc.hidden && doc.readyState === 'complete' && !pressed && !busy() && !banner;
      const wants = () => !off && !tried && frame.isConnected && frame.tutorial !== 'off' && !frame.prefs.toured;
      const check = () => {
        win.clearTimeout(timer);
        const now = !!frame.prefs.toured;
        if (was && !now) tried = false; // "Reset nook for this app": the tour may start again
        was = now;
        if (!wants()) return;
        // ready now: settle, then go if still ready; not ready: look again in a moment (a menu closes, a press ends, the tab returns)
        timer = win.setTimeout(() => { if (!ready()) return check(); tried = true; frame.tutorial === 'auto' ? driver.start(frame) : offer(); }, ready() ? SETTLE : 2000);
      };
      const offer = () => {
        const h = frame.handle, T = a.T, pop = doc.createElement('div'), row = doc.createElement('div'), offs = [];
        const root = frame.root, s = sheet(ui, TUTORIAL_CSS);
        if (!root.adoptedStyleSheets.includes(s)) root.adoptedStyleSheets = [...root.adoptedStyleSheets, s];
        pop.className = 'tut';
        pop.setAttribute('popover', 'manual');
        pop.setAttribute('role', 'note');
        pop.dataset.x3Layer = 'none';
        const p = doc.createElement('p');
        p.textContent = T('Want a quick tour of the nook?');
        const btn = (text, run) => { const b = doc.createElement('button'); b.type = 'button'; b.textContent = text; b.addEventListener('click', run); row.append(b); };
        const close = (seen = true) => {
          offs.splice(0).forEach(f => f());
          if (pop.matches(':popover-open')) pop.hidePopover();
          pop.remove();
          banner = null;
          if (seen) frame.setPref({toured: true, hinted: true});
        };
        btn(T('Not now'), () => close());
        btn(T('Show me'), () => { close(); driver.start(frame); });
        pop.append(p, row);
        const on = (t, type, fn) => { t.addEventListener(type, fn); offs.push(() => t.removeEventListener(type, fn)); };
        on(frame, 'x3ui-nook-open', () => close()); // the person found the nook on their own
        on(h, 'pointerdown', () => close());
        const vis = v => () => { pop.style.visibility = v; };
        let stop = null;
        const follow = () => { stop?.(); stop = frame.handle ? ui.place.track(pop, frame.handle, {placement: frame.placement, offset: 12, onClose: vis('hidden'), onPlace: vis('')}) : (close(false), null); };
        offs.push(() => stop?.());
        on(frame, 'x3ui-nook-change', follow);
        root.append(pop);
        banner = pop;
        pop.showPopover();
        follow();
      };
      frame.addEventListener('x3ui-nook-change', check);
      doc.addEventListener('visibilitychange', check);
      win.addEventListener('load', check);
      check();
      return () => {
        off = true;
        win.clearTimeout(timer);
        for (const t of ['pointerdown', 'pointerup', 'pointercancel']) win.removeEventListener(t, press, {capture: true});
        frame.removeEventListener('x3ui-nook-change', check);
        doc.removeEventListener('visibilitychange', check);
        win.removeEventListener('load', check);
        banner?.remove();
        tours.get(frame)?.active && frame.close();
      };
    },
  };
  return driver;
}
