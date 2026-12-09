import {adopt} from './adopt.js';
import {explain} from './explain.js';
import {cell} from '@3sln/dodo/reactive';
import {install as installFields} from '@3sln/x3/adaptive-fields';

// A podcast app's sleep-timer panel, built from field schemas: one row per field, each control picked by type.
// "Stop after" is a `duration` type the app adds once (format, parse, validate and its own control); from then on
// any panel, preference or command parameter can use it.
export default driver => {
  driver.panel('Demo', (container, signal) => {
    const ui = adopt(container), fl = installFields(ui);
    const {hint} = explain(container);
    container.append(hint('Type <code>45:00</code> or <code>abc</code> in <b>Stop after</b>: the app’s own type parses and checks it. <kbd>Esc</kbd> drops a draft.'));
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
    const panel = document.createElement('div');
    // one control column (--x3-field-inline-size) for every row; the rows stack together, or not at all
    const css = document.createElement('style');
    css.textContent = `.af-panel{container-type:inline-size;max-inline-size:30rem;--x3-field-inline-size:14rem}
.af-grid{display:grid;gap:var(--x3-space-3)}
.af-row{display:grid;grid-template-columns:minmax(0,1fr) var(--x3-field-inline-size);align-items:center;gap:var(--x3-space-1) var(--x3-space-3)}
.af-row>span:first-child{overflow-wrap:normal}.af-row>:not(span:first-child){justify-self:start}
.af-duration{display:flex;align-items:center;gap:2px;inline-size:var(--x3-field-inline-size)}.af-duration input{flex:1;min-inline-size:0;text-align:center}
.af-duration .x3-quiet{--x3-icon-size:1rem}
.af-opt{display:flex;gap:.5rem;align-items:center;min-block-size:max(2.75rem,var(--x3-hit,0px));margin-block-start:var(--x3-space-4);color:var(--x3-fg-muted);font-size:var(--x3-text-sm)}
@container (max-inline-size:26rem){.af-row{grid-template-columns:minmax(0,1fr)}}`;
    const wrap = document.createElement('div');
    wrap.className = 'af-panel';
    wrap.append(css, panel);
    panel.className = 'af-grid';
    let ac = null;
    const build = () => {
      ac?.abort();
      ac = new AbortController();
      panel.replaceChildren();
      for (const f of schema) {
        const fld = document.createElement('div'), label = document.createElement('span');
        fld.className = 'af-row';
        label.textContent = f.label;
        fld.append(label, fl.control(f, {cell: timer[f.id], set: v => timer[f.id].setValue(v), surface: 'row', signal: ac.signal}));
        panel.append(fld);
      }
    };

    // One app-wide choice: a short choice in a row is asked as a panel (a rule), and a panel choice is a row of
    // buttons (an override). Every control is made again.
    const segmented = (f, {cell: c, set, signal: s}) => {
      const g = document.createElement('span');
      g.setAttribute('role', 'group');
      g.setAttribute('aria-label', f.label);
      g.style.cssText = 'display:inline-flex;flex-wrap:wrap;gap:4px';
      const paint = () => [...g.children].forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === String(c.getValue()))));
      for (const o of f.options) { const b = document.createElement('button'); b.type = 'button'; b.className = 'x3-quiet'; b.textContent = o.label; b.dataset.v = String(o.value); b.onclick = () => set(o.value); g.append(b); }
      s.addEventListener('abort', c.onDirty(paint));
      paint();
      return g;
    };
    const opt = document.createElement('label'), box = document.createElement('input');
    opt.className = 'af-opt';
    box.type = 'checkbox';
    let undo = null;
    box.onchange = () => {
      if (box.checked) {
        const rule = fl.resolve(({type, surface, count}) => (type === 'choice' && surface === 'row' && count <= 3 ? 'panel' : undefined)), buttons = fl.override('choice', 'panel', segmented);
        undo = () => { rule(); buttons(); };
      } else { undo?.(); undo = null; }
      build();
    };
    opt.append(box, 'Short choices as buttons');
    build();
    wrap.append(opt);
    container.append(wrap);
    signal.addEventListener('abort', () => { ac.abort(); undo?.(); off(); container.replaceChildren(); });
  });
};
