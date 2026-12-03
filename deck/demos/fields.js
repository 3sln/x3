import {adopt} from './adopt.js';
import {explain} from './explain.js';
import {spine} from './spine.js';
import {cell} from '@3sln/dodo/reactive';

// A podcast app's sleep-timer panel, built from field schemas. Fields of every built-in type, plus "Stop after":
// a `duration` type the app adds once (format, parse, validate and its own control), and from then on every
// panel, setting or command parameter can use it. Below, a live table of which presentation each type gets on each
// surface, with an override and a resolver rule to switch on.
export default driver => {
  driver.panel('Demo', (container, signal) => {
    const ui = adopt(container), {fields: fl} = spine(ui);
    const {steps, narrate} = explain(container);
    container.append(steps(
      'Press <b>−5</b> or <b>+5</b>, or type <code>45:00</code> in <b>Stop after</b>: the app’s own <code>duration</code> type parses and checks it.',
      'Type <code>abc</code> there, or <code>12</code> in <b>Retries</b>: the field is marked invalid, says why, and the timer keeps its value. <kbd>Esc</kbd> drops the draft.',
      'Change <b>Speed</b>, <b>Title</b>, <b>Tint</b> or <b>When it stops</b>: each control reads a cell and writes through <code>set</code>.',
      'Tick the two boxes under the table: a resolver rule and an override change the table at once, and the controls above are made again.',
    ));
    const root = container.getRootNode();
    if (root instanceof ShadowRoot && !root.adoptedStyleSheets.includes(fl.css.fields)) root.adoptedStyleSheets = [...root.adoptedStyleSheets, fl.css.fields];

    // The app's type: seconds, shown as m:ss, edited as text with ±5 minute buttons.
    const mmss = v => `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}`;
    const off = fl.type('duration', {
      validate: v => (Number.isInteger(v) && v > 0 && v <= 4 * 3600 ? null : 'not a time up to 4 hours'),
      format: mmss,
      parse: t => { const m = /^(\d+)(?::(\d\d))?$/.exec(t.trim()); return m ? +m[1] * 60 + +(m[2] ?? 0) : undefined; },
      controls: {inline: (f, {cell: c, set, signal: s}) => {
        const box = document.createElement('span'), text = document.createElement('input');
        box.style.cssText = 'display:inline-flex;gap:4px;align-items:center';
        text.setAttribute('aria-label', f.label);
        text.size = 6;
        const step = d => { const b = document.createElement('button'); b.type = 'button'; b.className = 'x3-secondary'; b.textContent = d > 0 ? '+5' : '−5';
          b.setAttribute('aria-label', `${d > 0 ? 'Add' : 'Take'} 5 minutes`); b.onclick = () => set(Math.max(300, c.getValue() + d * 300)); return b; };
        const show = () => { text.value = mmss(c.getValue()); text.removeAttribute('aria-invalid'); };
        text.addEventListener('change', () => { const v = fl.parse(f, text.value); if (v === undefined) text.setAttribute('aria-invalid', 'true'); else set(v); });
        text.addEventListener('keydown', e => { if (e.key === 'Escape' && text.value !== mmss(c.getValue())) { e.preventDefault(); e.stopPropagation(); show(); } });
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
    const panel = document.createElement('div'), table = document.createElement('table'), opts = document.createElement('div');
    panel.style.cssText = 'display:grid;gap:var(--x3-space-3);max-inline-size:30rem';
    table.style.cssText = 'border-collapse:collapse;font-size:var(--x3-text-sm);max-inline-size:100%';
    opts.style.cssText = 'display:grid;gap:var(--x3-space-2);margin-block:var(--x3-space-3)';
    const say = narrate();
    let ac = null;
    const build = () => {
      ac?.abort();
      ac = new AbortController();
      panel.replaceChildren();
      for (const f of schema) {
        const fld = document.createElement('div'), label = document.createElement('span');
        fld.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;gap:var(--x3-space-1) var(--x3-space-3)';
        label.style.cssText = 'flex:1 0 max-content;overflow-wrap:normal';
        label.textContent = f.label;
        const set = v => { timer[f.id].setValue(v); say(`${f.label}: ${fl.format(f, v)}. The control wrote through set(); the app's cell holds the value.`); };
        const c = fl.control(f, {cell: timer[f.id], set, surface: 'row', signal: ac.signal});
        fld.append(label, c);
        panel.append(fld);
      }
    };

    // Which presentation each type gets on each surface (fl.presentation), live.
    const SURFACES = [['row', {}], ['palette', {}], ['nook', {input: 'pointer'}], ['nook', {input: 'touch-drag'}]];
    const draw = () => {
      table.replaceChildren();
      const head = table.insertRow();
      for (const t of ['type', ...SURFACES.map(([s, o]) => (o.input ? `${s} (${o.input})` : s))]) { const th = document.createElement('th'); th.textContent = t; th.style.cssText = 'text-align:start;padding:2px 10px 2px 0;font-weight:var(--x3-weight-strong)'; head.append(th); }
      for (const f of schema) {
        const tr = table.insertRow(), cells = [f.type, ...SURFACES.map(([surface, o]) => fl.presentation(f, {surface, ...o}) ?? '—')];
        cells.forEach((text, i) => { const td = tr.insertCell(); td.textContent = text; td.style.cssText = `padding:2px 10px 2px 0;${i ? 'font-family:var(--x3-font-mono)' : ''}`; });
      }
    };
    const toggle = (text, on, undo) => {
      const l = document.createElement('label'), c = document.createElement('input');
      c.type = 'checkbox';
      l.style.cssText = 'display:flex;gap:.5rem;align-items:center';
      let dispose = null;
      c.onchange = () => { if (c.checked) dispose = on(); else { dispose?.(); dispose = null; } draw(); build(); };
      l.append(c, text);
      signal.addEventListener('abort', () => dispose?.());
      return l;
    };
    opts.append(
      toggle('fl.resolve: ask a choice in a row as a panel select (rule: type choice, surface row)', () => fl.resolve(({type, surface}) => (type === 'choice' && surface === 'row' ? 'panel' : undefined))),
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
    container.insertBefore(panel, container.lastChild);
    container.insertBefore(table, container.lastChild);
    container.insertBefore(opts, container.lastChild);
    signal.addEventListener('abort', () => { ac.abort(); off(); container.replaceChildren(); });
  });
};
