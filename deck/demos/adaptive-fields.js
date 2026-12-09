import {adopt} from './adopt.js';
import {explain} from './explain.js';
import {cell} from '@3sln/dodo/reactive';
import {install as installFields, defaultRule} from '@3sln/x3/adaptive-fields';

// A podcast app's sleep-timer panel, built from field schemas. Fields of every built-in type, plus "Stop after":
// a `duration` type the app adds once (format, parse, validate and its own control), and from then on every
// panel, preference or command parameter can use it. Below, a live table of which presentation each type gets on each
// surface, with an override and a resolver rule to switch on.
export default driver => {
  driver.panel('Demo', (container, signal) => {
    const ui = adopt(container), fl = installFields(ui);
    const {steps, narrate} = explain(container);
    container.append(steps(
      'Press the <b>−</b> or <b>+</b> beside <b>Stop after</b> (five minutes each), or type <code>45:00</code> in <b>Stop after</b>: the app’s own <code>duration</code> type parses and checks it.',
      'Type <code>abc</code> there, or <code>12</code> in <b>Retries</b>: the field is marked invalid, says why, and the timer keeps its value. <kbd>Esc</kbd> drops the draft.',
      'Change <b>Speed</b>, <b>Title</b>, <b>Tint</b> or <b>When it stops</b>: each control reads a cell and writes through <code>set</code>.',
      'Tick the two boxes under the table: a resolver rule and an override change the table at once, and the controls above are made again: <b>When it stops</b> becomes a row of buttons, and <b>Fade out</b> a checkbox.',
    ));
    const root = container.getRootNode();
    if (root instanceof ShadowRoot && !root.adoptedStyleSheets.includes(fl.css.fields)) root.adoptedStyleSheets = [...root.adoptedStyleSheets, fl.css.fields];

    // The app's type: seconds, shown as m:ss, edited as text with quiet ± five minute buttons beside it.
    const mmss = v => `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}`;
    const off = fl.type('duration', {
      validate: v => (Number.isInteger(v) && v > 0 && v <= 4 * 3600 ? null : 'not a time up to 4 hours'),
      format: mmss,
      parse: t => { const m = /^(\d+)(?::(\d\d))?$/.exec(t.trim()); return m ? +m[1] * 60 + +(m[2] ?? 0) : NaN; }, // text that is no time is a value validate() refuses, with its reason
      controls: {inline: (f, {cell: c, set, signal: s}) => {
        const box = document.createElement('span'), text = document.createElement('input');
        box.className = 'af-duration';
        text.setAttribute('aria-label', f.label);
        text.size = 6;
        const step = d => { const b = document.createElement('button'), i = document.createElement('x3-icon'); i.setAttribute('key', d > 0 ? 'add' : 'remove'); b.type = 'button'; b.className = 'x3-quiet x3-round'; b.append(i);
          b.setAttribute('aria-label', `5 minutes ${d > 0 ? 'more' : 'less'}`); b.onclick = () => set(Math.max(300, c.getValue() + d * 300)); return b; };
        const show = () => { text.value = mmss(c.getValue()); fl.invalid(text, null, box); text.removeAttribute('aria-invalid'); };
        text.addEventListener('change', () => { const why = fl.reason(f, text.value); fl.invalid(text, why, box); if (!why) set(fl.parse(f, text.value)); });
        text.addEventListener('keydown', e => { if (e.key === 'Escape' && (text.value !== mmss(c.getValue()) || text.getAttribute('aria-invalid') === 'true')) { e.preventDefault(); e.stopPropagation(); show(); } });
        s.addEventListener('abort', c.onDirty(show));
        show();
        box.append(step(-1), text, step(1));
        return box;
      }},
    });

    const timer = {after: cell(1800), speed: cell(1), fade: cell(true), then: cell('pause'), title: cell('Sleep'), tries: cell(3), tint: cell('#3366cc')};
    const schema = [
      {id: 'after', label: 'Stop after', type: 'duration'},
      {id: 'speed', label: 'Speed', type: 'range', min: 0.5, max: 3, step: 0.25, format: v => `${v}×`},
      {id: 'fade', label: 'Fade out', type: 'toggle'},
      {id: 'then', label: 'When it stops', type: 'choice', options: [{value: 'pause', label: 'Pause'}, {value: 'next', label: 'Queue the next episode'}]},
      {id: 'title', label: 'Title', type: 'text', maxLength: 12},
      {id: 'tries', label: 'Retries', type: 'number', min: 1, max: 9},
      {id: 'tint', label: 'Tint', type: 'color'},
    ];
    const panel = document.createElement('div'), table = document.createElement('table'), opts = document.createElement('div'), scroll = document.createElement('div'), legend = document.createElement('p');
    // one control column (--x3-field-inline-size) for every row; the rows stack together, or not at all
    const css = document.createElement('style');
    css.textContent = `.af-panel{container-type:inline-size;max-inline-size:30rem;--x3-field-inline-size:14rem}
.af-grid{display:grid;gap:var(--x3-space-3)}
.af-row{display:grid;grid-template-columns:minmax(0,1fr) var(--x3-field-inline-size);align-items:center;gap:var(--x3-space-1) var(--x3-space-3)}
.af-row>span:first-child{overflow-wrap:normal}.af-row>:not(span:first-child){justify-self:start}
.af-duration{display:flex;align-items:center;gap:2px;inline-size:var(--x3-field-inline-size)}.af-duration input{flex:1;min-inline-size:0;text-align:center}
.af-duration .x3-quiet{--x3-icon-size:1rem}
@container (max-inline-size:26rem){.af-row{grid-template-columns:minmax(0,1fr)}}`;
    const wrap = document.createElement('div');
    wrap.className = 'af-panel';
    wrap.append(css, panel);
    panel.className = 'af-grid';
    // scrolls sideways when it must: the edges fade while there is more to see, and the box is a named, focusable region
    scroll.style.cssText = 'overflow-x:auto;max-inline-size:100%;background:linear-gradient(to right,var(--x3-bg) 30%,transparent) left/2rem 100% no-repeat local,linear-gradient(to left,var(--x3-bg) 30%,transparent) right/2rem 100% no-repeat local,radial-gradient(farthest-side at 0 50%,var(--x3-line-strong),transparent) left/.6rem 100% no-repeat scroll,radial-gradient(farthest-side at 100% 50%,var(--x3-line-strong),transparent) right/.6rem 100% no-repeat scroll';
    scroll.tabIndex = 0;
    scroll.setAttribute('role', 'region');
    scroll.setAttribute('aria-label', 'Presentations by surface');
    table.style.cssText = 'border-collapse:collapse;font-size:var(--x3-text-sm);overflow-wrap:normal;word-break:normal;white-space:nowrap';
    legend.style.cssText = 'font-size:var(--x3-text-sm);color:var(--x3-fg-muted);margin:var(--x3-space-2) 0 0';
    legend.textContent = '“a ← b”: the surface asked for b, the type has no control for b here (the nook brings the strip, drag and hint controls; this page has none), so a, the next fallback, is used. “—”: the type has no control there or after falling back (fl.presentation returns null).';
    scroll.append(table);
    opts.style.cssText = 'display:grid;gap:var(--x3-space-2);margin-block:var(--x3-space-3)';
    const say = narrate();
    let ac = null;
    const build = () => {
      ac?.abort();
      ac = new AbortController();
      panel.replaceChildren();
      for (const f of schema) {
        const fld = document.createElement('div'), label = document.createElement('span');
        fld.className = 'af-row';
        label.textContent = f.label;
        const set = v => { timer[f.id].setValue(v); say(`${f.label}: ${fl.format(f, v)}. The control wrote through set(); the app's cell holds the value.`); };
        const c = fl.control(f, {cell: timer[f.id], set, surface: 'row', signal: ac.signal});
        fld.append(label, c);
        panel.append(fld);
      }
    };

    // Which presentation each type gets on each surface (fl.presentation), live.
    const SURFACES = [['row', 'row', {}], ['palette', 'palette', {}], ['nook pointer', 'nook', {input: 'pointer'}], ['nook touch', 'nook', {input: 'touch-drag'}]];
    let asked = false; // the resolver rule below is on
    const shown = (f, surface, o) => {
      const got = fl.presentation(f, {surface, ...o});
      const want = asked && f.type === 'choice' && surface === 'row' ? 'panel' : defaultRule({type: f.type, surface, input: o.input, count: f.options?.length ?? 0});
      return got && got !== want ? `${got} ← ${want}` : got ?? '—';
    };
    const draw = () => {
      table.replaceChildren();
      const head = table.insertRow();
      for (const t of ['type', ...SURFACES.map(([label]) => label)]) { const th = document.createElement('th'); th.textContent = t; th.style.cssText = 'text-align:start;padding:2px 10px 2px 0;font-weight:var(--x3-weight-strong)'; head.append(th); }
      for (const f of schema) {
        const tr = table.insertRow(), cells = [f.type, ...SURFACES.map(([, surface, o]) => shown(f, surface, o))];
        cells.forEach((text, i) => { const td = tr.insertCell(); td.textContent = text; td.style.cssText = `padding:2px 10px 2px 0;${i ? 'font-family:var(--x3-font-mono)' : ''}`; });
      }
    };
    const toggle = (text, on, undo) => {
      const l = document.createElement('label'), c = document.createElement('input');
      c.type = 'checkbox';
      l.style.cssText = 'display:flex;gap:.5rem;align-items:center;min-block-size:max(2.75rem,var(--x3-hit,0px))';
      let dispose = null;
      c.onchange = () => { if (c.checked) dispose = on(); else { dispose?.(); dispose = null; } draw(); build(); };
      l.append(c, text);
      signal.addEventListener('abort', () => dispose?.());
      return l;
    };
    const segmented = (f, {cell: c, set, signal: s}) => {
      const g = document.createElement('span');
      g.setAttribute('role', 'group');
      g.setAttribute('aria-label', f.label);
      g.style.cssText = 'display:inline-flex;flex-wrap:wrap;gap:4px';
      const paint = () => [...g.children].forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === String(c.getValue()))));
      for (const o of f.options) { const b = document.createElement('button'); b.type = 'button'; b.className = 'x3-secondary'; b.textContent = o.label; b.dataset.v = String(o.value); b.onclick = () => set(o.value); g.append(b); }
      s.addEventListener('abort', c.onDirty(paint));
      paint();
      return g;
    };
    opts.append(
      toggle('fl.resolve: ask a choice in a row as a panel (rule: type choice, surface row); this page draws a panel choice as buttons', () => {
        asked = true;
        const rule = fl.resolve(({type, surface}) => (type === 'choice' && surface === 'row' ? 'panel' : undefined)), buttons = fl.override('choice', 'panel', segmented);
        return () => { asked = false; rule(); buttons(); };
      }),
      toggle('fl.override: draw every toggle in a row as a checkbox', () => fl.override('toggle', 'inline', (f, {cell: c, set, signal: s}) => {
        const b = document.createElement('input');
        b.type = 'checkbox';
        b.setAttribute('aria-label', f.label);
        b.checked = !!c.getValue();
        b.onchange = () => set(b.checked);
        s.addEventListener('abort', c.onDirty(() => { b.checked = !!c.getValue(); }));
        return b;
      })),
    );
    draw();
    build();
    container.insertBefore(wrap, container.lastChild);
    container.insertBefore(scroll, container.lastChild);
    container.insertBefore(legend, container.lastChild);
    container.insertBefore(opts, container.lastChild);
    signal.addEventListener('abort', () => { ac.abort(); off(); container.replaceChildren(); });
  });
};
