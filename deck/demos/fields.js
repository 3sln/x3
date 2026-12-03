import {adopt} from './adopt.js';
import {explain} from './explain.js';
import {spine} from './spine.js';
import {cell} from '@3sln/dodo/reactive';

// A podcast app's sleep-timer panel, built from field schemas. Three fields use built-in types; "Stop after" is
// a `duration` type the app adds once (format, parse, validate and its own control), and from then on every
// panel, setting or command parameter can use it.
export default driver => {
  driver.panel('Demo', (container, signal) => {
    const ui = adopt(container), {fields: fl} = spine(ui);
    const {steps, narrate} = explain(container);
    container.append(steps(
      'Press <b>−5</b> or <b>+5</b>, or type <code>45:00</code> in <b>Stop after</b>: the app’s own <code>duration</code> type parses and checks it.',
      'Type <code>abc</code> there: it is refused and marked invalid, and the timer keeps its value.',
      'Change <b>Speed</b> or <b>When it stops</b>: each control reads a cell and writes through <code>set</code>.',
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
        s.addEventListener('abort', c.onDirty(show));
        show();
        box.append(step(-1), text, step(1));
        return box;
      }},
    });

    const timer = {after: cell(1800), speed: cell(1), fade: cell(true), then: cell('pause')};
    const schema = [
      {id: 'after', label: 'Stop after', type: 'duration'},
      {id: 'speed', label: 'Speed', type: 'range', min: 0.5, max: 3, step: 0.25, format: v => `${v}×`},
      {id: 'fade', label: 'Fade out', type: 'toggle'},
      {id: 'then', label: 'When it stops', type: 'choice', options: [{value: 'pause', label: 'Pause'}, {value: 'next', label: 'Queue the next episode'}]},
    ];
    const panel = document.createElement('div'), ac = new AbortController();
    panel.style.cssText = 'display:grid;grid-template-columns:auto 1fr;gap:var(--x3-space-3);align-items:center;max-inline-size:30rem';
    const say = narrate();
    for (const f of schema) {
      const label = document.createElement('span');
      label.textContent = f.label;
      const set = v => { timer[f.id].setValue(v); say(`${f.label}: ${fl.format(f, v)}. The control wrote through set(); the app's cell holds the value.`); };
      panel.append(label, fl.control(f, {cell: timer[f.id], set, surface: 'row', signal: ac.signal}));
    }
    container.insertBefore(panel, container.lastChild);
    signal.addEventListener('abort', () => { ac.abort(); off(); container.replaceChildren(); });
  });
};
