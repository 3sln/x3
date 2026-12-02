/*
 * x3ui-components.proto.js — CONCEPT PROTOTYPE of the @3sln/ui composite components.
 *
 * Classic script, no build, opens from file://. Load AFTER ../design-system/x3ui.proto.js.
 * It extends the per-document package returned by X3UI.install(document):
 *
 *   ui.commands   registry + <x3ui-command> + native invoker bridge     (proposed: core)
 *   ui.anchors    purpose-named anchor regions ('status', 'hints')      (proposed: core)
 *   ui.pick       the quick-pick shell (field + grouped listbox)        (@3sln/ui/pick)
 *   ui.search     source registry + engine contract + lexical engine    (@3sln/ui/search)
 *   ui.keymap     persistence, modifier-hold + sequence hints, editor   (@3sln/ui/keymap)
 *   ui.nook       <x3ui-nook-frame>, <x3ui-nook-dock>                   (@3sln/ui/nook)
 *   X3C.media     transport contract, fake transport, mediaCommands()   (@3sln/ui/media)
 *
 * In the real package each line above is a module; here everything is one file so a
 * reviewer can read it top to bottom. See CONCEPT.md next to this file.
 */
(() => {
  'use strict';
  const X3 = window.X3UI;
  if (!X3) throw new Error('load ../design-system/x3ui.proto.js first');
  if (window.X3C) return;

  // Same platform rule as DS ui.keys (one source of truth; tests spoof navigator.platform for both layers).
  const IS_MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  const IS_LINUX = !IS_MAC && /Linux/.test(navigator.platform || '');

  /* ------------------------------------------------------------------ *
   * tiny helpers
   * ------------------------------------------------------------------ */
  const h = (tag, props = {}, ...kids) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style') el.style.cssText = v;
      else if (k === 'text') el.textContent = v;
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid);
    return el;
  };
  const icon = (key) => h('x3ui-icon', {key: key || 'command', 'aria-hidden': 'true'});
  const val = (v, ...a) => (typeof v === 'function' ? v(...a) : v);
  const fold = (s) => String(s ?? '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
  const editable = (el) => !!el && (el.isContentEditable || /^(TEXTAREA|SELECT)$/.test(el.tagName)
    || (el.tagName === 'INPUT' && !/^(button|submit|reset|checkbox|radio|range|color|file|image)$/i.test(el.type)));
  const origin = (e) => e.composedPath?.()[0] ?? e.target;
  const store = {
    get(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* blocked: memory only */ } },
  };
  const CJK = /[぀-ヿ㐀-鿿가-힯]/;

  X3.defineIcon('nook', 'M5 19V11a6 6 0 0 1 6-6h8M9 19v-6a2 2 0 0 1 2-2h8');

  /* Shared component sheet: reads --x3-* tokens only (DS rule: nook/composites never theme). */
  const C_CSS = `
  :host{font:var(--x3-text-md)/1.4 var(--x3-font-ui, var(--x3-font-sans));color:var(--x3-fg)}
  .card{background:var(--x3-surface-float);color:var(--x3-fg);border-radius:var(--x3-radius-float);box-shadow:var(--x3-elevation-float),0 0 0 1px var(--x3-line);overflow:hidden}
  kbd,.kbd{display:inline-flex;align-items:center;justify-content:center;min-inline-size:1.5em;block-size:1.5em;padding:0 .35em;border-radius:var(--x3-radius-2);
    font:600 var(--x3-text-xs)/1 var(--x3-font-mono);color:var(--x3-fg-muted);background:var(--x3-surface-2);box-shadow:inset 0 -1px 0 var(--x3-line-strong)}
  .muted{color:var(--x3-fg-muted)} .subtle{color:var(--x3-fg-subtle)}
  .caps{font-size:var(--x3-text-xs);letter-spacing:var(--x3-tracking-caps);text-transform:uppercase;font-weight:var(--x3-weight-strong);color:var(--x3-fg-muted)}
  mark{background:none;color:inherit;font-weight:var(--x3-weight-strong);text-decoration:underline;text-decoration-color:var(--x3-accent-graphic);text-underline-offset:2px}
  .switch{inline-size:2rem;block-size:1.15rem;border-radius:999px;background:var(--x3-line-strong);position:relative;flex:none;transition:background var(--x3-duration-2)}
  .switch::after{content:'';position:absolute;inset-block:2px;inset-inline-start:2px;inline-size:calc(1.15rem - 4px);border-radius:50%;background:var(--x3-bg);transition:translate var(--x3-duration-2) var(--x3-ease-standard)}
  .switch.on{background:var(--x3-accent)} .switch.on::after{translate:.85rem}
  @media (forced-colors: active){.card{border:1px solid CanvasText}.switch.on{background:Highlight}}
  `;
  let cSheet = null;
  const sheets = (ui) => { if (!cSheet) { cSheet = new CSSStyleSheet(); cSheet.replaceSync(C_CSS); } return [ui.css.norm, ui.css.base, cSheet]; };

  /* ================================================================== *
   * 0. ui.i18n — one per-window lookup chain on the @3sln/bab contract (CONCEPT §11b)
   * ================================================================== *
   * A catalogue is anything with lookup(scope, id, category) (bab): undefined falls through.
   * Chain per call:  app/override catalogues (newest first)  →  the shipped @3sln/ui catalogue
   * for the locale (lazy, like icon shards; English = source text, zero cost)  →  source text.
   * Scopes are hierarchical (x3ui.nook → x3ui → ''), so a shared string is translated once.
   * Locale = nearest [lang] (through shadow hosts), else <html lang>. No observers: a locale
   * switch is ui.i18n.refresh(root?) (like ui.icons.refresh). When a SHIPPED catalogue finishes
   * loading, ui refreshes by itself (the library knows that moment; the app doesn't).
   * The library translates only its own chrome. Callers translate their own labels (functions
   * re-evaluate on refresh). Real package: `import {createTranslator, ChainCatalogue} from '@3sln/bab'`;
   * this proto inlines a ~60-line stand-in because ESM can't load from file://.
   */
  class ObjectCatalogue {
    constructor(messages) { this.m = messages; }
    lookup(scope, id, category) {
      const e = this.m[scope]?.[id];
      if (e == null) return undefined;
      return typeof e === 'string' ? e : (e[category] ?? e.other);
    }
  }
  function createI18n(ui) {
    const t = new EventTarget();
    const entries = []; // {cat, locale, scope}
    const shipped = new Map(), loaded = new Map(), missing = new Set();
    let onMissing = null;
    const norm = (l) => String(l || 'en').toLowerCase();
    const fits = (want, have) => have === '*' || want === have || want.split('-')[0] === have;
    function localeOf(el) {
      for (let n = el; n; n = n.parentNode || n.host) if (n.nodeType === 1 && n.hasAttribute('lang')) return norm(n.getAttribute('lang'));
      return norm(document.documentElement.lang);
    }
    function dirOf(el) {
      for (let n = el; n; n = n.parentNode || n.host) if (n.nodeType === 1 && n.hasAttribute('dir')) return n.getAttribute('dir');
      try { return new Intl.Locale(localeOf(el)).textInfo?.direction ?? 'ltr'; } catch { return 'ltr'; }
    }
    function ensure(locale) {
      const base = locale.split('-')[0];
      if (base === 'en' || !shipped.has(base) || loaded.has(base)) return;
      loaded.set(base, null); // in flight
      Promise.resolve(shipped.get(base)()).then((cat) => { loaded.set(base, cat.lookup ? cat : new ObjectCatalogue(cat)); t.dispatchEvent(new CustomEvent('change', {detail: {locale: base, shipped: true}})); });
    }
    const scopes = (s) => { const out = []; for (let x = s; x; x = x.includes('.') ? x.slice(0, x.lastIndexOf('.')) : '') { out.push(x); if (!x.includes('.')) break; } out.push(''); return out; };
    function lookup(locale, scope, id, category) {
      for (const sc of scopes(scope)) {
        for (let i = entries.length - 1; i >= 0; i--) {
          const e = entries[i];
          if (!fits(locale, e.locale) || (e.scope && !(sc === e.scope || sc.startsWith(e.scope + '.')))) continue;
          const v = e.cat.lookup(sc, id, category); if (v != null) return v;
        }
        const sh = loaded.get(locale.split('-')[0]); const v = sh?.lookup(sc, id, category); if (v != null) return v;
      }
      return undefined;
    }
    /** t(source, scope, el?, {count, ...params}) → String (bab: String objects, {#} = count, {name} = params.name). */
    function tr(source, scope = 'x3ui', el = null, params = {}) {
      const locale = localeOf(el);
      ensure(locale);
      const cat = params.count != null ? new Intl.PluralRules(locale).select(params.count) : undefined;
      let s = lookup(locale, scope, source, cat);
      if (s == null) {
        s = params.count != null && params.count === 1 && params.singular ? params.singular : source;
        const k = `${locale}|${scope}|${source}`;
        if (!locale.startsWith('en') && !missing.has(k)) { missing.add(k); onMissing?.(scope, source, locale); }
      }
      s = String(s).replace(/\{#\}/g, params.count != null ? new Intl.NumberFormat(locale).format(params.count) : '{#}')
        .replace(/\{(\w+)\}/g, (m, n) => (n in params ? params[n] : m));
      return new String(s);
    }
    return Object.assign(t, {
      t: tr,
      /** translator(scope, el?) — a bab-style tr bound to a scope, for apps and third-party components. */
      translator: (scope, el) => Object.assign((s, p) => tr(s, scope, el, p), {scope: (sub) => t.translator(`${scope}.${sub}`, el)}),
      /** add(catalogue, {locale, scope}) → off. Overriding shipped strings and filling missing ones are the same op. */
      add(catalogue, {locale = '*', scope = null} = {}) {
        const e = {cat: catalogue.lookup ? catalogue : typeof catalogue === 'function' ? {lookup: catalogue} : new ObjectCatalogue(catalogue), locale: norm(locale), scope};
        entries.push(e); t.dispatchEvent(new Event('change'));
        return () => { const i = entries.indexOf(e); if (i >= 0) entries.splice(i, 1); t.dispatchEvent(new Event('change')); };
      },
      /** ship(locale, loader) — the package registers its own lazy catalogues (real: () => import('./i18n/es.js')). */
      ship(locale, loader) { shipped.set(norm(locale), loader); },
      refresh(root = document) { t.dispatchEvent(new CustomEvent('change', {detail: {root}})); ui.commands?.changed?.(); },
      localeOf, dirOf,
      number: (v, el, o) => new Intl.NumberFormat(localeOf(el), o).format(v),
      duration(sec, el) {
        const loc = localeOf(el);
        if (Intl.DurationFormat) { const m = Math.floor(sec / 60), h2 = Math.floor(m / 60); return new Intl.DurationFormat(loc, {style: 'short'}).format(h2 ? {hours: h2, minutes: m % 60} : {minutes: m}); }
        return new Intl.NumberFormat(loc, {style: 'unit', unit: 'minute', unitDisplay: 'short'}).format(Math.round(sec / 60));
      },
    }) && Object.defineProperties(t, { // accessors must not go through Object.assign (it copies values)
      onMissing: {set(f) { onMissing = f; }, get() { return onMissing; }},
      missing: {get() { return [...missing]; }},
    });
  }
  /* The shipped Spanish catalogue for @3sln/ui (proto stand-in for packages/ui/src/i18n/es.js, lazily imported).
   * Deliberately incomplete, so the demo can show an app filling a gap and onMissing reporting it. */
  const SHIPPED_ES = {
    x3ui: {Search: 'Buscar', Results: 'Resultados', move: 'mover', run: 'ejecutar', close: 'cerrar', 'Command palette': 'Paleta de comandos', 'Run a command…': 'Ejecuta un comando…',
      'Recently used': 'Usados recientemente', Commands: 'Comandos', 'No commands': 'Sin comandos', 'No results for “{q}”': 'Sin resultados para «{q}»', 'Type to search': 'Escribe para buscar',
      'No results': 'Sin resultados', 'Searching…': 'Buscando…', '{n} results': '{n} resultados', unavailable: 'no disponible', 'still searching…': 'sigue buscando…',
      'Set to {v}': 'Fijar en {v}', here: 'aquí', Undo: 'Deshacer'},
    'x3ui.search': {'Top hit': 'Mejor resultado', Recent: 'Recientes'},
    'x3ui.keymap': {Ctrl: 'Ctrl', Shift: 'Mayús', Space: 'Espacio', Esc: 'Esc', then: 'y luego', 'then…': 'y luego…', 'Esc cancels': 'Esc cancela', 'held: shortcuts here': 'pulsada: atajos aquí',
      'held: quick items and shortcuts': 'pulsada: accesos rápidos y atajos', 'Filter shortcuts': 'Filtrar atajos', Record: 'Grabar', Reset: 'Restablecer', 'Press keys…': 'Pulsa teclas…', 'Only when': 'Solo cuando',
      'then that key isn’t a shortcut': 'y luego esa tecla no es un atajo', none: 'ninguno', Swap: 'Intercambiar', Cancel: 'Cancelar', 'is used by': 'lo usa'},
    'x3ui.nook': {Nook: 'Nook', 'Nook menu': 'Menú del nook', 'Nook options': 'Opciones del nook', 'Keyboard shortcuts': 'Atajos de teclado', 'Everything here': 'Todo aquí', 'Quick items': 'Accesos rápidos', More: 'Más',
      'Find an action or anything': 'Busca una acción o lo que sea', Actions: 'Acciones', On: 'Sí', Off: 'No', Side: 'Lado', Left: 'Izquierda', Right: 'Derecha', Button: 'Botón', Auto: 'Auto', Floating: 'Flotante'},
    'x3ui.media': {Play: 'Reproducir', Pause: 'Pausa', 'Back {n} seconds': 'Atrás {n} segundos', 'Forward {n} seconds': 'Adelante {n} segundos', Seek: 'Posición', Speed: 'Velocidad', 'Sleep timer': 'Temporizador',
      'Now playing': 'Reproduciendo', 'End of chapter': 'Fin del capítulo', 'Next chapter': 'Capítulo siguiente', 'Previous chapter': 'Capítulo anterior', 'when something is playing': 'cuando algo se reproduce'},
  };

  /* ================================================================== *
   * 1. ui.anchors — purpose-named anchor regions (CONCEPT §E). INTERNAL seam (toast, hints, nook);
   *    not public API until a second provider exists (review C11).
   * ================================================================== *
   * Consumers ask by PURPOSE ('status', 'hints'); providers answer with GEOMETRY.
   * A provider is skipped if its element is disconnected, has no box, or is inert
   * under the current top modal (so a nook that suspends never captures toasts).
   */
  function createAnchors(ui) {
    const t = new EventTarget();
    const providers = new Map(); // purpose -> [{id, element?, rect?, placement, priority, when}]
    const vv = () => window.visualViewport || {width: innerWidth, height: innerHeight, offsetLeft: 0, offsetTop: 0};
    const reserve = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--x3-reserve-bottom')) || 0;
    const DEFAULTS = {
      status: () => ({id: 'viewport', rect: {x: vv().offsetLeft + vv().width / 2, y: vv().offsetTop + vv().height - 12 - reserve(), width: 0, height: 0}, placement: 'top-center'}),
      hints: () => ({id: 'viewport', rect: {x: vv().offsetLeft + vv().width - 16, y: vv().offsetTop + vv().height - 16 - reserve(), width: 0, height: 0}, placement: 'top-end'}),
    };
    const inertNow = (el) => {
      const top = ui.layers.topModal;
      if (!top) return false;
      const box = top.container || top.el;
      for (let n = el; n; n = n.parentNode || n.host) if (n === box) return false;
      return true;
    };
    let pending = false;
    const changed = () => { if (pending) return; pending = true; queueMicrotask(() => { pending = false; t.dispatchEvent(new Event('change')); }); };
    addEventListener('resize', changed);
    ui.layers.addEventListener?.('change', changed);
    return Object.assign(t, {
      provide(purpose, p) {
        const rec = {priority: 0, ...p};
        const list = providers.get(purpose) ?? [];
        list.push(rec); list.sort((a, b) => b.priority - a.priority);
        providers.set(purpose, list); changed();
        return () => { const l = providers.get(purpose) || []; const i = l.indexOf(rec); if (i >= 0) l.splice(i, 1); changed(); };
      },
      changed,
      resolve(purpose, {shape = 'column'} = {}) {
        for (const p of providers.get(purpose) || []) {
          if (p.when && !p.when()) continue;
          const el = val(p.element);
          if (el && (!el.isConnected || inertNow(el))) continue; // inert under the top modal ⇒ skipped, rect() or not
          let rect = p.rect?.();
          if (!rect && el) {
            const r = el.getBoundingClientRect();
            if (!r.width && !r.height) continue;
            rect = {x: r.left, y: r.top, width: r.width, height: r.height};
          }
          if (!rect) continue;
          return {id: p.id, rect, placement: typeof p.placement === 'string' ? p.placement : p.placement[shape] ?? p.placement.column, offset: p.offset ?? 8};
        }
        const d = (DEFAULTS[purpose] || DEFAULTS.status)();
        return {...d, offset: 4};
      },
      /** Position a fixed/top-layer element for a purpose. Returns the resolution (for tests). */
      place(el, purpose, opts = {}) {
        const r = this.resolve(purpose, opts);
        el.style.position = 'fixed'; el.style.inset = 'auto'; el.style.margin = '0';
        ui.place(el, r.rect, {placement: r.placement, offset: r.offset});
        el.dataset.anchoredBy = r.id;
        return r;
      },
      list: (purpose) => (providers.get(purpose) || []).map((p) => p.id),
    });
  }

  /* Anchored toasts: the DS toast region (x3ui-toasts) is re-placed through anchors('status').
   * `undo` is sugar for the convention every composite uses after a reversible act. */
  function anchoredToast(ui) {
    const place = () => {
      const region = document.querySelector('x3ui-toasts') || ui.layers.topModal?.container?.querySelector?.('x3ui-toasts');
      if (!region || !region.matches(':popover-open')) return;
      region.style.inlineSize = 'max-content';
      region.style.maxInlineSize = 'min(32rem, calc(100vw - 16px))';
      const list = region.shadowRoot.querySelector('.list');
      if (list) list.style.padding = '0';
      ui.anchors.place(region, 'status', {shape: 'column'});
    };
    ui.anchors.addEventListener('change', () => requestAnimationFrame(place));
    return (message, opts = {}) => {
      const action = opts.undo ? {label: String(ui.i18n.t('Undo', 'x3ui')), run: opts.undo} : opts.action;
      const dismiss = ui.toast(message, {...opts, action});
      requestAnimationFrame(() => requestAnimationFrame(place));
      return dismiss;
    };
  }

  /* ================================================================== *
   * 1b. ui.gesture — gesture ownership (CONCEPT §I; maintainer rule)
   * ================================================================== *
   * Rule A (origin): a control reacts only to gestures that BEGIN in its own hit area
   *   (pointerdown on it + setPointerCapture), never to hover or to drags that started
   *   elsewhere. `ui.gesture.drag(el, …)` is the only drag helper composites use.
   * Rule B (exclusive claim): before the claim threshold the page may still scroll; once a
   *   component claims (`ui.gesture.claim(e)`), it owns the pointer exclusively until up:
   *   pointer capture, a transparent top-layer underlay that swallows other pointers,
   *   wheel and hover, suppression of the trailing click, and no scroll (touch-action on
   *   the owner, pan blocked on the underlay). One claim per pointer; the first wins.
   */
  function createGesture(ui) {
    const t = new EventTarget();
    const claims = new Map(); // pointerId -> claim
    let underlay = null;
    const ensureUnderlay = () => {
      if (underlay) return underlay;
      underlay = h('div', {popover: 'manual', 'data-x3-layer': 'none', 'aria-hidden': 'true', 'data-x3-underlay': '',
        style: 'position:fixed;inset:0;inline-size:100vw;block-size:100dvh;max-inline-size:none;max-block-size:none;margin:0;padding:0;border:0;background:transparent;touch-action:none;cursor:inherit'});
      const swallow = (e) => { e.preventDefault(); e.stopPropagation(); };
      for (const ty of ['pointerdown', 'pointermove', 'pointerup', 'click', 'contextmenu', 'wheel', 'touchstart', 'touchmove']) underlay.addEventListener(ty, swallow, {passive: false});
      document.body.append(underlay);
      return underlay;
    };
    function claim(e, {owner = e.currentTarget || e.target, underlay: useUnderlay = false, suppressClick = true, below = []} = {}) {
      if (claims.has(e.pointerId)) return claims.get(e.pointerId).owner === owner ? claims.get(e.pointerId) : null; // first claim wins
      try { owner.setPointerCapture?.(e.pointerId); } catch { /* pointer already gone: the browser took it (scroll) */ return null; }
      const c = {pointerId: e.pointerId, owner, at: performance.now()};
      if (useUnderlay) {
        const u = ensureUnderlay();
        if (!u.matches(':popover-open')) u.showPopover();
        // Surfaces the owner shows during the gesture must stay above the underlay.
        for (const el of below) if (el.matches?.(':popover-open')) { el.hidePopover(); el.showPopover(); }
      }
      claims.set(e.pointerId, c);
      t.dispatchEvent(new CustomEvent('claim', {detail: c}));
      // Capture can be LOST mid-gesture (owner hidden, detached, re-parented). The claim then
      // survives on the underlay until that pointer goes up, so the tail never leaks.
      const lost = () => {
        if (!useUnderlay) return release();
        const done = (ev) => { if (ev.pointerId !== c.pointerId) return; removeEventListener('pointerup', done, true); removeEventListener('pointercancel', done, true); release(); };
        addEventListener('pointerup', done, true); addEventListener('pointercancel', done, true);
      };
      owner.addEventListener('lostpointercapture', lost, {once: true});
      // documented behaviour: a claim always ends when its pointer goes up or is cancelled
      const up = (ev) => { if (ev.pointerId !== c.pointerId) return; removeEventListener('pointerup', up, true); removeEventListener('pointercancel', up, true); queueMicrotask(release); };
      addEventListener('pointerup', up, true); addEventListener('pointercancel', up, true);
      function release() {
        if (claims.get(c.pointerId) !== c) return;
        claims.delete(c.pointerId);
        if (!claims.size && underlay?.matches(':popover-open')) underlay.hidePopover();
        if (suppressClick) {
          const kill = (ev) => { ev.preventDefault(); ev.stopImmediatePropagation(); };
          addEventListener('click', kill, {capture: true, once: true});
          setTimeout(() => removeEventListener('click', kill, {capture: true}), 350);
        }
        t.dispatchEvent(new CustomEvent('release', {detail: c}));
      }
      c.release = release;
      return c;
    }
    /** drag(el, {threshold, axis, onStart, onMove, onEnd, onTap}) — Rule A + Rule B in one helper.
     *  axis 'x' keeps vertical page scroll possible until the claim (touch-action: pan-y). */
    function drag(el, {threshold = 8, axis = 'both', onDown, onStart, onMove, onEnd, onTap, onCancel, underlay: ul = false, below} = {}) {
      el.style.touchAction = axis === 'x' ? 'pan-y' : axis === 'y' ? 'pan-x' : 'none';
      let g = null;
      const down = (e) => {
        if (e.button !== 0 || claims.has(e.pointerId)) return;
        try { el.setPointerCapture(e.pointerId); } catch {}
        g = {id: e.pointerId, x: e.clientX, y: e.clientY, claim: null, e};
        onDown?.(e, g);
      };
      const move = (e) => {
        if (!g || e.pointerId !== g.id) return;
        const dx = e.clientX - g.x, dy = e.clientY - g.y;
        if (!g.claim) {
          const d = axis === 'x' ? Math.abs(dx) : axis === 'y' ? Math.abs(dy) : Math.hypot(dx, dy);
          if (d < threshold) return;
          if (onStart && onStart(e, g) === false) { g = null; return; } // component declined: not its gesture
          g.claim = claim(e, {owner: el, underlay: ul, below: val(below) || []});
          if (!g.claim) { g = null; return; }
        }
        onMove?.(e, g);
      };
      const up = (e) => {
        if (!g || e.pointerId !== g.id) return;
        const was = g; g = null;
        if (was.claim) { onEnd?.(e, was); was.claim.release(); } else onTap?.(e, was);
      };
      const cancel = (e) => { if (!g || e.pointerId !== g.id) return; const was = g; g = null; was.claim?.release(); onCancel?.(e, was); };
      el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move);
      el.addEventListener('pointerup', up); el.addEventListener('pointercancel', cancel);
      const off = () => { el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', cancel); };
      /** abort() ends an in-flight gesture from outside (e.g. nook turned off mid-swipe): no onEnd. */
      off.abort = () => { if (!g) return; const was = g; g = null; was.claim?.release(); onCancel?.(null, was); };
      return off;
    }
    // Public: drag() only. claim() stays internal (review C13); exposed as _claim for tests.
    Object.defineProperty(t, 'active', {get: () => [...claims.values()]});
    return Object.assign(t, {drag, _claim: claim});
  }

  /* ================================================================== *
   * 2. ui.commands — the one registry (CONCEPT §3.1)
   * ================================================================== *
   * A command is WHAT (name, label, kind, state, run). Keys are HOW (ui.keys bindings,
   * remappable). Context is WHEN (ui.context tags: 'table.focused !table.editing').
   * Surfaces are WHERE (palette, nook, buttons, search, lock screen). One record each.
   *
   * Registration STACKS per name: the newest registration is live; disposing it pops back
   * to the previous one (route mounts, lazy panels, HMR, two palettes). Events:
   *   'change'   any state may have changed (repaint in place)
   *   'registry' a name was added/removed/replaced (lists may need re-querying)
   */
  const KINDS = new Set(['do', 'toggle', 'choice', 'range']);
  function createCommands(ui) {
    const t = new EventTarget();
    const stacks = new Map(); // name -> [rec, …] (last = live)
    const scopes = new Map([['global', {layer: null, takeover: false}]]);
    let order = 0, pendState = false, pendReg = false;
    const changed = () => { if (pendState) return; pendState = true; queueMicrotask(() => { pendState = false; t.dispatchEvent(new Event('change')); }); };
    const regChanged = () => { if (!pendReg) { pendReg = true; queueMicrotask(() => { pendReg = false; t.dispatchEvent(new Event('registry')); }); } changed(); };
    ui.layers.addEventListener?.('change', changed);
    ui.context.addEventListener('change', changed);
    const live = (name) => stacks.get(name)?.at(-1);
    const scopeOf = (rec) => scopes.get(rec.scope) ?? {layer: null, takeover: false};
    /** Availability = layer rule + context `when` + disabled. Reasons come from context labels. */
    function availability(rec, {forKeys = false, skipWhen = false} = {}) {
      const d = rec.def, sc = scopeOf(rec);
      let top = ui.layers.topModal;
      // Command SURFACES (palette, search, nook menu) exist to run commands: under them commands stay
      // available to pick; only their keys pause (except allowInEditable ones, e.g. palette.open).
      if (top && ui.layers.isSurface(top.el)) {
        if (forKeys && !d.allowInEditable) return {ok: false, why: 'a command surface is open'};
        top = [...ui.layers.all].reverse().find((l) => l.modal && !ui.layers.isSurface(l.el)) ?? null;
      }
      if (top) {
        const L = top.el, mine = sc.layer && (sc.layer === L || sc.layer === top.container || L.contains?.(sc.layer) || sc.layer.contains?.(L));
        if (!mine && !d.inLayer) return {ok: false, why: 'not while a dialog is open', suspended: true};
      }
      if (d.disabled) return {ok: false, why: val(d.unavailable) || 'unavailable'};
      if (!skipWhen && d.when && !ui.context.matches(d.when, ui.context)) {
        const missing = typeof d.when === 'function' ? [] : ui.context.terms(d.when).filter((x) => !ui.context.matches([x]));
        return {ok: false, why: val(d.unavailable) || (missing.length ? `needs: ${missing.map(ui.context.label).join(', ')}` : 'not available here'), context: true};
      }
      return {ok: true};
    }
    function stateOf(name) {
      const rec = live(name); if (!rec) return null;
      const d = rec.def, a = availability(rec);
      const value = d.value !== undefined ? val(d.value, ui.context) : undefined;
      const kbKeys = ui.keys.keysOf(name);
      const sc = scopeOf(rec);
      return {
        name, kind: d.kind, group: val(d.group) ?? 'General', scope: rec.scope, priority: d.priority ?? 0, order: rec.order,
        label: val(d.label, ui.context), description: val(d.description, ui.context), icon: val(d.icon, ui.context),
        enabled: a.ok, unavailable: a.ok ? null : a.why, suspended: !!a.suspended, contextual: !!a.context,
        value, checked: d.kind === 'toggle' ? !!value : undefined,
        options: d.kind === 'choice' ? val(d.options) ?? [] : undefined,
        min: val(d.min), max: val(d.max), step: d.step, bigStep: d.bigStep, format: d.format,
        href: val(d.href), current: d.current ? !!d.current(ui.context) : false,
        quick: d.quick ?? false, takeover: !!sc.takeover, listed: d.listed !== false,
        keys: kbKeys, display: kbKeys.map((k) => ui.keys.format(k, {t: (w) => String(ui.i18n.t(w, 'x3ui.keymap'))})),
        when: d.when, whenLabels: typeof d.when === 'function' ? ['(custom condition)'] : ui.context.terms(d.when).map(ui.context.label),
        aliases: d.aliases ?? [], element: rec.element ?? null,
      };
    }
    function bindKeys(rec) {
      const d = rec.def;
      if (!d.keys || ![].concat(d.keys).length) return null;
      return ui.keys.bind({
        id: d.name, label: String(val(d.label, ui.context) ?? d.name), group: String(val(d.group) ?? 'General'), keys: [].concat(d.keys),
        when: d.when, priority: d.priority ?? 0, repeat: !!d.repeat, allowInEditable: !!d.allowInEditable,
        inLayer: true, overrideControls: !!d.overrideControls,
        enabled: () => availability(rec, {forKeys: true, skipWhen: true}).ok, // context `when` is ranked by ui.keys (most specific wins)
        run: (e) => invoke(d.name, undefined, {source: 'key', event: e}),
      });
    }
    function activate(name) { // (re)bind keys for whichever registration is live
      for (const r of stacks.get(name) ?? []) { r.keyOff?.(); r.keyOff = null; }
      const top = live(name); if (top) top.keyOff = bindKeys(top);
    }
    function register(def, opts = {}) {
      if (Array.isArray(def)) { const offs = def.map((d) => register(d, opts)); return () => offs.forEach((f) => f()); }
      if (!def?.name) throw new Error('commands.register: name required');
      const d = {kind: 'do', ...def};
      if (d.kind === 'go') d.kind = 'do'; // folded (review D): `do` + href/current
      if (!KINDS.has(d.kind)) throw new Error(`commands.register(${d.name}): kind must be one of ${[...KINDS]}`);
      const rec = {def: d, scope: opts.scope ?? 'global', element: opts.element ?? null, order: ++order};
      const st = stacks.get(d.name) ?? stacks.set(d.name, []).get(d.name);
      st.push(rec); activate(d.name); regChanged();
      return () => {
        const s = stacks.get(d.name); if (!s) return;
        const i = s.indexOf(rec); if (i < 0) return;
        rec.keyOff?.(); rec.keyOff = null; s.splice(i, 1);
        if (!s.length) stacks.delete(d.name); else if (i === s.length) activate(d.name);
        regChanged();
      };
    }
    /** update(name, partialDef) — patch the live registration (the element uses it on attribute change). */
    function update(rec, patch) { Object.assign(rec.def, patch); if (live(rec.def.name) === rec) activate(rec.def.name); regChanged(); }
    /** scope(name, defs, {layer, takeover}) — a view/mode's lifetime. takeover: its quick items replace the strip. */
    function scope(name, defs, {layer = null, takeover = false} = {}) {
      scopes.set(name, {layer, takeover});
      const off = register(val(defs), {scope: name});
      return () => { off(); scopes.delete(name); regChanged(); };
    }
    /** The single entry point every surface calls. Returns {ok, value?, why?}. */
    async function invoke(name, payload, meta = {}) {
      const rec = live(name);
      if (!rec) return {ok: false, why: 'unknown command'};
      const a = availability(rec);
      if (!a.ok) { t.dispatchEvent(new CustomEvent('refused', {detail: {name, why: a.why, ...meta}})); return {ok: false, why: a.why}; }
      const d = rec.def;
      let value = payload;
      const cur = d.value !== undefined ? val(d.value, ui.context) : undefined;
      if (d.kind === 'toggle' && (value === undefined || value === '')) value = !cur;
      if (d.kind === 'toggle' && typeof value === 'string') value = value === 'true' || value === 'on';
      if (d.kind === 'range' && value !== undefined) {
        value = Number(value);
        const lo = val(d.min), hi = val(d.max);
        if (Number.isFinite(lo)) value = Math.max(lo, value);
        if (Number.isFinite(hi)) value = Math.min(hi, value);
      }
      if (d.kind === 'choice' && value !== undefined) { const opt = (val(d.options) || []).find((o) => String(o.value) === String(value)); if (opt) value = opt.value; }
      const detail = {name, payload, value, previous: cur, source: meta.source ?? 'api', invoker: meta.invoker ?? null, context: ui.context.active().map((c) => c.id)};
      let result;
      if (rec.element) { // element-registered: the event IS the handler; default action updates element state
        const ev = new CustomEvent('x3ui-invoke', {bubbles: true, composed: true, cancelable: true, detail});
        rec.element.dispatchEvent(ev);
        if (!ev.defaultPrevented) rec.element._defaultAction?.(detail);
      } else {
        try { result = await d.run?.(value, {...meta, previous: cur, context: ui.context}); }
        catch (err) { console.error(err); t.dispatchEvent(new CustomEvent('error', {detail: {name, error: err}})); return {ok: false, why: String(err)}; }
        if (!d.run && d.href) location.assign(val(d.href));
      }
      t.dispatchEvent(new CustomEvent('invoke', {detail: {...detail, result}}));
      changed();
      return {ok: true, value, result};
    }
    /** bind(control, name) — any button/link/range anywhere (shadow roots included) reflects + runs a command. */
    function bind(control, name, {reflect = true} = {}) {
      const authored = {label: control.hasAttribute('aria-label') || control.textContent.trim() !== ''};
      const paint = () => { const s = stateOf(name); if (s && reflect) reflectInto(control, s, authored); };
      const onAct = (e) => {
        const s = stateOf(name);
        if (!s) return;
        if (!s.enabled) { e.preventDefault(); ui.toastAt(`${s.label}: ${s.unavailable}`); return; }
        const isRange = control.type === 'range';
        const v = isRange ? Number(control.value) : (control.tagName === 'BUTTON' && control.value !== '' ? control.value : undefined);
        invoke(name, v, {source: 'control', invoker: control, event: e});
      };
      const ev = control.type === 'range' ? 'change' : 'click';
      control.addEventListener(ev, onAct);
      t.addEventListener('change', paint); t.addEventListener('registry', paint); paint();
      return () => { control.removeEventListener(ev, onAct); t.removeEventListener('change', paint); t.removeEventListener('registry', paint); control.classList.remove('x3-unavailable'); };
    }
    /** bindAll(root, attr) — explicit one-shot: binds every [data-command] under root (no observer). */
    function bindAll(root = document, attr = 'data-command') { const offs = [...root.querySelectorAll(`[${attr}]`)].map((el) => bind(el, el.getAttribute(attr))); return () => offs.forEach((f) => f()); }
    function reflectInto(control, s, authored = {}) {
      const choiceBtn = s.kind === 'choice' && control.tagName === 'BUTTON' && control.value !== '';
      if (s.enabled) control.removeAttribute('aria-disabled'); else control.setAttribute('aria-disabled', 'true');
      control.classList.toggle('x3-unavailable', !s.enabled); // styling hook = class (DS amendment)
      if (!s.enabled && s.unavailable) control.setAttribute('aria-description', s.unavailable); else control.removeAttribute('aria-description');
      if (s.kind === 'toggle') control.setAttribute('aria-pressed', String(!!s.checked));
      if (choiceBtn) control.setAttribute('aria-pressed', String(String(s.value) === String(control.value)));
      if (control.type === 'range' && s.value !== undefined && document.activeElement !== control) control.value = s.value;
      if (!authored.label && s.label && control.tagName !== 'INPUT') control.setAttribute('aria-label', s.label);
      const aria = s.keys.filter((k) => !/\s/.test(k.trim())).map((k) => k.replace(/\bMod\b/g, IS_MAC ? 'Meta' : 'Control').replace(/\bCtrl\b/g, 'Control'));
      if (aria.length) control.setAttribute('aria-keyshortcuts', aria.join(' ')); else control.removeAttribute('aria-keyshortcuts');
      const ic = control.querySelector(':scope > x3ui-icon');
      if (ic && s.icon && ic.getAttribute('key') !== s.icon && control.hasAttribute('data-command')) ic.setAttribute('key', s.icon);
    }
    let docsCache = null, docsVer = -1, ver = 0;
    t.addEventListener('change', () => { ver++; });
    return Object.assign(t, {
      register, scope, invoke, bind, bindAll, reflectInto, changed,
      _update: update, _live: live,
      get: stateOf,
      has: (n) => stacks.has(n),
      depth: (n) => stacks.get(n)?.length ?? 0,
      list: ({all = false, names = null} = {}) => [...stacks.keys()].filter((n) => !names || names(n)).map(stateOf).filter(Boolean).sort((a, b) => a.order - b.order).filter((s) => all || !s.suspended),
      scopes: () => [...scopes.entries()].map(([n, s]) => ({name: n, ...s})),
      /** The registry as a search DOCUMENT source; memoised per change (review: re-index per keystroke). */
      asSource(opts = {}) {
        return {
          id: 'commands', label: 'Commands', icon: 'command', priority: 1000, minQuery: 0, ...opts,
          documents: () => {
            if (docsVer !== ver || !docsCache) { docsVer = ver; docsCache = t.list().filter((s) => s.listed && s.label).map((s) => ({id: s.name, title: s.label, subtitle: s.description, keywords: [s.group, ...s.aliases].join(' '), icon: s.icon, command: s})); }
            return docsCache;
          },
          suggest: () => t.list().filter((s) => s.listed && s.label && s.enabled).sort((a, b) => b.priority - a.priority).slice(0, 6)
            .map((s) => ({id: s.name, title: s.label, subtitle: s.description, icon: s.icon, command: s})),
        };
      },
    });
  }

  /* <x3ui-command>: put it in the DOM to register; it fires x3ui-invoke when triggered.
   * 12 attributes (review D, was ~22): name|id, label, description, icon, kind (do|toggle|choice),
   * keys, when, group, quick, checked|value, unlisted, aliases. <option> children = a choice's options.
   * Ranges and dynamic labels are JS registrations (they need functions anyway).
   * Handler style for elements: the x3ui-invoke event (+ cancelable default action). */
  const CMD_SHEET = (() => { const s = new CSSStyleSheet(); s.replaceSync(':host{display:none !important}'); return s; })();
  class X3Command extends HTMLElement {
    static observedAttributes = ['name', 'label', 'description', 'icon', 'group', 'kind', 'keys', 'when', 'quick', 'checked', 'value', 'unlisted', 'aliases'];
    #off = null; #ui = null; #sched = false; #rec = null;
    get name() { return this.getAttribute('name') || this.id; }
    /** Manual trigger with a payload (same path as every surface). */
    invoke(payload, meta = {}) { return this.#ui?.commands.invoke(this.name, payload, {source: 'api', ...meta}); }
    connectedCallback() {
      this.#ui = X3.install(this.ownerDocument); extend(this.#ui);
      if (!this.shadowRoot) this.attachShadow({mode: 'open'}).adoptedStyleSheets = [CMD_SHEET]; // never renders; `hidden` stays the app's
      this.#register();
      this.#mo = new MutationObserver(() => this.#schedule()); // scoped to THIS element's own <option> children (not global)
      this.#mo.observe(this, {childList: true, subtree: true, attributes: true, attributeFilter: ['value', 'label']});
    }
    #mo = null;
    disconnectedCallback() { this.#off?.(); this.#off = null; this.#rec = null; this.#mo?.disconnect(); }
    attributeChangedCallback(n, a, b) { if (a === b) return; if ((n === 'checked' || n === 'value') && this.#rec) { this.#ui.commands.changed(); return; } this.#schedule(); } // state, not registration
    #schedule() { if (this.isConnected && this.#ui && !this.#sched) { this.#sched = true; queueMicrotask(() => { this.#sched = false; this.#register(); }); } }
    #def() {
      const kind = this.getAttribute('kind') || 'do';
      const q = this.getAttribute('quick');
      return {
        name: this.name, kind,
        label: this.getAttribute('label') || this.name,
        description: this.getAttribute('description') || undefined,
        icon: this.getAttribute('icon') || undefined,
        group: this.getAttribute('group') || undefined,
        keys: (this.getAttribute('keys') || '').split(',').map((s) => s.trim()).filter(Boolean).map((k) => k.replace(/\bComma\b/g, ',')),
        when: this.getAttribute('when') || undefined,
        quick: q == null ? false : q === '' ? true : Number(q),
        listed: !this.hasAttribute('unlisted'),
        aliases: (this.getAttribute('aliases') || '').split(',').map((x) => x.trim()).filter(Boolean),
        options: kind === 'choice' ? [...this.querySelectorAll(':scope > option')].map((o) => ({value: o.value, label: o.label || o.textContent.trim(), icon: o.dataset.icon})) : undefined,
        value: kind === 'toggle' ? () => this.hasAttribute('checked') : kind === 'choice' ? () => this.getAttribute('value') : undefined,
      };
    }
    #register() {
      const def = this.#def();
      // Same name as before → patch in place (keeps stack position); new name → re-register.
      if (this.#rec && this.#rec.def.name === def.name && this.#ui.commands._live(def.name) === this.#rec) { this.#ui.commands._update(this.#rec, def); return; }
      this.#off?.();
      this.#off = this.#ui.commands.register(def, {element: this});
      this.#rec = this.#ui.commands._live(def.name);
    }
    /** Default action of x3ui-invoke (skipped if a listener calls preventDefault: controlled mode). */
    _defaultAction({value}) {
      const kind = this.getAttribute('kind') || 'do';
      if (kind === 'toggle') this.toggleAttribute('checked', !!value);
      else if (kind === 'choice' && value !== undefined) this.setAttribute('value', String(value));
    }
  }

  /* ================================================================== *
   * 3. Search: sources, engines, ranking (CONCEPT §B3)
   * ================================================================== */
  function wordStarts(s) {
    const out = new Set([0]);
    for (let i = 1; i < s.length; i++) {
      const p = s[i - 1], c = s[i];
      if (!/[\p{L}\p{N}]/u.test(p) && /[\p{L}\p{N}]/u.test(c)) out.add(i);
      else if (/\p{Ll}/u.test(p) && /\p{Lu}/u.test(c)) out.add(i);
      else if (CJK.test(c)) out.add(i);
    }
    return out;
  }
  /** Score one token against one field. 1.2 word-start prefix at 0, 1.0 word-start, .6 substring, ≤.35 subsequence. */
  function tokenScore(tok, raw, folded) {
    const f = folded ?? fold(raw);
    if (!tok) return {s: 0, m: []};
    const starts = wordStarts(raw);
    let best = {s: 0, m: []};
    let i = f.indexOf(tok);
    while (i >= 0) {
      const s = i === 0 ? 1.2 : starts.has(i) ? 1.0 : CJK.test(tok) ? 0.9 : 0.6;
      if (s > best.s) best = {s, m: [[i, i + tok.length]]};
      i = f.indexOf(tok, i + 1);
    }
    if (best.s || tok.length < 2 || CJK.test(tok)) return best;
    // subsequence (fuzzy): the TIGHTEST window wins (try every start), word-start hits weigh more
    let bestSub = null;
    for (let st = f.indexOf(tok[0]); st >= 0; st = f.indexOf(tok[0], st + 1)) {
      let j = 0, ws = 0; const m = [];
      let k = st;
      for (; k < f.length && j < tok.length; k++) if (f[k] === tok[j]) { if (starts.has(k)) ws++; m.push([k, k + 1]); j++; }
      if (j < tok.length) break; // no later start can complete either
      const span = m.at(-1)[0] - st + 1;
      if (!bestSub || span < bestSub.span || (span === bestSub.span && ws > bestSub.ws)) bestSub = {span, ws, m};
    }
    if (!bestSub) return {s: 0, m: []};
    const density = tok.length / bestSub.span;
    return {s: Math.min(0.35, 0.12 + 0.15 * density + 0.05 * bestSub.ws), m: bestSub.m};
  }
  function lexicalScore(q, doc, fields) {
    const toks = fold(q).split(/\s+/).filter(Boolean);
    if (!toks.length) return null;
    let total = 0; const matches = [];
    for (const tok of toks) {
      let best = 0, bm = null;
      for (const [field, w] of Object.entries(fields)) {
        const raw = doc[field]; if (!raw) continue;
        const r = tokenScore(tok, String(raw));
        if (r.s * w > best) { best = r.s * w; bm = field === 'title' ? r.m : null; }
      }
      if (!best) return null; // every token must match somewhere
      total += best; if (bm) matches.push(...bm);
    }
    return {score: total / toks.length, matches};
  }
  /** The default engine: lexical, local, synchronous, CJK- and diacritic-aware. */
  function createLexicalEngine({fields = {title: 1, keywords: 0.8, subtitle: 0.5}, threshold = 0.2} = {}) {
    const idx = new Map();
    return {
      id: 'lexical', label: 'Lexical',
      index(sourceId, docs) { idx.set(sourceId, docs); },
      async *query(q, {sourceIds, limit = 8}) {
        for (const sid of sourceIds) {
          const docs = idx.get(sid) || [];
          const hits = [];
          for (const d of docs) { const r = lexicalScore(q.text, d, fields); if (r && r.score >= threshold) hits.push({id: d.id, score: r.score, matches: r.matches, why: 'lexical'}); }
          hits.sort((a, b) => b.score - a.score);
          yield {sourceId: sid, hits: hits.slice(0, limit), final: true};
        }
      },
    };
  }
  /** A semantic engine shell: the APP supplies embed(text) → vector (here: a toy). */
  function createSemanticEngine({embed, latency = 0, threshold = 0.3, label = 'Semantic'}) {
    const idx = new Map();
    const cos = (a, b) => { let d = 0, na = 0, nb = 0; for (let i = 0; i < a.length; i++) { d += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; } return na && nb ? d / Math.sqrt(na * nb) : 0; };
    return {
      id: 'semantic', label,
      async index(sourceId, docs) { idx.set(sourceId, await Promise.all(docs.map(async (d) => ({id: d.id, v: d.vector ?? await embed([d.title, d.keywords, d.subtitle].filter(Boolean).join(' '))})))); },
      async *query(q, {sourceIds, signal, limit = 8}) {
        const qv = await embed(q.text);
        if (latency) await new Promise((r, j) => { const tm = setTimeout(r, latency); signal?.addEventListener('abort', () => { clearTimeout(tm); j(new DOMException('aborted', 'AbortError')); }); });
        for (const sid of sourceIds) {
          const hits = (idx.get(sid) || []).map((d) => ({id: d.id, score: cos(qv, d.v), why: 'semantic'})).filter((x) => x.score >= threshold).sort((a, b) => b.score - a.score).slice(0, limit);
          yield {sourceId: sid, hits, final: true};
        }
      },
    };
  }
  /** Reciprocal-rank fusion. Streams the first engine, then the fused list (replace: true).
   *  Each engine is isolated: one that throws (model not loaded, OOM) is dropped from the fusion
   *  and the section still FINALISES, with error = a note ("semantic unavailable"). */
  function hybrid(engines, {k = 60, label = 'Hybrid'} = {}) {
    return {
      id: 'hybrid', label,
      async index(sid, docs) { await Promise.all(engines.map((e) => Promise.resolve(e.index(sid, docs)).catch((err) => console.warn(`hybrid: ${e.id} index failed`, err)))); },
      async *query(q, opts) {
        const per = new Map(); const failed = [];
        const [first, ...rest] = engines;
        for (const sid of opts.sourceIds) per.set(sid, []);
        try { for await (const r of first.query(q, opts)) { per.get(r.sourceId).push(r.hits); yield {...r, final: false}; } }
        catch (err) { if (err.name === 'AbortError') throw err; failed.push(first.label || first.id); }
        for (const e of rest) {
          try { for await (const r of e.query(q, opts)) per.get(r.sourceId)?.push(r.hits); }
          catch (err) { if (err.name === 'AbortError') throw err; failed.push(e.label || e.id); }
        }
        const note = failed.length ? `${failed.join(', ')} search unavailable` : undefined;
        for (const [sid, lists] of per) {
          const fused = new Map();
          for (const list of lists) list.forEach((hit, rank) => {
            const f = fused.get(hit.id) ?? {id: hit.id, score: 0, matches: hit.matches, why: []};
            f.score += 1 / (k + rank + 1); f.why.push(hit.why); if (hit.matches) f.matches = hit.matches;
            fused.set(hit.id, f);
          });
          const hits = [...fused.values()].sort((a, b) => b.score - a.score).map((h2) => ({...h2, why: [...new Set(h2.why)].join('+')}));
          yield {sourceId: sid, hits: hits.slice(0, opts.limit ?? 8), final: true, replace: true, note};
        }
      },
    };
  }

  function createSearch(ui) {
    const t = new EventTarget();
    const sources = new Map(), stacks = new Map();
    let engine = createLexicalEngine();
    let app = 'app';
    const recentKey = () => `x3ui:v1:app:${app}:recents`;
    const docCache = new Map();
    async function reindex(src) {
      if (!src.documents) return;
      const docs = await val(src.documents);
      docCache.set(src.id, new Map(docs.map((d) => [String(d.id), d])));
      await (src.engine ?? engine).index(src.id, docs);
    }
    Object.defineProperty(t, 'engine', {get: () => engine});
    return Object.assign(t, {
      setApp(a) { app = a; },
      /** configure({engine}) — the APP decides lexical vs semantic vs hybrid. */
      async configure({engine: e}) { if (e) { engine = e; for (const s of sources.values()) if (!s.engine) await reindex(s); t.dispatchEvent(new Event('change')); } },
      /** provide(source) → disposer. Same id twice STACKS (newest live); disposing pops back (refcount). */
      provide(src) {
        const s = {priority: 0, minQuery: 1, debounce: 0, timeout: 8000, slowAfter: 1500, ...src};
        const st = stacks.get(s.id) ?? stacks.set(s.id, []).get(s.id);
        st.push(s); sources.set(s.id, s); reindex(s); t.dispatchEvent(new Event('change'));
        return () => {
          const l = stacks.get(s.id); const i = l?.indexOf(s) ?? -1; if (i < 0) return;
          l.splice(i, 1);
          if (!l.length) { stacks.delete(s.id); sources.delete(s.id); } else if (i === l.length) { sources.set(s.id, l.at(-1)); reindex(l.at(-1)); }
          t.dispatchEvent(new Event('change'));
        };
      },
      /** Re-read a document source (the app calls this when its data changes). */
      refresh(id) { const s = sources.get(id); return s ? reindex(s) : null; },
      sources: () => [...sources.values()].sort((a, b) => b.priority - a.priority),
      docOf: (sid, id) => docCache.get(sid)?.get(String(id)),
      recents: {
        list: () => store.get(recentKey(), []),
        add(r) { const l = store.get(recentKey(), []).filter((x) => !(x.sourceId === r.sourceId && x.id === r.id)); l.unshift({sourceId: r.sourceId, id: r.id, title: r.title, subtitle: r.subtitle, icon: r.icon, t: Date.now()}); store.set(recentKey(), l.slice(0, 20)); },
        clear() { store.set(recentKey(), []); },
      },
      /**
       * run(text, {sourceIds, signal, onSection}) — fans out to sources. Document sources go
       * through the engine; retrieving sources run their own search(). Results stream per source.
       */
      /**
       * run(text, {sourceIds, signal, onSection}) — fans out to sources. Contract (review C6):
       * every chosen source ends in exactly one `final` call: rows, or {error} (threw), or
       * {error:'timed out'} after source.timeout ms; {slow:true} is reported after slowAfter ms.
       */
      async run(text, {sourceIds, signal, onSection, limit = 8}) {
        const q = {text, tokens: fold(text).split(/\s+/).filter(Boolean)};
        const chosen = (sourceIds ? sourceIds.map((id) => sources.get(id)).filter(Boolean) : t.sources()).filter((s) => text.length >= s.minQuery || (!text && s.suggest));
        const done = new Set();
        const finish = (s, rows, meta = {}) => { if (done.has(s.id) || signal.aborted) return; done.add(s.id); onSection(s, rows, {...meta, final: true}); };
        const watchdog = (s) => {
          const slow = setTimeout(() => { if (!done.has(s.id) && !signal.aborted) onSection(s, null, {final: false, slow: true}); }, s.slowAfter);
          const dead = setTimeout(() => finish(s, [], {error: 'timed out'}), s.timeout);
          signal.addEventListener('abort', () => { clearTimeout(slow); clearTimeout(dead); });
          return () => { clearTimeout(slow); clearTimeout(dead); };
        };
        const byEngine = new Map();
        const jobs = [];
        for (const s of chosen) {
          if (!text && s.suggest) { jobs.push(Promise.resolve().then(() => val(s.suggest)).then((rows) => finish(s, rows), (err) => finish(s, [], {error: String(err.message || err)}))); continue; }
          if (s.search) {
            const stop = watchdog(s);
            jobs.push((async () => {
              if (s.debounce) await new Promise((r) => setTimeout(r, s.debounce));
              if (signal.aborted) return;
              try {
                const out = s.search(q, {signal, limit});
                if (out && out[Symbol.asyncIterator]) { for await (const rows of out) if (!signal.aborted && !done.has(s.id)) onSection(s, rows, {final: false}); finish(s, null); }
                else finish(s, await out);
              } catch (err) { if (err.name !== 'AbortError') finish(s, [], {error: String(err.message || err)}); }
              finally { stop(); }
            })());
          } else {
            const e = s.engine ?? engine;
            (byEngine.get(e) ?? byEngine.set(e, []).get(e)).push(s);
          }
        }
        for (const [e, srcs] of byEngine) {
          const stops = srcs.map(watchdog);
          jobs.push((async () => {
            try {
              for await (const r of e.query(q, {sourceIds: srcs.map((s) => s.id), signal, limit})) {
                if (signal.aborted) return;
                const s = sources.get(r.sourceId); if (!s || done.has(s.id)) continue;
                const rows = r.hits.map((hit) => {
                  const d = docCache.get(s.id)?.get(String(hit.id)); if (!d) return null;
                  return {...(s.toResult ? s.toResult(d, hit) : d), id: d.id, score: hit.score, matches: hit.matches, why: hit.why};
                }).filter(Boolean);
                if (r.final) finish(s, rows, {replace: r.replace, engine: e.id, note: r.note}); else onSection(s, rows, {final: false, replace: r.replace, engine: e.id});
              }
              for (const s of srcs) finish(s, null); // an engine that yields nothing for a source still finalises it
            } catch (err) { if (err.name !== 'AbortError') for (const s of srcs) finish(s, [], {error: `${e.label || e.id}: ${err.message || err}`}); }
            finally { stops.forEach((f) => f()); }
          })());
        }
        await Promise.all(jobs);
      },
    });
  }

  /* ================================================================== *
   * 4. The quick-pick shell (palette + search + nook Find share it)
   * ================================================================== *
   * Invariants (each is a test in scratch/arch):
   *  - the <input> is created once per instance: IME composition is never interrupted;
   *  - queries run on committed text only (compositionend), Enter during IME is ignored;
   *  - rows painted for a query never move once the user has interacted or the settle
   *    window (250 ms) has passed: late sections append BELOW, late hits append at the end;
   *  - the highlight is tracked by row key, and Enter runs exactly the highlighted row;
   *    Enter before any row exists is queued and runs the first row that arrives.
   */
  const PICK_CSS = `
  :host{display:contents}
  dialog{position:fixed;inset:max(8vh, 1rem) 0 auto;margin:0 auto;padding:0;border:0;inline-size:min(40rem, calc(100vw - 2rem));max-block-size:min(34rem, calc(100dvh - 2rem));
    background:var(--x3-surface-float);color:var(--x3-fg);border-radius:var(--x3-radius-float);box-shadow:var(--x3-elevation-modal),0 0 0 1px var(--x3-line);overflow:hidden}
  dialog[open]{display:flex;flex-direction:column}
  dialog::backdrop{background:var(--x3-scrim, rgb(0 0 0 / .3))}
  .shell{display:flex;flex-direction:column;min-block-size:0;flex:1}
  .inline .shell{background:var(--x3-surface-float);border-radius:var(--x3-radius-float);box-shadow:var(--x3-elevation-float),0 0 0 1px var(--x3-line);overflow:hidden}
  .bar{display:flex;align-items:center;gap:var(--x3-space-2);padding:0 var(--x3-space-3);border-block-end:1px solid var(--x3-line);min-block-size:3.25rem}
  .bar x3ui-icon{color:var(--x3-fg-muted)}
  .crumb{font-size:var(--x3-text-sm);padding:.15rem .5rem;border-radius:var(--x3-radius-2);background:var(--x3-accent-soft);color:var(--x3-accent-soft-ink);white-space:nowrap}
  input{flex:1;min-inline-size:0;border:0;background:none;outline:none;font:inherit;font-size:var(--x3-text-lg);color:inherit;padding:.6rem 0;box-shadow:none}
  .scopes{display:flex;gap:var(--x3-space-1);padding:var(--x3-space-2) var(--x3-space-3) 0;flex-wrap:wrap}
  .scopes button{font-size:var(--x3-text-xs);padding:.2rem .55rem;border-radius:999px;color:var(--x3-fg-muted);box-shadow:inset 0 0 0 1px var(--x3-line)}
  .scopes button[aria-pressed=true]{background:var(--x3-accent-soft);color:var(--x3-accent-soft-ink);box-shadow:none}
  .list{overflow:auto;padding:var(--x3-space-1) 0 var(--x3-space-2);flex:1;min-block-size:0;overscroll-behavior:contain}
  .sec h3{padding:var(--x3-space-3) var(--x3-space-4) var(--x3-space-1);display:flex;gap:.5rem;align-items:center}
  .sec h3 .spin{inline-size:.7rem;block-size:.7rem;border-radius:50%;border:2px solid var(--x3-line-strong);border-block-start-color:var(--x3-accent);animation:x3spin .8s linear infinite}
  @keyframes x3spin{to{rotate:1turn}}
  .row{display:flex;align-items:center;gap:var(--x3-space-3);padding:.45rem var(--x3-space-4);min-block-size:2.75rem;cursor:pointer;border-radius:var(--x3-radius-2);margin:0 var(--x3-space-2)}
  .row[aria-selected=true]{background:var(--x3-accent-soft);color:var(--x3-accent-soft-ink)}
  .row[aria-disabled=true]{opacity:.55}
  .row .txt{flex:1;min-inline-size:0;display:grid}
  .row .t{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .row .s{font-size:var(--x3-text-sm);color:var(--x3-fg-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .row[aria-selected=true] .s{color:inherit;opacity:.8}
  .row .end{display:flex;gap:.25rem;align-items:center;color:var(--x3-fg-muted);font-size:var(--x3-text-sm)}
  .row .why{font:600 10px/1 var(--x3-font-mono);padding:.2rem .3rem;border-radius:4px;background:var(--x3-surface-2);color:var(--x3-fg-muted)}
  .row .cur{color:var(--x3-accent-text)}
  .empty{padding:var(--x3-space-5) var(--x3-space-4);color:var(--x3-fg-muted);text-align:center}
  .err{display:flex;gap:.5rem;align-items:center;margin:0 var(--x3-space-2);padding:.45rem var(--x3-space-4);font-size:var(--x3-text-sm);color:var(--x3-danger-text);border-radius:var(--x3-radius-2);background:var(--x3-danger-soft)}
  .err.note{color:var(--x3-fg-muted);background:var(--x3-surface-2)}
  .slow{font-weight:var(--x3-weight-regular);text-transform:none;letter-spacing:0}
  .chip{font-size:var(--x3-text-xs);padding:.1rem .45rem;border-radius:999px;background:var(--x3-surface-2);color:var(--x3-fg-muted);white-space:nowrap}
  .sr{position:absolute;inline-size:1px;block-size:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
  .foot{display:flex;gap:var(--x3-space-4);padding:var(--x3-space-2) var(--x3-space-4);border-block-start:1px solid var(--x3-line);font-size:var(--x3-text-xs);color:var(--x3-fg-muted)}
  @media (pointer: coarse){.foot{display:none}}
  @media (forced-colors: active){.row[aria-selected=true]{background:Highlight;color:HighlightText}}
  `;
  let pickSheet = null;
  class QuickPick {
    /**
     * @param host element with an open shadowRoot to render into
     * @param o {ui, presentation:'dialog'|'inline', placeholder, label, provider(text, sink, signal),
     *           onAccept(row, meta) → 'close'|'stay'|{ask}, settle:250, footer, browseLimit:50, live:(row) => freshRow}
     * Invariants (tests): one <input> per instance (IME); queries on committed text; painted rows never move after
     * interaction/settle; highlight tracked by key; state changes repaint IN PLACE (no re-query, highlight kept);
     * Tab is never captured (no keyboard trap); a polite live region announces counts, empties and source errors.
     */
    constructor(host, o) {
      this.o = {settle: 250, presentation: 'dialog', browseLimit: 50, ...o};
      this.ui = o.ui; this.host = host;
      if (!pickSheet) { pickSheet = new CSSStyleSheet(); pickSheet.replaceSync(PICK_CSS); }
      const root = host.shadowRoot;
      root.adoptedStyleSheets = [...sheets(this.ui), pickSheet];
      const T = (s) => this.ui.i18n.t(s, 'x3ui', host);
      this.T = T;
      this.listId = `x3pick-${Math.random().toString(36).slice(2, 8)}`;
      this.input = h('input', {type: 'text', role: 'combobox', 'aria-expanded': 'true', 'aria-controls': this.listId, 'aria-autocomplete': 'list', autocomplete: 'off', spellcheck: 'false', placeholder: val(o.placeholder) || T('Search'), 'aria-label': o.label || val(o.placeholder) || T('Search')});
      this.crumb = h('span', {class: 'crumb', hidden: true});
      this.list = h('div', {class: 'list', id: this.listId, role: 'listbox', 'aria-label': o.label || T('Results')});
      this.status = h('div', {class: 'sr', role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true'});
      this.foot = o.footer !== false ? h('div', {class: 'foot', 'aria-hidden': 'true'}) : null;
      const shell = h('div', {class: 'shell'}, h('div', {class: 'bar'}, icon('search'), this.crumb, this.input), this.list, this.foot, this.status);
      if (this.o.presentation === 'dialog') {
        this.dialog = h('dialog', {'aria-label': o.label || T('Search')}, shell);
        this.dialog.addEventListener('close', () => { this.ui.layers.remove(this.dialog); this.abort?.abort(); this.o.onClose?.(); });
        this.dialog.addEventListener('click', (e) => { if (e.target === this.dialog) this.close(); });
        root.append(this.dialog);
      } else root.append(h('div', {class: 'inline'}, shell));
      this.localize();
      this.state = {ask: null};
      this.rows = new Map(); this.order = []; this.active = null; this.expanded = new Set();
      this.composing = false;
      this.input.addEventListener('compositionstart', () => { this.composing = true; });
      this.input.addEventListener('compositionend', () => { this.composing = false; this.query(); });
      this.input.addEventListener('input', (e) => { if (e.isComposing || this.composing) return; this.query(); });
      this.input.addEventListener('keydown', (e) => this.onKey(e));
      this.list.addEventListener('pointermove', (e) => { const r = e.target.closest('.row'); if (r && r.id !== this.active) { this.interacted = true; this.freeze(); this.setActive(r.id); } });
      this.list.addEventListener('click', (e) => { const r = e.target.closest('.row'); if (r) { this.setActive(r.id); this.accept(); } });
    }
    /** Library chrome only (rule: callers translate their own labels). Re-run by ui.i18n.refresh(). */
    localize() {
      const T = this.T;
      this.input.placeholder = val(this.o.placeholder) || T('Search');
      this.foot?.replaceChildren(h('span', {}, `↑↓ ${T('move')}`), h('span', {}, `↵ ${T('run')}`), h('span', {}, `Esc ${T('close')}`));
    }
    get isOpen() { return this.o.presentation === 'inline' || !!this.dialog?.open; }
    open(text = '') {
      this.state = {ask: null}; this.crumb.hidden = true;
      if (this.dialog && !this.dialog.open) { this.ui.layers.push(this.dialog, {modal: true, surface: true}); this.dialog.showModal(); } // push FIRST: the focus move into a surface must not count as an app focus change
      this.input.value = text;
      this.input.focus();
      this.query();
    }
    close() { if (this.dialog?.open) this.dialog.close(); }
    /** One query = one run token. Sections arrive via the sink. keepActive: try to keep the highlighted key. */
    query({keepActive = false} = {}) {
      this.abort?.abort();
      const ac = this.abort = new AbortController();
      const text = this.input.value;
      const keep = keepActive ? this.active : null;
      this.qtext = text;
      this.interacted = keepActive && this.interacted; this.frozen = false; this.firstPaint = 0; this.queuedEnter = false;
      clearTimeout(this.settleTimer);
      this.sections = new Map();
      this.rows.clear(); this.order = []; this.active = keep;
      if (!keepActive) this.list.replaceChildren();
      const sink = {
        section: (meta, rows, {final = true, replace = false, error, note, slow} = {}) => {
          if (ac.signal.aborted) return;
          let s = this.sections.get(meta.id);
          if (!s) { s = {meta, rows: [], final: false}; this.sections.set(meta.id, s); }
          if (rows) {
            if (replace && !this.frozen) s.rows = rows;
            else if (replace && this.frozen) { const have = new Set(s.rows.map((r) => String(r.id))); s.rows = s.rows.concat(rows.filter((r) => !have.has(String(r.id)))); }
            else s.rows = s.rows.concat(rows);
          }
          if (slow) s.slow = true;
          if (!slow) s.final = final;
          if (error) s.error = error;
          if (note) s.note = note;
          this.paint();
        },
        pending: (meta) => { if (!this.sections.has(meta.id)) { this.sections.set(meta.id, {meta, rows: [], final: false}); this.paint(); } },
      };
      if (this.state.ask) this.state.ask.provider(text, sink, ac.signal);
      else this.o.provider(text, sink, ac.signal);
      this.paint();
    }
    freeze() { this.frozen = true; }
    /** Repaint state of painted rows in place (labels, switches, values, availability). Keeps rows and highlight. */
    refresh() {
      if (!this.o.live) return;
      for (const [k, x] of this.rows) {
        const fresh = this.o.live(x.row); if (!fresh) continue;
        x.row = {...x.row, ...fresh};
        const el = this.list.querySelector(`[id="${CSS.escape(k)}"]`);
        if (el) el.replaceWith(this.rowEl(k, x.row, k === this.active));
      }
      if (this.active) this.input.setAttribute('aria-activedescendant', this.active);
    }
    paint() {
      const canon = [...this.sections.values()].sort((a, b) => (b.meta.order ?? 0) - (a.meta.order ?? 0));
      const plan = [];
      for (const s of canon) {
        const lim = this.expanded.has(s.meta.id) ? Infinity : (s.meta.limit ?? this.o.browseLimit);
        const rows = s.rows.slice(0, lim).map((r) => ({key: `${s.meta.id}:${r.id}`, row: r, sec: s}));
        if (s.rows.length > lim) rows.push({key: `${s.meta.id}:__more`, row: {id: '__more', more: s.meta.id, title: this.T('Show {n} more').replace('{n}', s.rows.length - lim), icon: 'more'}, sec: s});
        plan.push({s, rows});
      }
      let keys;
      if (this.frozen) {
        const fresh = plan.flatMap((p) => p.rows).filter((x) => !this.rows.has(x.key));
        for (const p of plan) for (const x of p.rows) if (this.rows.has(x.key)) this.rows.get(x.key).row = x.row;
        keys = [...this.order.filter((k) => this.rows.has(k)), ...fresh.map((x) => x.key)];
        for (const x of fresh) this.rows.set(x.key, x);
      } else {
        this.rows = new Map(plan.flatMap((p) => p.rows).map((x) => [x.key, x]));
        keys = plan.flatMap((p) => p.rows.map((x) => x.key));
      }
      this.order = keys;
      const frag = []; let cur = null;
      const secEl = (s) => {
        const hid = `${this.listId}-${s.meta.id}`;
        const g = h('div', {class: 'sec', role: 'group', 'aria-labelledby': hid});
        g.append(h('h3', {class: 'caps', id: hid}, s.meta.label, !s.final && h('span', {class: 'spin', 'aria-hidden': 'true'}), !s.final && s.slow ? h('span', {class: 'slow'}, this.T('still searching…')) : null));
        return g;
      };
      const tail = (s, el) => { if (s.final && (s.error || s.note)) el.append(h('div', {class: `err${s.rows.length ? ' note' : ''}`, role: 'presentation'}, icon(s.rows.length ? 'info' : 'warning'), s.rows.length ? (s.note || s.error) : `${s.meta.label}: ${this.T('unavailable')} (${s.error})`)); };
      for (const k of keys) {
        const x = this.rows.get(k);
        if (!cur || cur.s !== x.sec) { if (cur) tail(cur.s, cur.el); cur = {s: x.sec, el: secEl(x.sec)}; frag.push(cur.el); }
        cur.el.append(this.rowEl(k, x.row, false));
      }
      if (cur) tail(cur.s, cur.el);
      for (const s of canon) if (!keys.some((k) => this.rows.get(k)?.sec === s) && (!s.final || s.error)) { const g = secEl(s); tail(s, g); frag.push(g); }
      const anyRows = keys.length > 0;
      const allFinal = [...this.sections.values()].every((s) => s.final);
      if (!anyRows && allFinal && ![...this.sections.values()].some((s) => s.error)) frag.push(h('div', {class: 'empty', role: 'presentation'}, this.qtext ? this.T('No results for “{q}”').replace('{q}', this.qtext) : (this.o.emptyText || this.T('Type to search'))));
      this.list.replaceChildren(...frag);
      if (anyRows && !this.firstPaint) { this.firstPaint = performance.now(); this.settleTimer = setTimeout(() => this.freeze(), this.o.settle); }
      if (!this.active || !this.rows.has(this.active)) this.setActive(keys.find((k) => !this.rows.get(k).row.disabled) ?? keys[0] ?? null);
      else this.setActive(this.active);
      if (this.queuedEnter && this.active) { this.queuedEnter = false; this.accept(); }
      else if (this.queuedEnter && allFinal && !anyRows) this.queuedEnter = false; // nothing will ever arrive: drop it
      this.announce(allFinal);
      this.o.onPaint?.(this);
    }
    announce(allFinal) {
      clearTimeout(this.annT);
      this.annT = setTimeout(() => {
        const n = this.order.filter((k) => !k.endsWith(':__more')).length;
        const errs = [...this.sections.values()].filter((s) => s.final && s.error && !s.rows.length).map((s) => `${s.meta.label} ${this.T('unavailable')}`);
        const msg = [n ? this.T('{n} results').replace('{n}', n) : allFinal ? this.T('No results') : this.T('Searching…'), ...errs].join('. ');
        if (this.status.textContent !== msg) this.status.textContent = msg;
      }, 350);
    }
    rowEl(key, r, sel) {
      const title = h('span', {class: 't'});
      if (r.matches?.length && typeof r.title === 'string') {
        let i = 0; const ms = [...r.matches].sort((a, b) => a[0] - b[0]);
        for (const [a, b] of ms) { if (a < i) continue; title.append(r.title.slice(i, a), h('mark', {}, r.title.slice(a, b))); i = b; }
        title.append(r.title.slice(i));
      } else title.textContent = r.title ?? '';
      const end = h('span', {class: 'end'});
      for (const c of r.chips || []) end.append(h('span', {class: 'chip'}, c));
      if (r.state === 'on' || r.state === 'off') end.append(h('span', {class: `switch ${r.state === 'on' ? 'on' : ''}`, 'aria-hidden': 'true'}));
      if (r.value != null) end.append(h('span', {class: 'cur'}, r.value));
      if (r.why && this.o.showWhy) end.append(h('span', {class: 'why'}, r.why));
      for (const k of r.kbd || []) end.append(h('kbd', {'aria-hidden': 'true'}, k));
      const sub = r.disabled && r.why2 ? r.why2 : r.subtitle;
      return h('div', {class: 'row', role: 'option', id: key, 'aria-selected': String(!!sel), 'aria-disabled': r.disabled ? 'true' : null,
        'aria-checked': r.state ? String(r.state === 'on') : null, 'aria-keyshortcuts': r.aria || null},
      icon(r.icon || 'command'), h('span', {class: 'txt'}, title, sub ? h('span', {class: 's'}, sub) : null), end);
    }
    setActive(key) {
      this.active = key;
      for (const el of this.list.querySelectorAll('.row')) el.setAttribute('aria-selected', String(el.id === key));
      if (key) { this.input.setAttribute('aria-activedescendant', key); this.list.querySelector(`[id="${CSS.escape(key)}"]`)?.scrollIntoView({block: 'nearest'}); }
      else this.input.removeAttribute('aria-activedescendant');
    }
    move(d) {
      if (!this.order.length) return;
      this.interacted = true; this.freeze();
      const i = this.order.indexOf(this.active);
      this.setActive(this.order[(i + d + this.order.length) % this.order.length]);
    }
    async accept() {
      const x = this.rows.get(this.active);
      if (!x) { if (![...(this.sections?.values() ?? [])].every((s) => s.final) || !this.sections?.size) this.queuedEnter = true; return; }
      if (x.row.more) { this.expanded.add(x.row.more); this.frozen = false; this.paint(); return; }
      this.freeze();
      const res = this.state.ask ? await this.state.ask.onPick(x.row) : await this.o.onAccept(x.row, {section: x.sec.meta.id, pick: this});
      if (res && typeof res === 'object' && res.ask) return this.ask(res.ask);
      if (res === 'stay') { this.refresh(); return; } // switches stay open: repaint in place, nothing moves
      if (this.o.presentation === 'dialog') this.close(); else { this.input.value = ''; this.state.ask = null; this.crumb.hidden = true; this.query(); }
    }
    ask(step) { this.state.ask = step; this.crumb.hidden = false; this.crumb.textContent = step.title; this.input.value = ''; this.query(); this.input.focus(); }
    back() { if (!this.state.ask) return false; this.state.ask = null; this.crumb.hidden = true; this.query(); return true; }
    onKey(e) {
      if (e.isComposing || e.keyCode === 229) return; // IME owns Enter/arrows while composing
      if (e.key === 'Tab') return; // never captured: Tab leaves the field (WCAG 2.1.2)
      if (e.key === 'ArrowDown') { e.preventDefault(); this.move(1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); this.move(-1); }
      else if (e.key === 'Enter') { e.preventDefault(); this.accept(); }
      else if (e.key === 'Backspace' && !this.input.value && this.back()) e.preventDefault();
      else if (e.key === 'Escape') { if (this.back()) e.preventDefault(); else if (this.o.presentation === 'inline') { e.preventDefault(); this.input.value = ''; this.query(); this.o.onEscape?.(); } }
      e.stopPropagation(); // keys typed in the field never reach app shortcuts
    }
  }

  /* Row adapters: a command state → a pick row + its behaviour. */
  function commandRow(ui, s, extra = {}) {
    if (!s) return null;
    const fmt = (v) => (s.format ? s.format(v) : v);
    return {
      id: s.name, title: s.label, subtitle: s.description, icon: s.icon, disabled: !s.enabled, why2: s.unavailable,
      state: s.kind === 'toggle' ? (s.checked ? 'on' : 'off') : undefined,
      value: s.kind === 'choice' ? (s.options.find((o) => String(o.value) === String(s.value))?.label ?? null) : s.kind === 'range' && s.value != null ? fmt(s.value) : (s.current ? ui.i18n.t('here', 'x3ui') : null),
      chips: s.enabled && s.when && typeof s.when !== 'function' ? s.whenLabels.filter((l, i) => ui.context.terms(s.when)[i][0] !== '!') : [], // why it's available HERE
      kbd: s.display.slice(0, 1).flatMap((d) => d.split(` ${ui.i18n.t('then', 'x3ui.keymap')} `)), command: s, ...extra,
    };
  }
  /** What choosing a command row does, per kind. Shared by palette, search and nook. */
  async function runCommandRow(ui, row, source = 'palette') {
    const s = ui.commands.get(row.command?.name ?? row.id);
    const T = (x) => ui.i18n.t(x, 'x3ui');
    if (!s) return 'close';
    if (!s.enabled) { ui.toastAt(`${s.label}: ${s.unavailable}`); return 'stay'; }
    if (s.kind === 'toggle') { await ui.commands.invoke(s.name, undefined, {source}); return 'stay'; } // switches stay open
    if (s.kind === 'choice') {
      return {ask: {title: s.label,
        provider: (text, sink) => sink.section({id: 'opt', label: s.label}, s.options.filter((o) => !text || fold(o.label).includes(fold(text))).map((o) => ({id: String(o.value), title: o.label, icon: o.icon || (String(o.value) === String(s.value) ? 'check' : 'command'), value: String(o.value) === String(s.value) ? T('current') : null, opt: o}))),
        onPick: async (r) => { await ui.commands.invoke(s.name, r.opt.value, {source}); return 'close'; }}};
    }
    if (s.kind === 'range') {
      return {ask: {title: s.label,
        provider: (text, sink) => {
          const cur = Number(s.value) || 0, st = s.step || 1, big = s.bigStep || st * 10, fmt = (v) => (s.format ? s.format(v) : ui.i18n.number(v));
          const rows = [];
          if (text && Number.isFinite(Number(text))) rows.push({id: 'set', title: T('Set to {v}').replace('{v}', fmt(Number(text))), icon: 'check', v: Number(text)});
          for (const d of [-big, -st, st, big]) rows.push({id: `n${d}`, title: `${d > 0 ? '+' : '−'}${fmt(Math.abs(d))}`, subtitle: `→ ${fmt(cur + d)}`, icon: d > 0 ? 'forward' : 'back', v: cur + d});
          sink.section({id: 'range', label: `${s.label} · ${fmt(cur)}`}, rows);
        },
        onPick: async (r) => { const prev = s.value; await ui.commands.invoke(s.name, r.v, {source}); const now = ui.commands.get(s.name).value; ui.toastAt(`${s.label}: ${s.format ? s.format(now) : now}`, {undo: () => ui.commands.invoke(s.name, prev, {source: 'undo'})}); return 'close'; }}};
    }
    await ui.commands.invoke(s.name, undefined, {source});
    return 'close';
  }
  /** Group sections: groups with commands that are live because of the current context come first ("here"). */
  function groupSections(ui, cmds, sink, {base = 1, limit} = {}) {
    const groups = new Map();
    for (const s of cmds) (groups.get(s.group) ?? groups.set(s.group, []).get(s.group)).push(s);
    const here = (list) => list.some((s) => s.enabled && s.when) ? 1 : 0;
    let o = base;
    for (const [g, list] of [...groups].sort((a, b) => here(b[1]) - here(a[1]))) sink.section({id: `g:${g}`, label: g, order: o -= 0.001, limit}, list.sort((a, b) => b.priority - a.priority || a.order - b.order).map((s) => commandRow(ui, s)));
  }

  /* <x3ui-command-palette>: QuickPick over ui.commands. Standalone. Unavailable commands are hidden
   * unless `show-unavailable` (maintainer); contextual rows carry their context as chips. */
  class X3CommandPalette extends HTMLElement {
    #ui; #pick; #off = [];
    connectedCallback() {
      const ui = this.#ui = X3.install(this.ownerDocument); extend(ui);
      if (!this.shadowRoot) this.attachShadow({mode: 'open'});
      const src = ui.commands.asSource();
      const engine = createLexicalEngine();
      const recentKey = () => `x3ui:v1:app:${ui.appId}:palette-recents`;
      const visible = (s) => s && s.listed && s.label && (s.enabled || this.hasAttribute('show-unavailable'));
      const T = (x) => ui.i18n.t(x, 'x3ui', this);
      if (!this.#pick) this.#pick = new QuickPick(this, {ui, presentation: this.getAttribute('presentation') || 'dialog', placeholder: this.getAttribute('placeholder') || (() => T('Run a command…')), label: T('Command palette'), emptyText: T('No commands'),
        live: (row) => (row.command ? commandRow(ui, ui.commands.get(row.id)) : null),
        provider: async (text, sink) => {
          if (!text) {
            const rec = store.get(recentKey(), []).map((n) => ui.commands.get(n)).filter(visible);
            if (rec.length) sink.section({id: 'recent', label: T('Recently used'), order: 2}, rec.slice(0, 5).map((s) => commandRow(ui, s)));
            groupSections(ui, ui.commands.list().filter(visible), sink);
            return;
          }
          const docs = src.documents().filter((d) => visible(ui.commands.get(d.id))); engine.index('commands', docs);
          for await (const r of engine.query({text}, {sourceIds: ['commands'], limit: 30})) sink.section({id: 'commands', label: T('Commands'), order: 1}, r.hits.map((hit) => ({...commandRow(ui, ui.commands.get(hit.id)), matches: hit.matches})));
        },
        onAccept: async (row) => {
          const res = await runCommandRow(ui, row, 'palette');
          if (res === 'close') { const l = store.get(recentKey(), []).filter((n) => n !== row.id); l.unshift(row.id); store.set(recentKey(), l.slice(0, 10)); } // not on 'stay': rows never move
          this.dispatchEvent(new CustomEvent('x3ui-pick', {bubbles: true, composed: true, detail: {name: row.id}}));
          return res;
        },
      });
      // Churn-proof: state ticks repaint in place; only registrations re-query (keeping the highlight).
      const onState = () => { if (this.#pick.isOpen) this.#pick.refresh(); };
      const onReg = () => { if (this.#pick.isOpen && !this.#pick.state.ask) this.#pick.query({keepActive: true}); };
      ui.commands.addEventListener('change', onState); ui.commands.addEventListener('registry', onReg);
      const onI18n = () => this.#pick.localize();
      ui.i18n.addEventListener('change', onI18n);
      this.#off.push(() => { ui.commands.removeEventListener('change', onState); ui.commands.removeEventListener('registry', onReg); ui.i18n.removeEventListener('change', onI18n); });
      const keys = (this.getAttribute('keys') ?? 'Mod+Shift+P').split(',').map((s) => s.trim()).filter(Boolean);
      if (keys.length) this.#off.push(ui.commands.register({name: 'palette.open', label: () => T('Command palette'), icon: 'command', group: 'App', keys, allowInEditable: true, listed: false, run: () => this.open()}));
    }
    disconnectedCallback() { this.#off.forEach((f) => f()); this.#off = []; }
    open(text = '') { this.#pick.open(text); }
    close() { this.#pick.close(); }
    get pick() { return this.#pick; }
  }

  /* <x3ui-search>: QuickPick over ui.search sources (+ commands with the `commands` attribute; `>` narrows to them).
   * No scope chips (review: they caused the Tab trap); sections are the scopes. */
  class X3Search extends HTMLElement {
    #ui; #pick; #off = [];
    connectedCallback() {
      const ui = this.#ui = X3.install(this.ownerDocument); extend(ui);
      if (!this.shadowRoot) this.attachShadow({mode: 'open'});
      const T = (x) => ui.i18n.t(x, 'x3ui.search', this);
      const withCommands = () => this.hasAttribute('commands');
      if (withCommands()) {
        this.#off.push(ui.search.provide({...ui.commands.asSource({label: T('Commands')}), toResult: (d) => commandRow(ui, ui.commands.get(d.id))}));
        const reidx = () => ui.search.refresh('commands');
        ui.commands.addEventListener('registry', reidx); this.#off.push(() => ui.commands.removeEventListener('registry', reidx));
      }
      const allowed = () => { const a = this.getAttribute('sources'); return a ? a.split(',').map((x) => x.trim()) : null; };
      const mine = () => ui.search.sources().filter((s) => (!allowed() || allowed().includes(s.id)) && (s.id !== 'commands' || withCommands()));
      if (!this.#pick) this.#pick = new QuickPick(this, {ui, presentation: this.getAttribute('presentation') || 'dialog', placeholder: this.getAttribute('placeholder') || undefined, label: this.getAttribute('label') || T('Search'), showWhy: this.hasAttribute('show-why'),
        live: (row) => (row.command ? commandRow(ui, ui.commands.get(row.command.name)) : null),
        provider: (text, sink, signal) => {
          let q = text, scope = null;
          if (withCommands() && text.startsWith('>')) { scope = 'commands'; q = text.slice(1).trimStart(); }
          if (!q && !scope) {
            const rec = ui.search.recents.list();
            if (rec.length) sink.section({id: 'recent', label: T('Recent'), order: 10000}, rec.slice(0, 5).map((r) => ({...r, recent: true})));
          }
          if (q && withCommands() && !scope) { // top hit: only from available commands, decided at first paint
            let best = null;
            for (const d of ui.commands.asSource().documents()) { if (!d.command.enabled) continue; const r = lexicalScore(q, d, {title: 1}); if (r && r.score >= 1.1 && (!best || r.score > best.r.score)) best = {d, r}; }
            if (best) sink.section({id: 'top', label: T('Top hit'), order: 20000, limit: 1}, [{...commandRow(ui, ui.commands.get(best.d.id)), matches: best.r.matches, topHit: true}]);
          }
          const ids = scope ? [scope] : mine().map((s) => s.id);
          for (const sid of ids) { const s = ui.search.sources().find((x) => x.id === sid); if (s && (q.length >= s.minQuery || (!q && s.suggest))) sink.pending({id: s.id, label: s.label, order: s.priority}); }
          ui.search.run(q, {sourceIds: ids, signal, onSection: (s, rows, meta) => {
            let out = rows;
            if (rows && s.id === 'commands') out = rows.map((r) => (r.command ? {...commandRow(ui, ui.commands.get(r.id)), matches: r.matches, why: r.why} : r)).filter((r) => r && !r.disabled);
            if (out) out = out.filter((r) => !r.dedupe || ![...(this.#pick.rows?.values() || [])].some((x) => x.row.dedupe === r.dedupe && x.sec.meta.id !== s.id));
            sink.section({id: s.id, label: s.label, order: s.priority}, out, meta);
          }});
        },
        onAccept: async (row, {section}) => {
          if (row.command) return runCommandRow(ui, row, 'search');
          const sid = row.recent ? row.sourceId : section;
          ui.search.recents.add({...row, sourceId: sid});
          const src = ui.search.sources().find((s) => s.id === sid);
          const doc = ui.search.docOf(sid, row.id) ?? row;
          this.dispatchEvent(new CustomEvent('x3ui-pick', {bubbles: true, composed: true, detail: {source: sid, id: row.id, result: row}}));
          await (row.run?.() ?? src?.open?.(doc));
          if (row.href) location.assign(row.href);
          return 'close';
        },
      });
      const onSrc = () => { if (this.#pick?.isOpen && this.#pick.o.presentation === 'dialog') this.#pick.query({keepActive: true}); };
      const onState = () => { if (this.#pick.isOpen) this.#pick.refresh(); };
      const onI18n = () => this.#pick.localize();
      ui.search.addEventListener('change', onSrc); ui.commands.addEventListener('change', onState); ui.i18n.addEventListener('change', onI18n);
      this.#off.push(() => { ui.search.removeEventListener('change', onSrc); ui.commands.removeEventListener('change', onState); ui.i18n.removeEventListener('change', onI18n); });
      const keys = (this.getAttribute('keys') ?? 'Mod+K').split(',').map((s) => s.trim()).filter(Boolean);
      if (keys.length) this.#off.push(ui.commands.register({name: `search.open${this.id ? '.' + this.id : ''}`, label: () => this.getAttribute('label') || T('Search'), icon: 'search', group: 'App', keys, allowInEditable: true, listed: false, run: () => this.open()}));
    }
    disconnectedCallback() { this.#off.forEach((f) => f()); this.#off = []; }
    open(text = '') { this.#pick.open(text); }
    close() { this.#pick.close(); }
    get pick() { return this.#pick; }
  }

  /* ================================================================== *
   * 5. Keymap: persistence, hold-modifier hints, sequence hints, editor (§B2, §F)
   * ================================================================== */
  const MODS = ['Shift', 'Control', 'Alt', 'Meta', 'AltGraph', 'CapsLock', 'OS', 'Fn'];
  function chordMods(combo) { // first chord's modifiers, normalised to the event model
    const first = combo.trim().split(/\s+/)[0];
    const parts = first.split('+'); const key = parts.pop() || '+';
    const mods = new Set(parts.map((p) => (p === 'Mod' ? (IS_MAC ? 'Meta' : 'Ctrl') : p === 'Control' ? 'Ctrl' : p === 'Option' ? 'Alt' : p === 'Cmd' ? 'Meta' : p)));
    return {mods, key, seq: combo.trim().split(/\s+/).length > 1};
  }
  const sameMods = (a, b) => a.size === b.size && [...a].every((x) => b.has(x));

  function createKeymap(ui) {
    const t = new EventTarget();
    // Mod-hold is OFF by default on Mac (users rest on ⌘ while thinking; review C9), on for PC Ctrl.
    const cfg = {holdDelay: {Alt: 450, Mod: 900}, seqDelay: 300, holdHints: true, holdMod: !IS_MAC, sequenceHints: true, singleKeys: true};
    let app = 'app', overrides = {};
    const key = () => `x3ui:v1:app:${app}:keys`;
    ui.keys.configure({sequenceTimeout: Infinity}); // DS now accepts Infinity; the hint UI makes pending state visible; Esc, click, focus move and blur cancel (DS)
    const extraReserved = new Map(); // combo -> reason (nook adds Alt+1…9)

    /* ---------- persistence ---------- */
    function load(a) {
      app = a; overrides = store.get(key(), {});
      for (const [id, keys] of Object.entries(overrides)) ui.keys.remap(id, keys);
    }
    function remap(id, keys) { if (keys == null) delete overrides[id]; else overrides[id] = keys; ui.keys.remap(id, keys ?? null); store.set(key(), overrides); t.dispatchEvent(new Event('change')); }
    addEventListener('storage', (e) => { if (e.key === key()) { const next = store.get(key(), {}); for (const id of new Set([...Object.keys(overrides), ...Object.keys(next)])) ui.keys.remap(id, next[id] ?? null); overrides = next; t.dispatchEvent(new Event('change')); } });
    // When a command (re)binds keys, re-apply the user's override.
    ui.keys.addEventListener('change', () => { for (const [id, keys] of Object.entries(overrides)) { const b = ui.keys.list().find((x) => x.id === id); if (b && JSON.stringify(b.keys) !== JSON.stringify(keys)) ui.keys.remap(id, keys); } });

    /* ---------- candidates: DS ui.keys.candidates() (live bindings only: the winner per key now) ---------- */
    function candidates({mods = null, prefix = null, inField = false}) {
      return ui.keys.candidates({mods, prefix, inField}).map((c) => {
        const st = ui.commands.get(c.id);
        return {...c, label: st?.label ?? c.label, icon: st?.icon, enabled: true, quick: /^quick\.\d$/.test(c.id), whenLabels: st?.whenLabels ?? []};
      });
    }

    /* ---------- hold-modifier controller (§F) ----------
     * idle → armed (lone Alt or Mod down, nothing else held, no pointer button, not AltGr)
     * armed → shown after holdDelay[fam] with NOTHING else happening
     * any other key, pointerdown, wheel, >8px pointer travel, blur → cancel (armed) / hide (shown)
     * keyup of the modifier: armed → nothing (browser default kept); shown → hide + preventDefault
     * Shown is passive: it never takes focus, never changes app state; only chords act.
     */
    const hold = {state: 'idle', fam: null, timer: 0, travel: 0, lastXY: null, mods: null, log: []};
    const famOf = (e) => {
      if (e.getModifierState?.('AltGraph') || e.key === 'AltGraph') return null;
      if (e.key === 'Alt') return 'Alt';
      if (e.key === (IS_MAC ? 'Meta' : 'Control')) return 'Mod';
      return null;
    };
    const loneMod = (e, fam) => fam === 'Alt' ? e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey
      : IS_MAC ? e.metaKey && !e.altKey && !e.ctrlKey && !e.shiftKey : e.ctrlKey && !e.altKey && !e.metaKey && !e.shiftKey;
    let buttons = 0;
    const note = (msg) => { hold.log.push(msg); if (hold.log.length > 30) hold.log.shift(); t.dispatchEvent(new CustomEvent('hold-log', {detail: msg})); };
    function cancel(why) {
      clearTimeout(hold.timer);
      if (hold.state === 'shown') { hold.state = 'idle'; note(`hide (${why})`); t.dispatchEvent(new CustomEvent('hold', {detail: null})); }
      else if (hold.state === 'armed') { hold.state = 'idle'; note(`cancel (${why})`); }
      hold.fam = null;
    }
    function show() {
      if (hold.state !== 'armed') return;
      hold.state = 'shown';
      hold.mods = new Set([hold.fam === 'Alt' ? 'Alt' : IS_MAC ? 'Meta' : 'Ctrl']);
      const inField = editable(document.activeElement?.shadowRoot?.activeElement ?? document.activeElement);
      note(`show ${hold.fam}`);
      t.dispatchEvent(new CustomEvent('hold', {detail: {fam: hold.fam, mods: [...hold.mods], candidates: candidates({mods: hold.mods, inField})}}));
    }
    addEventListener('keydown', (e) => {
      if (!cfg.holdHints) return;
      const fam = famOf(e);
      if (hold.state !== 'idle') {
        if (fam && fam === hold.fam && e.repeat) return; // modifier auto-repeat (Windows)
        cancel(`key ${e.key === ' ' ? 'Space' : e.key}`);
        return;
      }
      if (!fam || e.repeat || e.isComposing) return;
      if (fam === 'Mod' && !cfg.holdMod) return;
      if (!loneMod(e, fam)) return note(`ignore ${fam} (other modifier held)`);
      if (buttons) return note(`ignore ${fam} (pointer button down)`);
      const o = editable(origin(e)) || editable(document.activeElement);
      if (fam === 'Alt' && o) return note('ignore Alt (typing: Option composes characters)');
      if (ui.layers.topModal && !ui.nook?.ownsLayer?.(ui.layers.topModal)) return note(`ignore ${fam} (dialog open)`);
      hold.state = 'armed'; hold.fam = fam; hold.travel = 0; hold.lastXY = null;
      note(`arm ${fam}`);
      hold.timer = setTimeout(show, cfg.holdDelay[fam]);
    }, true);
    addEventListener('keyup', (e) => {
      const fam = famOf(e) ?? (e.key === 'Alt' ? 'Alt' : null);
      if (!fam || fam !== hold.fam) return;
      if (hold.state === 'shown') { e.preventDefault(); cancel('released'); } // keeps Windows' menu bar from taking this Alt
      else cancel('tap: browser default kept');
    }, true);
    addEventListener('pointerdown', (e) => { buttons = e.buttons; if (hold.state !== 'idle') cancel('pointer down'); }, true);
    addEventListener('pointerup', (e) => { buttons = e.buttons; }, true);
    addEventListener('pointermove', (e) => {
      if (hold.state !== 'armed') return;
      if (hold.lastXY) hold.travel += Math.hypot(e.clientX - hold.lastXY[0], e.clientY - hold.lastXY[1]);
      hold.lastXY = [e.clientX, e.clientY];
      if (hold.travel > 8) cancel('pointer moving');
    }, true);
    addEventListener('wheel', () => { if (hold.state !== 'idle') cancel('wheel'); }, {capture: true, passive: true});
    addEventListener('blur', () => { buttons = 0; cancel('window blur'); });
    document.addEventListener('visibilitychange', () => cancel('hidden'));
    ui.keys.addEventListener('run', () => { if (hold.state !== 'idle') cancel('chord ran'); });

    /* ---------- sequence hints ---------- */
    let seqTimer = 0;
    ui.keys.addEventListener('pending', (e) => {
      clearTimeout(seqTimer);
      const d = e.detail;
      if (!cfg.sequenceHints) return;
      if (!d) { t.dispatchEvent(new CustomEvent('sequence', {detail: null})); return; }
      if (d.deadEnd) { t.dispatchEvent(new CustomEvent('sequence', {detail: {deadEnd: true, prefix: d.prefix}})); return; }
      seqTimer = setTimeout(() => { if (ui.keys.pending) t.dispatchEvent(new CustomEvent('sequence', {detail: {prefix: d.prefix, candidates: d.candidates.map((c) => ({...c, label: ui.commands.get(c.id)?.label ?? c.label, enabled: true}))}})); }, cfg.seqDelay);
    });
    const cancelSequence = () => ui.keys.cancel(); // real cancel; no synthetic key events (review bug 13)

    Object.defineProperty(t, 'hold', {get: () => ({state: hold.state, fam: hold.fam, log: [...hold.log]})});
    return Object.assign(t, {
      cfg, load, remap, candidates, cancelSequence,
      configure(o) { const hd = o.holdDelay; Object.assign(cfg, o); if (hd) cfg.holdDelay = {Alt: 450, Mod: 900, ...hd}; t.dispatchEvent(new Event('change')); },
      overrides: () => ({...overrides}),
      reserve(combo, reason) { extraReserved.set(combo, reason); return () => extraReserved.delete(combo); },
      /** validate = ui.keys.validate + composite-level reservations + Mac dead keys. */
      validate(id, keys) {
        const v = ui.keys.validate(id, keys);
        for (const k of [].concat(keys)) {
          for (const [combo, reason] of extraReserved) if (k.toLowerCase() === combo.toLowerCase()) v.problems.push({combo: k, reason: 'reserved', with: [], note: reason});
          if (IS_MAC && /^Alt\+[euin`]$/i.test(k)) v.problems.push({combo: k, reason: 'reserved', with: [], note: '⌥ + this key starts an accent on Mac'});
        }
        v.ok = !v.problems.some((p) => p.reason !== 'duplicate' && p.reason !== 'context');
        return v;
      },
    });
  }

  /* <x3ui-key-hints>: one passive overlay for BOTH held-modifier candidates and sequence candidates.
   * Placed through ui.anchors('hints'); nook provides that anchor when it is on. */
  const HINTS_CSS = `
  :host{position:fixed;inset:auto;margin:0;padding:0;border:0;background:none;overflow:visible;pointer-events:none}
  .card{padding:var(--x3-space-2) 0;min-inline-size:14rem;max-inline-size:min(26rem, calc(100vw - 16px));pointer-events:auto}
  .hd{display:flex;align-items:center;gap:.5rem;padding:0 var(--x3-space-3) var(--x3-space-2);font-size:var(--x3-text-sm);color:var(--x3-fg-muted)}
  .strip{display:flex;gap:var(--x3-space-1);padding:0 var(--x3-space-2) var(--x3-space-2)}
  .q{position:relative;display:grid;place-items:center;inline-size:2.75rem;block-size:2.75rem;border-radius:var(--x3-radius-3);background:var(--x3-surface-2)}
  .q[data-off]{opacity:.4}
  .q .b{position:absolute;inset-block-start:-.35rem;inset-inline-end:-.35rem;min-inline-size:1.15rem;block-size:1.15rem;border-radius:999px;background:var(--x3-accent);color:var(--x3-accent-ink);font:700 11px/1.15rem var(--x3-font-mono);text-align:center}
  ul{list-style:none;margin:0;padding:0;display:grid}
  li{display:flex;align-items:center;gap:var(--x3-space-2);padding:.3rem var(--x3-space-3);font-size:var(--x3-text-sm)}
  li[data-off]{opacity:.5}
  li .l{flex:1}
  .dead{padding:.3rem var(--x3-space-3);font-size:var(--x3-text-sm)}
  .chip{font-size:var(--x3-text-xs);padding:.05rem .4rem;margin-inline-start:.35rem;border-radius:999px;background:var(--x3-accent-soft);color:var(--x3-accent-soft-ink)}
  `;
  class X3KeyHints extends HTMLElement {
    #ui; #root; #sheet; #last = null;
    connectedCallback() {
      const ui = this.#ui = X3.install(this.ownerDocument); extend(ui);
      this.setAttribute('popover', 'manual'); this.dataset.x3Layer = 'none';
      this.setAttribute('aria-hidden', 'true'); // visual aid; the SR path is `?` (shortcut list) + aria-keyshortcuts
      if (!this.shadowRoot) { this.#root = this.attachShadow({mode: 'open'}); this.#sheet = new CSSStyleSheet(); this.#sheet.replaceSync(HINTS_CSS); this.#root.adoptedStyleSheets = [...sheets(ui), this.#sheet]; }
      ui.keymap.addEventListener('hold', this.#onHold);
      ui.keymap.addEventListener('sequence', this.#onSeq);
    }
    disconnectedCallback() { this.#ui.keymap.removeEventListener('hold', this.#onHold); this.#ui.keymap.removeEventListener('sequence', this.#onSeq); }
    #T = (s) => this.#ui.i18n.t(s, 'x3ui.keymap', this);
    #onHold = (e) => {
      const d = e.detail;
      if (!d) return this.hide();
      const T = this.#T;
      const quick = d.candidates.filter((c) => c.quick).sort((a, b) => a.key.localeCompare(b.key));
      const rest = d.candidates.filter((c) => !c.quick);
      const nook = this.#ui.nook?.isConnected ? this.#ui.nook : null; // a removed frame never renders badges (review bug 16)
      const custom = nook?.renderHoldHints?.(d, quick);
      const modName = IS_MAC ? (d.fam === 'Alt' ? '⌥' : '⌘') : T(d.fam === 'Alt' ? 'Alt' : 'Ctrl');
      this.#show(h('div', {class: 'card'},
        h('div', {class: 'hd'}, h('kbd', {}, modName), d.fam === 'Alt' && custom ? T('held: quick items and shortcuts') : T('held: shortcuts here')),
        custom || null,
        rest.length ? h('ul', {}, rest.slice(0, 12).map((c) => h('li', {}, h('span', {class: 'l'}, c.label, ...(c.whenLabels || []).filter((l) => !/^Not/.test(l)).map((l) => h('span', {class: 'chip'}, l))), h('kbd', {}, c.keys)))) : (!custom ? h('div', {class: 'dead muted'}, T('No shortcuts with this key here')) : null)), d.fam === 'Alt' && custom ? 'row' : 'column', d);
    };
    #onSeq = (e) => {
      const d = e.detail, T = this.#T;
      if (!d) return this.hide();
      if (d.deadEnd) {
        this.#show(h('div', {class: 'card'}, h('div', {class: 'dead'}, h('kbd', {}, d.prefix.toUpperCase()), ' ', T('then that key isn’t a shortcut'))), 'column', d);
        clearTimeout(this._deadT); this._deadT = setTimeout(() => this.hide(), 1400);
        return;
      }
      this.#show(h('div', {class: 'card'}, h('div', {class: 'hd'}, h('kbd', {}, d.prefix.toUpperCase()), T('then…'), h('span', {class: 'subtle'}, T('Esc cancels'))),
        h('ul', {}, d.candidates.map((c) => h('li', {}, h('kbd', {}, c.next.toUpperCase()), h('span', {class: 'l'}, c.label))))), 'column', d);
    };
    #show(content, shape, detail) {
      this.#root.replaceChildren(content);
      if (!this.matches(':popover-open')) this.showPopover();
      this.dataset.shape = shape;
      const r = this.#ui.anchors.place(this, 'hints', {shape});
      this.dispatchEvent(new CustomEvent('x3ui-hints', {detail: {shape, anchor: r.id, ...detail}}));
    }
    hide() { if (this.matches(':popover-open')) this.hidePopover(); }
  }

  /* <x3ui-keymap-editor>: grouped list of every binding with its CONTEXT chips; record, validate, swap, reset. */
  const KME_CSS = `
  :host{display:block}
  .grp{margin-block-end:var(--x3-space-4)}
  .grp h3{padding:var(--x3-space-2) 0}
  .row{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:var(--x3-space-2);align-items:center;padding:.35rem 0;border-block-end:1px solid var(--x3-line)}
  .keys{display:flex;gap:.3rem;flex-wrap:wrap;justify-content:flex-end}
  .chip{display:inline-flex;gap:.25rem;align-items:center}
  .ctx{display:inline-block;font-size:var(--x3-text-xs);padding:.05rem .45rem;margin-inline-start:.35rem;border-radius:999px;background:var(--x3-surface-2);color:var(--x3-fg-muted);vertical-align:middle}
  .ctx.live{background:var(--x3-accent-soft);color:var(--x3-accent-soft-ink)}
  .dot{inline-size:.4rem;block-size:.4rem;border-radius:50%;background:var(--x3-accent);display:inline-block;margin-inline-start:.35rem;vertical-align:middle}
  button.rec{font-size:var(--x3-text-sm);padding:.25rem .55rem;border-radius:var(--x3-radius-2);box-shadow:inset 0 0 0 1px var(--x3-line-strong)}
  button.rec[aria-pressed=true]{background:var(--x3-accent);color:var(--x3-accent-ink);box-shadow:none}
  .msg{grid-column:1/-1;font-size:var(--x3-text-sm);padding:.4rem .6rem;border-radius:var(--x3-radius-2);background:var(--x3-warning-soft);color:var(--x3-warning-text);display:flex;gap:.5rem;align-items:center;flex-wrap:wrap}
  .msg.info{background:var(--x3-surface-2);color:var(--x3-fg-muted)}
  .msg button{font-size:var(--x3-text-sm);font-weight:var(--x3-weight-strong);text-decoration:underline}
  .filter{inline-size:100%;margin-block-end:var(--x3-space-3)}
  `;
  class X3KeymapEditor extends HTMLElement {
    #ui; #root; #rec = null; #msg = {};
    connectedCallback() {
      const ui = this.#ui = X3.install(this.ownerDocument); extend(ui);
      if (!this.#root) { this.#root = this.attachShadow({mode: 'open'}); const s = new CSSStyleSheet(); s.replaceSync(KME_CSS); this.#root.adoptedStyleSheets = [...sheets(ui), s]; }
      ui.keys.addEventListener('change', this.render); ui.keymap.addEventListener('change', this.render); ui.i18n.addEventListener('change', this.render);
      ui.context.addEventListener('change', this.#live);
      this.render();
    }
    disconnectedCallback() { this.#ui.keys.removeEventListener('change', this.render); this.#ui.keymap.removeEventListener('change', this.render); this.#ui.i18n.removeEventListener('change', this.render); this.#ui.context.removeEventListener('change', this.#live); }
    /** Context changes only flip which chips are live: update in place (no re-render, focus kept). */
    #live = () => { for (const c of this.#root.querySelectorAll('.ctx[data-term]')) c.classList.toggle('live', this.#ui.context.matches([c.dataset.term])); };
    #T = (s) => this.#ui.i18n.t(s, 'x3ui.keymap', this);
    render = () => {
      if (this.#rec || this.#root.activeElement?.classList.contains('rec')) { if (this.#rec) return; }
      const ui = this.#ui, ov = ui.keymap.overrides(), T = this.#T;
      const groups = new Map();
      for (const b of ui.keys.list()) { if (/^quick\.\d$/.test(b.id)) continue; (groups.get(b.group) ?? groups.set(b.group, []).get(b.group)).push(b); }
      const prevFilter = this.#root.querySelector('.filter');
      const filter = prevFilter?.value ?? '';
      const hadFocus = this.#root.activeElement === prevFilter;
      const f = h('input', {class: 'filter', type: 'search', placeholder: T('Filter shortcuts'), 'aria-label': T('Filter shortcuts'), value: filter});
      f.addEventListener('input', () => { const pos = f.selectionStart; this.render(); const nf = this.#root.querySelector('.filter'); nf.focus(); nf.setSelectionRange(pos, pos); });
      const body = [...groups].map(([g, list]) => {
        const rows = list.filter((b) => !filter || fold(b.label).includes(fold(filter)) || b.whenLabels.some((l) => fold(l).includes(fold(filter))));
        if (!rows.length) return null;
        return h('section', {class: 'grp'}, h('h3', {class: 'caps'}, g), rows.map((b) => {
          const custom = b.id in ov;
          const terms = typeof b.when === 'function' ? ['?'] : ui.context.terms(b.when);
          return h('div', {class: 'row', 'data-id': b.id},
            h('span', {}, b.label, custom ? h('span', {class: 'dot', title: T('Customised')}) : null,
              ...b.whenLabels.map((l, i) => h('span', {class: `ctx${terms[i] !== '?' && ui.context.matches([terms[i]]) ? ' live' : ''}`, 'data-term': terms[i] !== '?' ? terms[i] : null, title: T('Only when')}, l))),
            h('span', {class: 'keys'}, b.keys.length ? b.keys.map((k) => h('span', {class: 'chip'}, ...ui.keys.format(k, {t: (w) => String(T(w))}).split(` ${T('then')} `).map((p) => h('kbd', {}, p)))) : h('span', {class: 'subtle'}, T('none'))),
            h('span', {class: 'chip'},
              h('button', {type: 'button', class: 'rec', 'aria-pressed': 'false', 'aria-label': `${T('Record shortcut for')} ${b.label}`, onclick: (e) => this.#record(b, e.currentTarget)}, T('Record')),
              custom ? h('button', {type: 'button', class: 'rec', 'aria-label': `${T('Reset')} ${b.label}`, onclick: () => { ui.keymap.remap(b.id, null); }}, T('Reset')) : null),
            this.#msg[b.id] || null);
        }));
      });
      this.#root.replaceChildren(f, ...body.filter(Boolean), h('p', {class: 'muted', style: 'font-size:var(--x3-text-sm)'}, T('Modified chords save at once. A plain key waits 0.9 s for a second key (a sequence). Esc cancels, Backspace clears. Tags show where a shortcut applies; the same key may mean different things in different places.')));
      if (hadFocus) this.#root.querySelector('.filter').focus();
    };
    #record(b, btn) {
      const ui = this.#ui, T = this.#T;
      this.#msg = {};
      btn.setAttribute('aria-pressed', 'true'); btn.textContent = T('Press keys…');
      this.#rec = {b, chords: [], timer: 0};
      const finish = (keys) => {
        removeEventListener('keydown', onKey, true);
        clearTimeout(this.#rec?.timer);
        this.#rec = null;
        if (keys === undefined) return this.render();
        const v = ui.keymap.validate(b.id, keys);
        const blocking = v.problems.filter((p) => p.reason !== 'duplicate' && p.reason !== 'context');
        if (blocking.length) {
          const p = blocking[0];
          this.#msg[b.id] = h('div', {class: 'msg', role: 'alert'}, `${keys.join(', ')}: ${p.reason === 'reserved' ? (p.note || T('reserved by the browser or system')) : p.reason === 'prefix' ? `${T('starts or is the start of')} ${p.with.join(', ')}` : T('not a valid shortcut')}`);
          return this.render();
        }
        const dup = v.problems.find((p) => p.reason === 'duplicate');
        if (dup) {
          const other = ui.keys.list().find((x) => x.id === dup.with[0]);
          this.#msg[b.id] = h('div', {class: 'msg', role: 'alert'}, `${keys.join(', ')} ${T('is used by')} “${other?.label ?? dup.with[0]}”.`,
            h('button', {type: 'button', onclick: () => { ui.keymap.remap(other.id, other.keys.filter((k) => !keys.includes(k))); ui.keymap.remap(b.id, keys); this.#msg = {}; this.render(); }}, T('Use here, unassign there')),
            h('button', {type: 'button', onclick: () => { ui.keymap.remap(other.id, b.keys); ui.keymap.remap(b.id, keys); this.#msg = {}; this.render(); }}, T('Swap')),
            h('button', {type: 'button', onclick: () => { this.#msg = {}; this.render(); }}, T('Cancel')));
          return this.render();
        }
        const ctx = v.problems.find((p) => p.reason === 'context');
        ui.keymap.remap(b.id, keys);
        if (ctx) { this.#msg[b.id] = h('div', {class: 'msg info', role: 'status'}, `${keys.join(', ')} ${T('also does')} “${ctx.with.map((id) => ui.keys.list().find((x) => x.id === id)?.label ?? id).join('”, “')}” ${T('elsewhere; the most specific context wins.')}`); this.render(); }
      };
      const onKey = (e) => {
        if (MODS.includes(e.key)) return;
        e.preventDefault(); e.stopImmediatePropagation();
        if (e.key === 'Escape') return finish(undefined);
        if (e.key === 'Backspace' && !this.#rec.chords.length) return finish([]);
        const c = ui.keys.identify(e); // ONE key-identity rule: what you record is what fires (AZERTY, QWERTZ, Mac ⌥)
        const modified = /\b(Mod|Alt|Ctrl|Meta)\+/.test(c);
        this.#rec.chords.push(c);
        clearTimeout(this.#rec.timer);
        if (modified && this.#rec.chords.length === 1) return finish([c]);
        if (this.#rec.chords.length >= 2) return finish([this.#rec.chords.join(' ')]);
        btn.textContent = `${c} …`;
        this.#rec.timer = setTimeout(() => finish([this.#rec.chords.join(' ')]), 900);
      };
      addEventListener('keydown', onKey, true);
    }
  }

  /* ================================================================== *
   * 6. Nook: <x3ui-nook-frame>, <x3ui-nook-dock>  (§B4, §C, §D, §E, §G)
   * ================================================================== */
  const NOOK_CSS = `
  :host{display:contents}
  .handle{position:fixed;z-index:var(--x3-z-chrome, 30);inline-size:2.75rem;block-size:2.75rem;border-radius:50%;display:grid;place-items:center;
    background:var(--x3-surface-float);color:var(--x3-fg);box-shadow:var(--x3-elevation-float),0 0 0 1px var(--x3-line);touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;
    inset-block-end:calc(16px + var(--x3-inset-bottom, 0px) + var(--x3-app-inset-bottom, 0px));transition:opacity var(--x3-duration-3), translate var(--x3-duration-3) var(--x3-ease-standard)}
  .handle::before{content:'';position:absolute;inset:-8px;border-radius:50%}
  :host([side=end]) .handle{inset-inline-end:calc(26px + var(--x3-inset-right, 0px))}
  :host([side=start]) .handle{inset-inline-start:calc(26px + var(--x3-inset-left, 0px))}
  .handle[data-idle]{opacity:.45}
  .handle x3ui-icon{--x3-icon-size:1.35rem}
  .strip{position:fixed;inset:auto;margin:0;padding:var(--x3-space-2);border:0;display:flex;gap:var(--x3-space-1);overflow:visible;background:var(--x3-surface-float);border-radius:var(--x3-radius-float);box-shadow:var(--x3-elevation-float),0 0 0 1px var(--x3-line)}
  .strip:not(:popover-open){display:none}
  .slot{position:relative;display:grid;place-items:center;inline-size:3.25rem;block-size:3.25rem;border-radius:var(--x3-radius-3);color:var(--x3-fg)}
  .slot[data-hot]{background:var(--x3-accent);color:var(--x3-accent-ink);scale:1.08}
  .slot[data-off]{opacity:.38}
  .slot[data-on]::after{content:'';position:absolute;inset-block-end:.3rem;inline-size:.3rem;block-size:.3rem;border-radius:50%;background:currentColor}
  .slot .b{position:absolute;inset-block-start:-.3rem;inset-inline-end:-.3rem;min-inline-size:1.2rem;block-size:1.2rem;border-radius:999px;background:var(--x3-accent);color:var(--x3-accent-ink);font:700 11px/1.2rem var(--x3-font-mono);text-align:center}
  .cap{position:absolute;inset-block-end:calc(100% + 6px);inset-inline-start:50%;translate:-50% 0;white-space:nowrap;font-size:var(--x3-text-sm);padding:.2rem .5rem;border-radius:var(--x3-radius-2);background:var(--x3-surface-inverse);color:var(--x3-fg-inverse)}
  .expand{position:fixed;inset:auto;margin:0;border:0;padding:var(--x3-space-2);display:grid;gap:var(--x3-space-1);background:var(--x3-surface-float);border-radius:var(--x3-radius-float);box-shadow:var(--x3-elevation-float),0 0 0 1px var(--x3-line);min-inline-size:12rem}
  .expand:not(:popover-open){display:none}
  .expand button{display:flex;align-items:center;gap:.5rem;padding:.6rem .75rem;border-radius:var(--x3-radius-2);text-align:start}
  .expand button[aria-pressed=true]{background:var(--x3-accent-soft);color:var(--x3-accent-soft-ink)}
  .expand input[type=range]{inline-size:100%}
  .menu{position:fixed;inset:auto;margin:0;padding:0;border:0;background:none;overflow:visible;inline-size:min(26rem, calc(100vw - 16px))}
  .menu:not(:popover-open){display:none}
  .menu .wrap{display:flex;flex-direction:column;max-block-size:min(34rem, 80dvh);background:var(--x3-surface-float);border-radius:var(--x3-radius-float);box-shadow:var(--x3-elevation-modal),0 0 0 1px var(--x3-line);overflow:hidden}
  .menu .mhd{display:flex;align-items:center;gap:.5rem;padding:var(--x3-space-2) var(--x3-space-3);border-block-end:1px solid var(--x3-line);font-size:var(--x3-text-sm);color:var(--x3-fg-muted)}
  .menu .mhd button{margin-inline-start:auto}
  .menu .pick{display:flex;flex-direction:column;min-block-size:0;flex:1}
  .menu .quickrow{display:flex;gap:var(--x3-space-1);padding:var(--x3-space-2) var(--x3-space-3);border-block-end:1px solid var(--x3-line)}
  .menu .quickrow button{display:grid;place-items:center;inline-size:2.75rem;block-size:2.75rem;border-radius:var(--x3-radius-3);background:var(--x3-surface-2)}
  .menu .quickrow button[aria-disabled=true]{opacity:.4}
  .prefs{display:grid;gap:var(--x3-space-3);padding:var(--x3-space-3) var(--x3-space-4) var(--x3-space-4)}
  .prefs fieldset{border:0;padding:0;margin:0;display:grid;gap:.35rem}
  .prefs legend{padding:0;margin-block-end:.3rem}
  .seg{display:flex;flex-wrap:wrap;gap:.25rem}
  .seg button{font-size:var(--x3-text-sm);padding:.35rem .65rem;border-radius:999px;box-shadow:inset 0 0 0 1px var(--x3-line-strong)}
  .seg button[aria-pressed=true]{background:var(--x3-accent);color:var(--x3-accent-ink);box-shadow:none}
  .prefs .note{font-size:var(--x3-text-xs);color:var(--x3-fg-muted)}
  @media (pointer: coarse){
    .menu{inset-inline:0 !important;inset-block-end:0 !important;inset-block-start:auto !important;inline-size:100%}
    .menu .wrap{border-end-start-radius:0;border-end-end-radius:0;max-block-size:85dvh;padding-block-end:var(--x3-inset-bottom, 0px)}
  }
  `;
  const DOCK_CSS = `
  :host{display:contents}
  .cell{display:grid;place-items:center;gap:2px;inline-size:100%;block-size:100%;min-block-size:3rem;touch-action:none;user-select:none;-webkit-user-select:none;font-size:var(--x3-text-xs);color:inherit}
  .cell x3ui-icon{--x3-icon-size:1.35rem}
  `;
  const PREF_KEY = 'x3ui:v1:shared:nook';
  function createNookPrefs(frame) {
    const shared = () => store.get(PREF_KEY, {});
    const appKey = () => `x3ui:v1:app:${frame.app}:nook`;
    return {
      get() {
        const s = shared(), a = store.get(appKey(), {});
        return {
          enabled: a.enabled ?? (frame.getAttribute('default') !== 'off'),
          handle: a.handle ?? s.handle ?? 'auto',
          side: s.side ?? frame.getAttribute('side') ?? 'end',
          expand: s.expand ?? 'slide-up',
          holdHints: s.holdHints ?? true,
          holdMod: s.holdMod ?? !IS_MAC,
        };
      },
      set(p) {
        const s = shared(), a = store.get(appKey(), {});
        if ('enabled' in p) a.enabled = p.enabled;      // per app: some apps default nook off
        if ('handle' in p) { a.handle = p.handle; }      // per app (dock spots differ per app)
        for (const k of ['side', 'expand', 'holdHints', 'holdMod']) if (k in p) s[k] = p[k]; // shared across 3sln apps on this origin
        store.set(PREF_KEY, s); store.set(appKey(), a);
      },
    };
  }

  class X3NookFrame extends HTMLElement {
    static observedAttributes = ['default', 'side', 'app'];
    #ui; #root; #internals; #offs = []; #docks = new Set(); #prefs;
    constructor() { super(); this.#internals = this.attachInternals?.(); }
    get app() { return this.getAttribute('app') || this.#ui?.appId || 'app'; }
    get prefs() { return this.#prefs.get(); }
    connectedCallback() {
      const ui = this.#ui = X3.install(this.ownerDocument); extend(ui, {app: this.getAttribute('app')});
      ui.nook = this; this.#prefs = createNookPrefs(this);
      if (!this.#root) {
        this.#root = this.attachShadow({mode: 'open'});
        const s = new CSSStyleSheet(); s.replaceSync(NOOK_CSS);
        this.#root.adoptedStyleSheets = [...sheets(ui), s];
        this.#build();
      }
      ui.nook = this;
      // Default surfaces: created only when their parts have content (§B4).
      this.#ensureSurfaces();
      const T = this.T;
      this.#offs.push(ui.commands.register([
        {name: 'nook.enabled', kind: 'toggle', label: () => T('Nook'), description: () => T('Show the nook instead of the full toolbar'), icon: 'nook', group: 'Nook', inLayer: true, value: () => this.prefs.enabled, run: (v) => this.setPref({enabled: v})},
        {name: 'nook.menu', label: () => T('Nook menu'), icon: 'nook', group: 'Nook', keys: ['Alt+M'], listed: false, when: () => this.prefs.enabled, run: () => this.open('menu')},
        {name: 'nook.options', label: () => T('Nook options'), icon: 'settings', group: 'Nook', keys: ['Alt+Comma'], run: () => this.open('options')}, // ⌥, works on Mac now (one key-identity rule)
        {name: 'keys.show', label: () => T('Keyboard shortcuts'), icon: 'keyboard', group: 'Nook', keys: ['?'], run: () => this.open('keys')},
      ]));
      for (let i = 1; i <= 9; i++) {
        this.#offs.push(ui.commands.register({name: `quick.${i}`, label: () => this.quick()[i - 1]?.label ?? `${T('Quick item')} ${i}`, icon: () => this.quick()[i - 1]?.icon, group: 'Nook', listed: false, keys: [`Alt+${i}`],
          when: () => this.prefs.enabled && !!this.quick()[i - 1], unavailable: () => T('no quick item there'),
          run: () => this.runQuick(i - 1, 'alt-digit')}));
        this.#offs.push(ui.keymap.reserve(`Alt+${i}`, `picks nook quick item ${i}${IS_LINUX ? ' (and switches tabs in some Linux browsers)' : ''}`));
      }
      const anchorEl = () => (this.#handleMode() === 'docked' ? [...this.#docks].find((d) => d.isConnected && d.offered()) : this.#handle);
      this.#offs.push(ui.anchors.provide('hints', {id: 'nook', priority: 10, element: anchorEl, when: () => this.prefs.enabled && this.isConnected, rect: () => this.#anchorRect(), placement: {row: this.prefs.side === 'end' ? 'top-end' : 'top-start', column: this.prefs.side === 'end' ? 'top-end' : 'top-start'}, offset: 10}));
      this.#offs.push(ui.anchors.provide('status', {id: 'nook', priority: 10, element: anchorEl, when: () => this.prefs.enabled && this.isConnected && !this.#suspended && matchMedia('(max-width: 40rem)').matches, rect: () => this.#anchorRect(), placement: {column: this.prefs.side === 'end' ? 'top-end' : 'top-start'}, offset: 12}));
      ui.commands.addEventListener('change', this.#onChange);
      ui.commands.addEventListener('registry', this.#onChange);
      ui.layers.addEventListener?.('change', this.#onLayers);
      ui.i18n.addEventListener('change', this.#onI18n);
      addEventListener('resize', this.#apply);
      addEventListener('pointermove', this.#onPointer, {passive: true});
      this.#apply(); this.#onLayers();
    }
    /** Lifecycle (review bug 16): a removed frame unregisters everything and stops being ui.nook. */
    disconnectedCallback() {
      this.#abortGestures(); this.#closeStrip();
      if (this.#menu?.matches(':popover-open')) this.#menu.hidePopover();
      this.#offs.forEach((f) => f()); this.#offs = [];
      const ui = this.#ui;
      ui.commands.removeEventListener('change', this.#onChange); ui.commands.removeEventListener('registry', this.#onChange);
      ui.layers.removeEventListener?.('change', this.#onLayers); ui.i18n.removeEventListener('change', this.#onI18n);
      removeEventListener('resize', this.#apply); removeEventListener('pointermove', this.#onPointer);
      if (ui.nook === this) ui.nook = null;
      document.documentElement.style.setProperty('--x3-overlay-inset-bottom', '0px');
      ui.anchors.changed();
    }
    T = (s) => this.#ui.i18n.t(s, 'x3ui.nook', this);
    #onI18n = () => { this.#handle.setAttribute('aria-label', this.T('Nook')); this.#strip.setAttribute('aria-label', this.T('Quick items')); if (this.#view && this.#view !== 'menu') this.open(this.#view); };
    #gestures = new Set(); #suspended = false;
    #abortGestures() { for (const g of this.#gestures) g.abort?.(); }
    #onPointer = (e) => {
      if (!matchMedia('(pointer: fine)').matches || this.#handle.hidden) return;
      const r = this.#handle.getBoundingClientRect();
      this.#handle.toggleAttribute('data-idle', Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2)) >= 160);
    };
    attributeChangedCallback(n, a, b) { if (this.#root && a !== b) this.#apply(); }
    ownsLayer(l) { return this.#root.contains(l.el) || l.el === this; }
    setPref(p) { this.#prefs.set(p); this.#apply(); this.#ui.commands.changed(); this.dispatchEvent(new CustomEvent('x3ui-nook-change', {bubbles: true, detail: this.prefs})); }
    _registerDock(d) { this.#docks.add(d); this.#apply(); return () => { this.#docks.delete(d); this.#apply(); }; }
    #ensureSurfaces() {
      const ui = this.#ui, doc = this.ownerDocument;
      const has = (tag) => doc.querySelector(tag);
      if (!has('x3ui-key-hints')) doc.body.append(h('x3ui-key-hints'));
      this._search = has('x3ui-search');
      this._palette = has('x3ui-command-palette');
    }
    /* mode resolution: the user pref, constrained by what the app offers and the input */
    #handleMode() {
      const p = this.prefs; const dock = [...this.#docks].find((d) => d.isConnected && d.offered());
      if (p.handle === 'docked') return dock ? 'docked' : 'floating';
      if (p.handle === 'floating') return 'floating';
      return dock ? 'docked' : 'floating'; // auto
    }
    get mode() { return this.prefs.enabled ? this.#handleMode() : 'off'; }
    #lastMode = null;
    #apply = () => {
      if (!this.#root) return;
      const p = this.prefs, mode = this.mode;
      if (this.#lastMode && mode !== this.#lastMode) { this.#abortGestures(); this.#closeStrip(); } // off/rotated mid-swipe: nothing runs on release (review bug 17)
      this.#lastMode = mode;
      if (this.getAttribute('side') !== p.side) this.setAttribute('side', p.side);
      const st = this.#internals?.states;
      if (st) for (const s of ['on', 'off', 'docked', 'floating']) { try { st.delete(s); } catch {} }
      try { st?.add(p.enabled ? 'on' : 'off'); if (p.enabled) st?.add(mode); } catch {} // styling hook: :state() only (no data-mode)
      this.#handle.hidden = mode !== 'floating';
      this.#ui.keymap.configure({holdHints: p.holdHints, ...(p.holdMod != null ? {holdMod: p.holdMod} : {})});
      for (const d of this.#docks) d._render(mode === 'docked' && d === [...this.#docks].find((x) => x.isConnected && x.offered()));
      document.documentElement.style.setProperty('--x3-overlay-inset-bottom', mode === 'floating' ? '72px' : '0px');
      this.#ui.anchors.changed();
    };
    #onChange = () => { if (this.#strip.matches(':popover-open')) this.#refreshStrip(); this.#paintQuickRow(); };
    #onLayers = () => {
      const top = this.#ui.layers.topModal;
      const susp = !!top && !this.ownsLayer(top) && !this.#ui.layers.isSurface(top.el) && !this.#ui.commands.scopes().some((s) => s.layer && (s.layer === top.el || top.el.contains?.(s.layer)));
      if (susp && !this.#suspended) { this.#abortGestures(); this.#closeStrip(); if (this.#menu.matches(':popover-open')) this.#menu.hidePopover(); }
      this.#suspended = susp;
      this.#handle.style.visibility = susp ? 'hidden' : '';
      this.toggleAttribute('inert', false);
      this.#ui.anchors.changed();
    };
    #anchorRect() {
      const mode = this.#handleMode();
      const el = mode === 'docked' ? [...this.#docks].find((d) => d.isConnected && d.offered())?.cellRect() : mode === 'floating' ? this.#handle.getBoundingClientRect() : null;
      if (el && (el.width || el.height)) return {x: el.left ?? el.x, y: el.top ?? el.y, width: el.width, height: el.height};
      const vw = innerWidth, vh = innerHeight; // fallback: the corner where the handle would be
      return this.prefs.side === 'end' ? {x: vw - 50, y: vh - 60, width: 44, height: 44} : {x: 6, y: vh - 60, width: 44, height: 44};
    }
    /** Quick items (review D): EXPLICIT `quick: number|true` only (priority is list order, nothing else).
     *  A scope registered with {takeover:true} replaces the strip while it lives. Unavailable items keep
     *  their slot, dimmed (stable positions for blind flicks and Alt+N). */
    quick() {
      const all = this.#ui.commands.list({names: (n) => !n.startsWith('quick.') && !n.startsWith('nook.')}).filter((s) => s.icon && s.quick !== false && s.quick != null);
      const take = all.filter((s) => s.takeover);
      const pool = take.length ? take : all;
      const cap = matchMedia('(pointer: coarse)').matches ? Math.max(4, Math.min(6, Math.floor((innerWidth - 60) / 60))) : 9;
      const rank = (s) => (s.quick === true ? 1e6 : s.quick);
      return pool.sort((a, b) => rank(b) - rank(a) || a.order - b.order).slice(0, cap);
    }
    async runQuick(i, source = 'strip') {
      if (!this.prefs.enabled || !this.isConnected || this.#suspended) return; // re-checked at release time
      const s = this.quick()[i]; if (!s) return;
      if (!s.enabled) { this.#ui.toastAt(`${s.label}: ${s.unavailable}`); return; }
      if (s.kind === 'choice' && s.options.length === 2) {
        const next = s.options.find((o) => String(o.value) !== String(s.value)); return this.#ui.commands.invoke(s.name, next.value, {source});
      }
      if (s.kind === 'choice' || s.kind === 'range') return this.#expand(s, i);
      return this.#ui.commands.invoke(s.name, undefined, {source});
    }
    /* ---------- build ---------- */
    #handle; #strip; #menu; #expandEl; #pick; #view = null;
    #build() {
      const R = this.#root;
      this.#handle = h('button', {class: 'handle', type: 'button', 'aria-label': 'Nook', 'aria-haspopup': 'dialog', part: 'handle'}, icon('nook'));
      this.#strip = h('div', {class: 'strip', popover: 'manual', role: 'toolbar', 'aria-label': 'Quick items'});
      this.#expandEl = h('div', {class: 'expand', popover: 'manual'});
      this.#menu = h('div', {class: 'menu', popover: 'auto', role: 'dialog', 'aria-label': 'Nook'});
      R.append(h('slot'), this.#handle, this.#strip, this.#expandEl, this.#menu);
      this.#menu.addEventListener('toggle', (e) => { if (e.newState === 'closed') { this.#ui.layers.remove(this.#menu); this.#view = null; } });
      this.#wireHandle(this.#handle);
    }
    /** Gestures shared by the floating handle and docked cells. */
    _wire(el) { this.#wireHandle(el); }
    #wireHandle(el) {
      let g = null;
      el.addEventListener('contextmenu', (e) => { e.preventDefault(); this.open('options', el); });
      el.addEventListener('keydown', (e) => { if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) { e.preventDefault(); this.open('options', el); } });
      // Rule A: only gestures that START on the handle. Rule B: claimed at the 16 px lock,
      // after which nothing underneath sees moves, taps or scrolls (ui.gesture).
      const off = this.#ui.gesture.drag(el, {
        threshold: 16, axis: 'both', below: () => [this.#strip, this.#expandEl],
        onDown: (e, gg) => {
          g = gg; Object.assign(g, {t: performance.now(), mode: null, hot: -1, dwell: 0, el, pointerType: e.pointerType, held: false});
          g.holdT = setTimeout(() => { if (g && !g.mode) { g.held = true; navigator.vibrate?.(12); } }, 480);
        },
        onStart: (e) => {
          clearTimeout(g.holdT);
          const dx = e.clientX - g.x, dy = e.clientY - g.y;
          const angle = Math.atan2(Math.abs(dy), Math.abs(dx)) * 180 / Math.PI;
          if (angle < 35 && this.quick().length) { g.mode = 'strip'; this.#openStrip({x: g.x, y: g.y}, false); }
          else if (dy < 0 || angle >= 35) { g.mode = 'menu'; }
          else return false;
        },
        onMove: (e) => {
          if (g.mode === 'menu' && !g.menuOpened) { g.menuOpened = true; this.open('menu', el); }
          if (g.mode === 'strip') this.#trackStrip(g, e);
        },
        onEnd: () => {
          const was = g; g = null;
          if (was.mode === 'strip') {
            if (was.expanded) { this.#commitExpand(was); return; }
            const i = was.hot; this.#closeStrip();
            if (i >= 0) this.runQuick(i, 'strip');
          }
        },
        onTap: () => {
          clearTimeout(g?.holdT);
          const was = g; g = null;
          if (was.held && was.pointerType !== 'mouse') this.open('options', el);
          else this.open(this.#menu.matches(':popover-open') ? null : 'menu', el);
        },
        onCancel: () => { clearTimeout(g?.holdT); g = null; this.#closeStrip(); },
      });
      this.#gestures.add(off);
      el.addEventListener('click', (e) => { if (e.detail === 0) this.open('menu', el); }); // keyboard activation
    }
    #openStrip(at, badges) {
      this.#paintStrip(badges);
      if (!this.#strip.matches(':popover-open')) this.#strip.showPopover();
      if (at) { // mobile: above the finger, extending inward
        const w = this.#strip.offsetWidth, side = this.prefs.side;
        const x = side === 'end' ? at.x - w + 30 : at.x - 30;
        this.#strip.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, x))}px`;
        this.#strip.style.top = `${Math.max(8, at.y - 92 - this.#strip.offsetHeight)}px`;
        this.#strip.dataset.side = side;
      }
    }
    #closeStrip() { if (this.#strip.matches(':popover-open')) this.#strip.hidePopover(); if (this.#expandEl.matches(':popover-open')) this.#expandEl.hidePopover(); }
    #paintStrip(badges = false) {
      const q = this.quick();
      const items = this.prefs.side === 'end' && !badges ? [...q.entries()].reverse() : [...q.entries()];
      this.#strip.replaceChildren(...items.map(([i, s]) => h('button', {class: 'slot', type: 'button', tabindex: '-1', 'data-i': i, 'aria-label': s.label, 'data-off': s.enabled ? null : '', 'data-on': s.checked ? '' : null}, icon(s.icon), badges ? h('span', {class: 'b'}, String(i + 1)) : null)));
    }
    /** Repaint slot state in place (no rebuild: a tick never resets the hot slot). */
    #refreshStrip() {
      const q = this.quick();
      for (const b of this.#strip.querySelectorAll('.slot')) { const s = q[Number(b.dataset.i)]; if (!s) continue; b.toggleAttribute('data-off', !s.enabled); b.toggleAttribute('data-on', !!s.checked); b.setAttribute('aria-label', s.label); }
    }
    #trackStrip(g, e) {
      const slots = [...this.#strip.querySelectorAll('.slot')];
      if (g.expanded) { this.#trackExpand(g, e); return; }
      let hot = -1;
      for (const s of slots) { const r = s.getBoundingClientRect(); if (e.clientX >= r.left - 3 && e.clientX <= r.right + 3) hot = Number(s.dataset.i); }
      const back = Math.hypot(e.clientX - g.x, e.clientY - g.y) < 26;
      if (back) hot = -1;
      if (hot !== g.hot) { g.hot = hot; g.dwell = performance.now(); g.lineY = e.clientY; navigator.vibrate?.(5); }
      for (const s of slots) {
        const on = Number(s.dataset.i) === hot;
        s.toggleAttribute('data-hot', on);
        s.querySelector('.cap')?.remove();
        if (on) s.append(h('span', {class: 'cap'}, this.quick()[hot]?.label ?? ''));
      }
      // Open question (maintainer): slide-up-to-expand vs tap-to-expand. Both supported; pref `expand`.
      const s = this.quick()[hot];
      if (this.prefs.expand === 'slide-up' && s && (s.kind === 'choice' || s.kind === 'range') && s.enabled
          && performance.now() - g.dwell >= 150 && g.lineY - e.clientY > 60) {
        g.expanded = s; g.expandY = e.clientY; g.expandX = e.clientX; g.startValue = s.value;
        this.#expand(s, hot, true); navigator.vibrate?.(12);
      }
    }
    #expand(s, i, gesture = false) {
      const ex = this.#expandEl;
      const slot = this.#strip.querySelector(`.slot[data-i="${i}"]`);
      if (s.kind === 'choice') {
        ex.replaceChildren(h('div', {class: 'caps', style: 'padding:.25rem .5rem'}, s.label), ...s.options.map((o) => h('button', {type: 'button', 'data-v': String(o.value), 'aria-pressed': String(String(o.value) === String(s.value)), onclick: () => { this.#ui.commands.invoke(s.name, o.value, {source: 'strip'}); this.#closeStrip(); }}, o.icon ? icon(o.icon) : null, o.label)));
      } else {
        const fmt = (v) => (s.format ? s.format(v) : v);
        const out = h('output', {}, fmt(s.value));
        const r = h('input', {type: 'range', min: s.min, max: s.max, step: s.step || 1, value: s.value, 'aria-label': s.label});
        r.addEventListener('input', () => { out.textContent = fmt(Number(r.value)); });
        const prev = s.value;
        r.addEventListener('change', () => { this.#ui.commands.invoke(s.name, Number(r.value), {source: 'strip'}); this.#ui.toastAt(`${s.label}: ${fmt(Number(r.value))}`, {undo: () => this.#ui.commands.invoke(s.name, prev, {source: 'undo'})}); });
        ex.replaceChildren(h('div', {class: 'caps', style: 'display:flex;justify-content:space-between;padding:.25rem .5rem'}, s.label, out), r);
      }
      if (!this.#strip.matches(':popover-open')) this.#openStrip(null, false);
      ex.showPopover();
      this.#ui.place(ex, slot || this.#strip, {placement: 'top-center', offset: 10});
      ex.dataset.gesture = gesture ? 'slide-up' : 'tap';
      ex.querySelector('button[aria-pressed=true], input, button')?.focus?.({preventScroll: true});
    }
    #trackExpand(g, e) {
      const s = g.expanded;
      if (s.kind === 'choice') {
        const btns = [...this.#expandEl.querySelectorAll('button')];
        let hot = null;
        for (const b of btns) { const r = b.getBoundingClientRect(); if (e.clientY >= r.top && e.clientY <= r.bottom) hot = b; }
        btns.forEach((b) => b.toggleAttribute('data-hot', b === hot));
        g.pick = hot?.dataset.v;
        btns.forEach((b) => b.setAttribute('aria-pressed', String(b === hot)));
      } else {
        const r = this.#expandEl.querySelector('input');
        const dx = e.clientX - g.expandX;
        if (Math.abs(dx) >= 8) g.scrubbed = true;
        const span = (s.max - s.min) || 1;
        const v = Math.max(s.min, Math.min(s.max, Number(g.startValue) + dx * span / 240));
        r.value = v; r.dispatchEvent(new Event('input'));
        g.pick = v;
      }
    }
    #commitExpand(g) {
      const s = g.expanded;
      if (s.kind === 'choice' && g.pick != null) this.#ui.commands.invoke(s.name, g.pick, {source: 'strip'});
      if (s.kind === 'range' && g.scrubbed) { const prev = g.startValue; this.#ui.commands.invoke(s.name, g.pick, {source: 'strip'}); this.#ui.toastAt(`${s.label}: ${s.format ? s.format(g.pick) : g.pick}`, {undo: () => this.#ui.commands.invoke(s.name, prev, {source: 'undo'})}); }
      this.#closeStrip();
    }
    /** The hint overlay asks nook to render Alt quick candidates as the strip. */
    renderHoldHints(d, quick) {
      if (!this.prefs.enabled || d.fam !== 'Alt') return null;
      const q = this.quick();
      if (!q.length) return null;
      return h('div', {style: 'display:flex;gap:var(--x3-space-1);padding:0 var(--x3-space-2) var(--x3-space-2)'}, q.map((s, i) => h('span', {class: 'q', 'data-off': s.enabled ? null : '', title: s.label, style: 'position:relative;display:grid;place-items:center;inline-size:2.75rem;block-size:2.75rem;border-radius:var(--x3-radius-3);background:var(--x3-surface-2)' + (s.enabled ? '' : ';opacity:.4')}, icon(s.icon), h('span', {class: 'b'}, String(i + 1)))));
    }
    /* ---------- menu / options / keys ---------- */
    open(view, from) {
      const m = this.#menu;
      if (!view) { if (m.matches(':popover-open')) m.hidePopover(); return; }
      if (view === 'keys' && matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches) view = 'menu';
      if (!this.isConnected) return;
      if (view === 'find' && this._search) { this._search.open(); return; }
      this.#view = view;
      const wrap = h('div', {class: 'wrap'});
      if (view === 'menu') {
        const T = this.T;
        wrap.append(h('div', {class: 'mhd'}, icon('nook'), T('Everything here'), h('button', {type: 'button', 'aria-label': T('Nook options'), onclick: () => this.open('options')}, icon('settings'))));
        const qr = h('div', {class: 'quickrow', role: 'toolbar', 'aria-label': T('Quick items')}); wrap.append(qr); this.#quickRow = qr; this.#paintQuickRow();
        const host = h('div', {class: 'pick'}); host.attachShadow({mode: 'open'}); wrap.append(host);
        this.#pick = new QuickPick(host, {ui: this.#ui, presentation: 'inline', placeholder: T('Find an action or anything'), label: T('Nook'), footer: false,
          live: (row) => (row.command ? commandRow(this.#ui, this.#ui.commands.get(row.id)) : null),
          provider: (text, sink, signal) => this.#menuProvider(text, sink, signal),
          onAccept: async (row, meta) => {
            if (row.command) { const r = await runCommandRow(this.#ui, row, 'nook'); if (r === 'close') m.hidePopover(); return r === 'close' ? 'stay' : r; }
            const src = this.#ui.search.sources().find((s) => s.id === meta.section);
            this.#ui.search.recents.add({...row, sourceId: meta.section});
            await (row.run?.() ?? src?.open?.(this.#ui.search.docOf(meta.section, row.id) ?? row)); m.hidePopover(); return 'stay';
          },
          onEscape: () => m.hidePopover()});
      } else if (view === 'options') {
        wrap.append(h('div', {class: 'mhd'}, icon('settings'), this.T('Nook · the same in every 3sln app')), this.#optionsView());
      } else if (view === 'keys') {
        wrap.append(h('div', {class: 'mhd'}, icon('keyboard'), this.T('Keyboard shortcuts')), h('div', {style: 'overflow:auto;padding:var(--x3-space-3) var(--x3-space-4)'}, h('x3ui-keymap-editor')));
      }
      m.replaceChildren(wrap);
      if (!m.matches(':popover-open')) { this.#ui.layers.push(m, {modal: false, passive: false, surface: true}); m.showPopover(); }
      const replace = () => { if (!matchMedia('(pointer: coarse)').matches && m.matches(':popover-open')) this.#ui.place(m, this.#anchorRect(), {placement: this.prefs.side === 'end' ? 'top-end' : 'top-start', offset: 10}); };
      replace();
      if (this.#pick) this.#pick.o.onPaint = () => requestAnimationFrame(replace);
      if (view === 'menu') { this.#pick.open(''); this.#menuSubs?.(); const st = () => this.#pick.refresh(), rg = () => this.#pick.query({keepActive: true}); this.#ui.commands.addEventListener('change', st); this.#ui.commands.addEventListener('registry', rg); this.#menuSubs = () => { this.#ui.commands.removeEventListener('change', st); this.#ui.commands.removeEventListener('registry', rg); }; m.addEventListener('toggle', (e) => { if (e.newState === 'closed') { this.#menuSubs?.(); this.#menuSubs = null; } }, {once: true}); }
      else m.querySelector('button, input')?.focus();
      this.dispatchEvent(new CustomEvent('x3ui-nook-open', {detail: {view}}));
    }
    #quickRow = null; #menuSubs = null;
    /** Diff-paint: same items → update attributes in place, so keyboard focus survives player ticks (review bug 7). */
    #paintQuickRow() {
      if (!this.#quickRow?.isConnected) return;
      const q = this.quick(), btns = [...this.#quickRow.children];
      const same = btns.length === q.length && btns.every((b, i) => b.dataset.name === q[i].name);
      if (!same) this.#quickRow.replaceChildren(...q.map((s, i) => h('button', {type: 'button', 'data-name': s.name, onclick: () => { this.#menu.hidePopover(); this.runQuick(i, 'menu'); }}, icon(s.icon))));
      [...this.#quickRow.children].forEach((b, i) => {
        const s = q[i];
        b.setAttribute('aria-label', `${s.label} (${this.T('quick')} ${i + 1})`);
        if (s.enabled) b.removeAttribute('aria-disabled'); else b.setAttribute('aria-disabled', 'true');
        if (s.kind === 'toggle') b.setAttribute('aria-pressed', String(!!s.checked)); else b.removeAttribute('aria-pressed');
        const ic = b.querySelector('x3ui-icon'); if (ic.getAttribute('key') !== s.icon) ic.setAttribute('key', s.icon);
      });
      this.#quickRow.hidden = !q.length;
    }
    #menuProvider(text, sink, signal) {
      const ui = this.#ui;
      const cmds = ui.commands.list().filter((s) => s.listed && s.label && s.enabled && !s.name.startsWith('quick.'));
      if (!text) { groupSections(ui, cmds, sink, {base: 100}); return; }
      const eng = createLexicalEngine(); eng.index('c', cmds.map((s) => ({id: s.name, title: s.label, keywords: [s.group, ...s.aliases].join(' ')})));
      (async () => { for await (const r of eng.query({text}, {sourceIds: ['c'], limit: 8})) sink.section({id: 'actions', label: this.T('Actions'), order: 1000}, r.hits.map((x) => ({...commandRow(ui, ui.commands.get(x.id)), matches: x.matches}))); })();
      for (const s of ui.search.sources()) if (s.id !== 'commands' && text.length >= s.minQuery) sink.pending({id: s.id, label: s.label, order: s.priority});
      ui.search.run(text, {sourceIds: ui.search.sources().filter((s) => s.id !== 'commands').map((s) => s.id), signal, onSection: (s, rows, meta) => sink.section({id: s.id, label: s.label, order: s.priority}, rows, meta)});
    }
    #optionsView() {
      const p = this.prefs, fine = matchMedia('(pointer: fine)').matches, T = this.T;
      const hasDock = [...this.#docks].some((d) => d.isConnected && d.offered());
      const seg = (legend, key, opts, note) => h('fieldset', {}, h('legend', {class: 'caps'}, legend),
        h('div', {class: 'seg'}, opts.map(([v, l]) => h('button', {type: 'button', 'aria-pressed': String(p[key] === v), 'data-pref': `${key}:${v}`, onclick: () => { this.setPref({[key]: v}); this.open('options'); }}, l))),
        note ? h('div', {class: 'note'}, note) : null);
      const mod = IS_MAC ? '⌘' : T('Ctrl'), alt = IS_MAC ? '⌥' : T('Alt');
      return h('div', {class: 'prefs'},
        seg(T('Nook'), 'enabled', [[true, T('On')], [false, T('Off: show the full toolbar')]], p.enabled ? null : T('Turn it back on from the app’s settings or the command palette (“Nook”).')),
        seg(T('Button'), 'handle', [['auto', T('Auto')], ...(hasDock ? [['docked', T('In the bar')]] : []), ['floating', T('Floating')]],
          `${T('Auto')} = ${hasDock ? T('in the app’s bar') : T('floating')}${fine ? `; ${T('fades when the pointer is away')}` : ''}.`),
        seg(T('Side'), 'side', [['start', T('Left')], ['end', T('Right')]]),
        !fine ? seg(T('Choices and sliders on the strip'), 'expand', [['slide-up', T('Rest, then slide up')], ['tap', T('Release, then tap')]]) : null,
        fine ? seg(`${T('Hold')} ${alt}`, 'holdHints', [[true, T('On')], [false, T('Off')]], T('Quick items and Alt shortcuts while held.')) : null,
        fine ? seg(`${T('Hold')} ${mod}`, 'holdMod', [[true, T('On')], [false, T('Off')]], IS_MAC ? T('Off by default on Mac: ⌘ is often rested on.') : null) : null,
        h('button', {type: 'button', class: 'x3-secondary', onclick: () => this.open('keys')}, `${T('Keyboard shortcuts')}…`));
    }
  }

  /** <x3ui-nook-dock>: a spot in app chrome where the handle docks. Its CHILDREN are the
   * conventional fallback shown whenever the nook isn't docked there (no remount).
   * Styling hook: :state(docked). The cell's accessible name is its visible text (label-in-name). */
  class X3NookDock extends HTMLElement {
    #frame; #root; #cell; #off; #int = this.attachInternals?.();
    offered() { return !this.hasAttribute('disabled') && (this.getBoundingClientRect().width > 0 || this.parentElement?.getBoundingClientRect().width > 0) && getComputedStyle(this.parentElement || this).display !== 'none'; }
    cellRect() { return (this.#cell?.isConnected && !this.#cell.hidden ? this.#cell : this).getBoundingClientRect(); }
    get docked() { return this.#cell?.parentNode === this.#root; }
    connectedCallback() {
      if (!this.#root) {
        this.#root = this.attachShadow({mode: 'open'});
        const ui = X3.install(this.ownerDocument); extend(ui);
        const s = new CSSStyleSheet(); s.replaceSync(DOCK_CSS); this.#root.adoptedStyleSheets = [...sheets(ui), s];
        this.#cell = h('button', {class: 'cell', type: 'button', 'aria-haspopup': 'dialog', 'aria-description': ui.i18n.t('Nook: tap for everything, swipe for quick items', 'x3ui.nook', this), part: 'cell'}, icon('nook'), h('span', {}, this.getAttribute('label') || ui.i18n.t('More', 'x3ui.nook', this)));
        this.#root.append(h('slot'));
      }
      queueMicrotask(() => {
        this.#frame = this.closest('x3ui-nook-frame') || document.querySelector('x3ui-nook-frame');
        if (this.#frame) { this.#off = this.#frame._registerDock(this); this.#frame._wire(this.#cell); }
      });
    }
    disconnectedCallback() { this.#off?.(); }
    _render(docked) {
      if (docked && this.#cell.parentNode !== this.#root) this.#root.replaceChildren(this.#cell);
      if (!docked && this.#cell.parentNode === this.#root) this.#root.replaceChildren(h('slot'));
      try { docked ? this.#int?.states.add('docked') : this.#int?.states.delete('docked'); } catch {}
    }
  }

  /* ================================================================== *
   * 7. Media (§H): transport contract + commands. Elements stay thin.
   * ================================================================== *
   * Transport = {state(): {playing, position, duration, rate, chapter?, chapters?, buffering},
   *              play(), pause(), toggle(), seek(s), skipBy(d), setRate(r), next?(), prev?(),
   *              addEventListener('change')}. @3sln/audiobook's Player satisfies it; so does
   * fromMediaElement(<audio>) and plume's timeline adapter.
   */
  const fmtTime = (s) => { s = Math.max(0, Math.round(s)); const hh = Math.floor(s / 3600), mm = Math.floor((s % 3600) / 60), ss = s % 60; return hh ? `${hh}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}` : `${mm}:${String(ss).padStart(2, '0')}`; };
  function fakeTransport({duration = 3600, chapters = []} = {}) {
    const t = new EventTarget();
    const st = {playing: false, position: 0, duration, rate: 1, sleep: 'off', title: null};
    let tick = 0;
    const emit = () => t.dispatchEvent(new Event('change'));
    const loop = () => { clearInterval(tick); if (st.playing) tick = setInterval(() => { st.position = Math.min(st.duration, st.position + 0.5 * st.rate); emit(); }, 500); };
    return Object.assign(t, {
      state: () => ({...st, chapter: chapters.findLast?.((c) => c.start <= st.position) ?? null, chapters}),
      load(title) { st.title = title; st.position = 0; emit(); },
      play() { if (!st.title) return; st.playing = true; loop(); emit(); }, pause() { st.playing = false; loop(); emit(); },
      toggle() { st.playing ? t.pause() : t.play(); },
      seek(s) { st.position = Math.max(0, Math.min(st.duration, s)); emit(); },
      skipBy(d) { t.seek(st.position + d); }, setRate(r) { st.rate = Number(r); emit(); }, setSleep(v) { st.sleep = v; emit(); },
      next() { const c = chapters.find((x) => x.start > st.position); if (c) t.seek(c.start); }, prev() { const cs = chapters.filter((x) => x.start < st.position - 3); t.seek(cs.at(-1)?.start ?? 0); },
    });
  }
  /** mediaCommands(ui, transport) → disposer. The ONE place tomo and storia get player verbs from. */
  function mediaCommands(ui, tr, {prefix = 'player', group, skip = [10, 30], rates = [0.8, 1, 1.25, 1.5, 2], scope, quick} = {}) {
    const T = (x) => ui.i18n.t(x, 'x3ui.media');
    group ??= T('Now playing');
    const has = () => !!tr.state().title, why = () => T('when something is playing');
    const defs = [
      {name: `${prefix}.toggle`, label: () => T(tr.state().playing ? 'Pause' : 'Play'), icon: () => (tr.state().playing ? 'pause' : 'play'), group, priority: 99, keys: ['Space', 'K', 'MediaPlayPause'], when: has, unavailable: why, run: () => tr.toggle()},
      {name: `${prefix}.back`, label: () => T('Back {n} seconds').replace('{n}', ui.i18n.number(skip[0])), icon: 'replay', group, priority: 95, keys: ['J', 'ArrowLeft'], when: has, unavailable: why, run: () => tr.skipBy(-skip[0])},
      {name: `${prefix}.forward`, label: () => T('Forward {n} seconds').replace('{n}', ui.i18n.number(skip[1])), icon: 'forward-skip', group, priority: 90, keys: ['L', 'ArrowRight'], when: has, unavailable: why, run: () => tr.skipBy(skip[1])},
      {name: `${prefix}.seek`, kind: 'range', label: () => T('Seek'), icon: 'waveform', group, priority: 85, when: has, unavailable: why, min: 0, max: () => tr.state().duration, step: 60, bigStep: 300, format: fmtTime, value: () => tr.state().position, run: (v) => tr.seek(v)},
      {name: `${prefix}.rate`, kind: 'choice', label: () => T('Speed'), icon: 'speed', group, priority: 80, when: has, unavailable: why, options: () => rates.map((r) => ({value: r, label: `${ui.i18n.number(r)}×`})), value: () => tr.state().rate, run: (v) => tr.setRate(v)},
      {name: `${prefix}.sleep`, kind: 'choice', label: () => T('Sleep timer'), icon: 'timer', group, priority: 61, when: has, unavailable: why, options: () => [{value: 'off', label: T('Off')}, {value: '15', label: ui.i18n.duration(15 * 60)}, {value: '30', label: ui.i18n.duration(30 * 60)}, {value: 'chapter', label: T('End of chapter')}], value: () => tr.state().sleep, run: (v) => tr.setSleep?.(v)},
      {name: `${prefix}.next`, label: () => T('Next chapter'), icon: 'skip-forward', group, priority: 40, keys: ['MediaTrackNext', 'Shift+N'], when: has, unavailable: why, run: () => tr.next?.()},
      {name: `${prefix}.prev`, label: () => T('Previous chapter'), icon: 'skip-back', group, priority: 39, keys: ['MediaTrackPrevious', 'Shift+P'], when: has, unavailable: why, run: () => tr.prev?.()},
    ];
    // quick: {toggle: 99, seek: 85} picks which verbs the app wants on the nook strip (others stay in the menu)
    if (quick) for (const d of defs) { const k = d.name.slice(prefix.length + 1); d.quick = quick[k] ?? false; }
    const off = scope ? ui.commands.scope(scope, defs) : ui.commands.register(defs);
    const onCh = () => ui.commands.changed();
    tr.addEventListener('change', onCh);
    return () => { off(); tr.removeEventListener('change', onCh); };
  }
  /**
   * mediaSession(ui, transport, {prefix, metadata, policy}) → dispose. The page has ONE OS media session,
   * so it has one owner (review C14): a new session disposes the previous one. Explicit play/pause
   * (never toggle: a Bluetooth "pause" must not start playback), seekto + setPositionState, metadata,
   * and storia's policy as the default: ⏮/⏭ skip by the in-app amounts (Android 13 shows 4 actions).
   */
  let sessionOwner = null;
  function mediaSession(ui, tr, {prefix = 'player', metadata = () => ({title: tr.state().title ?? ''}), policy = 'skip'} = {}) {
    const ms = navigator.mediaSession; if (!ms) return () => {};
    sessionOwner?.();
    const inv = (n, v) => ui.commands.invoke(`${prefix}.${n}`, v, {source: 'mediasession'});
    const H = {
      play: () => { if (!tr.state().playing) tr.play(); },
      pause: () => { if (tr.state().playing) tr.pause(); },
      stop: () => tr.pause(),
      seekbackward: (d) => tr.skipBy(-(d?.seekOffset ?? 10)),
      seekforward: (d) => tr.skipBy(d?.seekOffset ?? 30),
      seekto: (d) => inv('seek', d.seekTime),
      previoustrack: policy === 'skip' ? () => inv('back') : () => inv('prev'),
      nexttrack: policy === 'skip' ? () => inv('forward') : () => inv('next'),
    };
    for (const [a, f] of Object.entries(H)) { try { ms.setActionHandler(a, f); } catch { /* unsupported action */ } }
    let lastMeta = '';
    const sync = () => {
      const st = tr.state();
      try { ms.playbackState = st.title ? (st.playing ? 'playing' : 'paused') : 'none'; } catch {}
      const m = metadata(st); const key = JSON.stringify(m);
      if (key !== lastMeta && 'MediaMetadata' in window) { lastMeta = key; ms.metadata = new MediaMetadata(m); }
      if (st.duration > 0 && ms.setPositionState) { try { ms.setPositionState({duration: st.duration, position: Math.min(st.position, st.duration), playbackRate: st.rate || 1}); } catch {} }
    };
    tr.addEventListener('change', sync); sync();
    const dispose = () => {
      if (sessionOwner !== dispose) return;
      tr.removeEventListener('change', sync);
      for (const a of Object.keys(H)) { try { ms.setActionHandler(a, null); } catch {} }
      try { ms.metadata = null; ms.playbackState = 'none'; } catch {}
      sessionOwner = null;
    };
    sessionOwner = dispose;
    return dispose;
  }

  /* <x3ui-media-scrubber command="player.seek">: a slider bound to a range command.
   * Rule A: it only reacts to a pointer that went DOWN on its own track (never hover, never a
   * drag that began elsewhere). Rule B: horizontal travel ≥ 4 px claims the pointer; before that
   * the page can still scroll vertically (touch-action: pan-y). Preview while dragging, ONE
   * commit on release (so one Undo), like a native range's change event. */
  const SCRUB_CSS = `:host{display:block;--h:.35rem}
  .track{position:relative;block-size:2.75rem;display:flex;align-items:center;cursor:pointer;outline:none}
  .rail{position:absolute;inset-inline:0;block-size:var(--h);border-radius:999px;background:var(--x3-line-strong)}
  .fill{position:absolute;inset-inline-start:0;block-size:var(--h);border-radius:999px;background:var(--x3-accent-graphic)}
  .knob{position:absolute;inline-size:1rem;block-size:1rem;margin-inline-start:-.5rem;border-radius:50%;background:var(--x3-accent-graphic);box-shadow:0 0 0 3px var(--x3-bg)}
  .track:focus-visible .knob{outline:var(--x3-focus-width,2px) solid var(--x3-focus);outline-offset:2px}
  :host([data-dragging]) .knob{scale:1.3}
  .tip{position:absolute;inset-block-end:100%;translate:-50% 0;font:600 var(--x3-text-xs)/1 var(--x3-font-mono);padding:.25rem .4rem;border-radius:var(--x3-radius-2);background:var(--x3-surface-inverse);color:var(--x3-fg-inverse);display:none}
  :host([data-dragging]) .tip{display:block}
  .track[aria-disabled=true]{opacity:.5;cursor:default}`;
  class X3MediaScrubber extends HTMLElement {
    #ui; #track; #fill; #knob; #tip; #off; #preview = null;
    connectedCallback() {
      const ui = this.#ui = X3.install(this.ownerDocument); extend(ui);
      if (!this.#track) {
        const root = this.attachShadow({mode: 'open'});
        const s = new CSSStyleSheet(); s.replaceSync(SCRUB_CSS); root.adoptedStyleSheets = [...sheets(ui), s];
        this.#fill = h('span', {class: 'fill'}); this.#knob = h('span', {class: 'knob'}); this.#tip = h('span', {class: 'tip'});
        this.#track = h('div', {class: 'track', role: 'slider', tabindex: '0', 'aria-label': this.getAttribute('label') || 'Seek'}, h('span', {class: 'rail'}), this.#fill, this.#knob, this.#tip);
        root.append(this.#track);
        const valueAt = (x) => { const r = this.#track.getBoundingClientRect(), s2 = this.#state(); const f = Math.max(0, Math.min(1, (x - r.left) / r.width)); return (s2.min ?? 0) + f * ((s2.max ?? 100) - (s2.min ?? 0)); };
        ui.gesture.drag(this.#track, {axis: 'x', threshold: 4,
          onStart: () => { if (!this.#state()?.enabled) return false; this.toggleAttribute('data-dragging', true); },
          onMove: (e) => { this.#preview = valueAt(e.clientX); this.#paint(); },
          onEnd: () => { const v = this.#preview; this.#preview = null; this.removeAttribute('data-dragging'); this.#commit(v); },
          onTap: (e) => { if (this.#state()?.enabled) this.#commit(valueAt(e.clientX)); },
          onCancel: () => { this.#preview = null; this.removeAttribute('data-dragging'); this.#paint(); },
        });
        this.#track.addEventListener('keydown', (e) => {
          const s2 = this.#state(); if (!s2?.enabled) return;
          const st = s2.step || 1, big = s2.bigStep || st * 10, v = Number(s2.value) || 0;
          const map = {ArrowRight: v + st, ArrowUp: v + st, ArrowLeft: v - st, ArrowDown: v - st, PageUp: v + big, PageDown: v - big, Home: s2.min ?? 0, End: s2.max};
          if (e.key in map) { e.preventDefault(); this.#commit(map[e.key]); }
        });
      }
      ui.commands.addEventListener('change', this.#paint); this.#off = () => ui.commands.removeEventListener('change', this.#paint); this.#paint();
    }
    disconnectedCallback() { this.#off?.(); }
    #state() { return this.#ui.commands.get(this.getAttribute('command')); }
    #commit(v) {
      const prev = this.#state()?.value;
      this.#ui.commands.invoke(this.getAttribute('command'), v, {source: 'scrubber', invoker: this});
      this.dispatchEvent(new CustomEvent('x3ui-scrub', {bubbles: true, composed: true, detail: {value: v, previous: prev}}));
    }
    #paint = () => {
      const s = this.#state(); if (!s) return;
      const lo = s.min ?? 0, hi = s.max ?? 100, v = this.#preview ?? s.value ?? 0;
      const pct = hi > lo ? ((v - lo) / (hi - lo)) * 100 : 0;
      this.#fill.style.inlineSize = `${pct}%`; this.#knob.style.insetInlineStart = `${pct}%`; this.#tip.style.insetInlineStart = `${pct}%`;
      this.#tip.textContent = s.format ? s.format(v) : Math.round(v);
      Object.entries({'aria-valuemin': lo, 'aria-valuemax': hi, 'aria-valuenow': Math.round(s.value ?? 0), 'aria-valuetext': s.format ? `${s.format(s.value ?? 0)} of ${s.format(hi)}` : String(s.value), 'aria-disabled': s.enabled ? 'false' : 'true'}).forEach(([k, x]) => this.#track.setAttribute(k, x));
    };
    get value() { return this.#state()?.value; }
  }

  /* ================================================================== *
   * extend(ui): attach everything to the per-document package (idempotent)
   * ================================================================== */
  function extend(ui, {app} = {}) {
    if (app) ui.appId = app;
    if (ui.commands) { if (app) { ui.search.setApp(app); ui.keymap.load(app); } return ui; }
    ui.appId = app || 'app'; // install({app}) in the real package; no data-x3-app attribute (review: attributes aren't hooks)
    ui.i18n = createI18n(ui);
    ui.i18n.ship('es', () => new Promise((r) => setTimeout(() => r(SHIPPED_ES), 30))); // lazy, like icon shards
    ui.anchors = createAnchors(ui);
    ui.gesture = createGesture(ui);
    ui.toastAt = anchoredToast(ui);
    ui.commands = createCommands(ui);
    ui.search = createSearch(ui); ui.search.setApp(ui.appId);
    ui.keymap = createKeymap(ui); ui.keymap.load(ui.appId);
    ui.pick = (host, o) => new QuickPick(host, {ui, ...o});
    return ui;
  }
  const defs = {'x3ui-command': X3Command, 'x3ui-command-palette': X3CommandPalette, 'x3ui-search': X3Search, 'x3ui-key-hints': X3KeyHints,
    'x3ui-keymap-editor': X3KeymapEditor, 'x3ui-nook-frame': X3NookFrame, 'x3ui-nook-dock': X3NookDock, 'x3ui-media-scrubber': X3MediaScrubber};
  window.X3C = {extend, IS_MAC, h, icon, fold, lexicalScore, createLexicalEngine, createSemanticEngine, hybrid, fakeTransport, mediaCommands, mediaSession, fmtTime, QuickPick, ObjectCatalogue};
  for (const [n, c] of Object.entries(defs)) if (!customElements.get(n)) customElements.define(n, c);
})();
