import * as nook from '@3sln/x3/nook';
import * as toast from '@3sln/x3/toast';
import {TH, LOCK} from '@3sln/x3/nook/touch';
import {FAST} from '@3sln/x3/adaptive-fields';
import {cell} from '@3sln/dodo/reactive';
import {explain} from './explain.js';
import {sessionScope} from './adopt.js';
import {deviceFrame, installOnDevice} from './device.js';

// The nook lab: a podcast player on a phone (an iframe, so the nook's layers stay inside it) with one quick
// item of each shape, a sideways-scrolling row and a carousel in reach of the nook, the gesture's thresholds as knobs
// beside it (each shows its value; they edit TH and FAST live), and a trace of what the touch recogniser measured and
// decided. Open it on a real phone to judge the feel.
const KNOBS = [ // [label, FAST key, min, max, unit, scale]
  ['Entry cone (from inward)', 'band', 10, 44, '°'], ['Turn to the next level', 'turn', 20, 100, 'px'], ['Back out to cancel', 'back', 4, 60, 'px'],
  ['Slot size', 'slotW', 44, 80, 'px'], ['Dead zone', 'dead', 0, 60, 'px'],
  ['Travel per option', 'travel', 16, 80, 'px'], ['Drag off sideways', 'off', 60, 300, 'px'], ['Options inward of finger', 'gap', 30, 160, 'px'],
  ['Offset from thumb', 'offset', 0, 140, 'px'], ['Arc radius', 'radius', 60, 220, 'px'], ['Callout inward of finger', 'callout', 30, 160, 'px'],
  ['Range span', 'span', 80, 600, 'px'], ['Least px per step', 'stepPx', 1, 30, 'px'], ['Acceleration', 'accel', 1, 2.5, '×', 0.05],
  ['Tap: most options in the strip', 'stripMax', 2, 12, ''], ['Drag: most options', 'dragMax', 2, 12, ''], ['Alt: most options', 'hintMax', 2, 9, ''],
];
const DEFAULTS = {...FAST}, TH_DEFAULTS = {band: TH.band, turn: TH.turn, back: TH.back, slotW: TH.slotW};
const OF = key => (key in TH_DEFAULTS ? TH : FAST); // the gesture's own thresholds live in the recogniser's TH, the controls' in FAST
const LAB_CSS = `
.lab{display:flex;flex-wrap:wrap;gap:var(--x3-space-4);align-items:flex-start}
.lab>.phone{flex:3 1 12rem;min-inline-size:0;position:sticky;inset-block-start:0}
.lab>.knobs{flex:2 1 10rem;min-inline-size:0;display:grid;gap:2px;font-size:var(--x3-text-sm)}
.knobs .knob{display:grid;grid-template-columns:1fr auto;gap:0 var(--x3-space-3);align-items:center;min-block-size:2.75rem}
.knobs .knob label{grid-column:1}.knobs .knob output{grid-column:2;font-variant-numeric:tabular-nums;min-inline-size:6ch;text-align:end;color:var(--x3-fg-muted)}
.knobs .knob input[type=range]{grid-column:1/-1;inline-size:100%;min-block-size:2.75rem;margin:0}
.knobs .row{display:flex;gap:var(--x3-space-3);flex-wrap:wrap;align-items:center;min-block-size:2.75rem}
.knobs .row label{display:flex;grid-template-columns:none;gap:var(--x3-space-2);min-block-size:2.75rem}
.readout{margin:var(--x3-space-2) 0 0;padding:var(--x3-space-2) var(--x3-space-3);border-radius:var(--x3-radius-2);background:var(--x3-surface-2);font:var(--x3-text-xs)/1.4 var(--x3-font-mono);white-space:pre-wrap;overflow-wrap:anywhere;box-sizing:border-box;block-size:8em;overflow:auto}
`;
const PAGE = `<style>
  html,body{margin:0;block-size:100%}body{font:15px/1.4 system-ui,sans-serif;background:var(--x3-bg);color:var(--x3-fg);overflow:hidden}
  x3-nook-frame{display:block;block-size:100%}main{padding:calc(16px + var(--x3-inset-top)) calc(16px + var(--x3-inset-right)) calc(16px + var(--x3-inset-bottom)) calc(16px + var(--x3-inset-left));display:grid;gap:8px}main h1{font-size:18px;margin:0}
  main p{margin:0;color:var(--x3-fg-muted);font-variant-numeric:tabular-nums}
  #feed{block-size:34dvh;overflow:auto;border:1px solid var(--x3-line);border-radius:8px;padding:0 12px;font-size:13px}#feed p{margin:10px 0}
  #row,#carousel{display:flex;gap:8px;block-size:64px;padding:4px;border:1px solid var(--x3-line);border-radius:8px;font-size:13px}#row{overflow-x:auto}#carousel{touch-action:pan-y;overflow:hidden}
  #row span,#carousel span{flex:none;inline-size:96px;display:grid;place-items:center;border-radius:6px;background:var(--x3-surface-2)}
  canvas{position:fixed;inset:0;inline-size:100%;block-size:100%;pointer-events:none;z-index:2147483647}
</style><x3-nook-frame app="nook-lab" default="on"><main><h1>Episode 12: Tide tables</h1><p id="state"></p><div id="feed" tabindex="0" aria-label="A scrolling list under the nook's zone"></div><div id="row" tabindex="0" aria-label="A row that scrolls sideways"></div><div id="carousel" aria-label="A carousel that handles sideways swipes itself"></div></main></x3-nook-frame>`;

export default driver => {
  driver.panel('Lab', (container, signal) => {
    const outer = container.ownerDocument ?? document;
    const style = outer.createElement('style');
    style.textContent = LAB_CSS;
    const lab = outer.createElement('div'), left = outer.createElement('div'), knobs = outer.createElement('div');
    lab.className = 'lab'; left.className = 'phone'; knobs.className = 'knobs';
    const readout = outer.createElement('pre');
    const {frame: phone, stage, bar} = deviceFrame(container, signal, {title: 'A podcast player with one quick item of each shape', beside: true, reserve: () => readout.offsetHeight + 8});
    readout.className = 'readout';
    readout.setAttribute('aria-hidden', 'true');
    left.append(bar, stage, readout);
    lab.append(left, knobs);
    container.append(style, lab);
    stage.layout();
    // each knob: a slider with its value and unit; changes edit FAST at once
    const text = (v, unit, scale) => `${scale && scale < 1 ? v.toFixed(2) : Math.round(v)}${unit ? ` ${unit}` : ''}`;
    const rows = KNOBS.map(([label, key, min, max, unit, scale]) => {
      const l = outer.createElement('div'), name = outer.createElement('label'), r = outer.createElement('input'), out = outer.createElement('output');
      name.textContent = label;
      name.htmlFor = r.id = `knob-${key}`; // the name is the slider's (a label around an <output> would name the output)
      out.htmlFor = r.id;
      Object.assign(r, {type: 'range', min, max, step: scale ?? 1, value: OF(key)[key]});
      const paint = () => { out.textContent = text(OF(key)[key], unit, scale); r.setAttribute('aria-valuetext', out.textContent); };
      r.addEventListener('input', () => { OF(key)[key] = Number(r.value); paint(); }, {signal});
      paint();
      l.className = 'knob';
      l.append(name, out, r);
      knobs.append(l);
      return () => { r.value = String(OF(key)[key]); paint(); };
    });
    const toggles = outer.createElement('div');
    toggles.className = 'row';
    // the swipe zone (on by default; frame attribute `swipe-zone`: a number is the radius, `off` turns it off)
    const zr = outer.createElement('div'), zl = outer.createElement('label'), zo = outer.createElement('output'), zs = outer.createElement('input');
    zr.className = 'knob'; zl.textContent = 'Swipe zone radius'; zl.htmlFor = zs.id = 'knob-zone'; zo.htmlFor = zs.id;
    const zDefault = () => Math.round(Math.min(200, 0.45 * Math.min(win.innerWidth, win.innerHeight))); // zone.js `radiusFor`
    Object.assign(zs, {type: 'range', min: 30, max: 240, step: 1, value: 160});
    const zoneOn = () => n.frame.getAttribute('swipe-zone') !== 'off' && !!(n.frame.position.includes('left') || n.frame.position.includes('right'));
    const zonePaint = () => { zo.textContent = `${zs.value} px`; zs.setAttribute('aria-valuetext', zo.textContent); };
    const zoneSet = () => { if (zoneOn()) n.frame.setAttribute('swipe-zone', zs.value); zonePaint(); redraw(); };
    zs.addEventListener('input', zoneSet, {signal});
    zr.append(zl, zo, zs);
    knobs.append(zr);
    zonePaint();
    const check = (label, on, set) => { const l = outer.createElement('label'), c = outer.createElement('input'); c.type = 'checkbox'; c.checked = on; c.addEventListener('change', () => set(c.checked), {signal}); l.append(c, label); toggles.append(l); return c; };
    const arc = check('Arc layout', FAST.layout === 'arc', on => { FAST.layout = on ? 'arc' : 'column'; });
    check('Gesture trace', true, on => { trace(on); });
    check('Swipe zone', true, on => { on ? n.frame.setAttribute('swipe-zone', zs.value) : n.frame.setAttribute('swipe-zone', 'off'); redraw(); });
    const reset = outer.createElement('button');
    reset.type = 'button'; reset.className = 'x3-secondary'; reset.textContent = 'Reset knobs'; reset.style.minBlockSize = '2.75rem';
    reset.addEventListener('click', () => { zs.value = String(zDefault()); zoneSet(); Object.assign(FAST, DEFAULTS); Object.assign(TH, TH_DEFAULTS); rows.forEach(f => f()); arc.checked = FAST.layout === 'arc'; }, {signal});
    toggles.append(reset);
    knobs.append(toggles);
    const {narrate} = explain(container);
    const steps = (...items) => Object.assign(document.createElement('ol'), {className: 'demo-hint', innerHTML: items.map(i => `<li>${i}</li>`).join('')}); // the lab keeps its full checklist
    container.append(steps(
      '<b>Swipe in</b> (toward the middle) from the nook, or from anywhere in the green ring, for the quick items, stop on Speed and <b>let go</b>: its options replace the row. Tap one.',
      '<b>Swipe in to Speed, then turn up</b>: its options appear at your finger. Keep sliding up to move through them; let go to pick. Moving back down past where they began cancels everything.',
      '<b>Swipe in, then turn up</b> before the first slot (or on an item without a control) for the groups; <b>slide inward again</b> from one for its items, and let go on one to run it. <b>Move nook</b> (hold, then drag) to try every spot.',
      'Start a swipe in on the <b>sideways row</b> or the <b>carousel</b> inside the ring: they get it, not the nook (the readout says why). Do the turn on <b>Volume</b> (a gauge); let go on <b>Sleep timer</b> (a panel) and <b>Chapter</b> (a list). Change the knobs and try again.',
      'Desktop: click in the phone, <b>hold Alt</b> and press 1 (Speed) or 2 (Volume, then ← →, let go of Alt).'));
    const say = narrate();
    say('On a real phone: run `bun run dev -- --host` and open this card at the address it prints. No touch screen? Drag with the mouse.');
    const doc = phone.contentDocument, win = phone.contentWindow;
    zs.value = String(zDefault()); // the default radius for this phone
    zonePaint();
    doc.documentElement.style.colorScheme = 'light dark';
    doc.body.innerHTML = PAGE;
    const ui = installOnDevice(doc, {app: 'nook-lab'}), {commands} = ui, preferences = sessionScope(ui), toaster = toast.install(ui), n = nook.install(ui, {toast: toaster});
    // Speed, Volume and Repeat are preferences (values the person chooses; `quick` puts them in the nook), kept for this
    // session only; Chapter, Sleep timer and Bookmark are commands whose params the nook asks for
    const pct = x => `${x}%`, chapter = cell(3);
    const offs = [preferences.define([
      {id: 'lab.speed', group: 'Listening', type: 'choice', label: 'Speed', icon: 'speed', quick: 99, scope: 'session', default: 1, options: [0.75, 1, 1.25, 1.5, 2].map(x => ({value: x, label: `${x}×`}))},
      {id: 'lab.volume', group: 'Listening', type: 'range', label: 'Volume', icon: 'volume', quick: 98, scope: 'session', min: 0, max: 100, step: 5, format: pct, default: 60},
      {id: 'lab.shuffle', group: 'Player', type: 'toggle', label: 'Repeat', icon: 'refresh', quick: 95, scope: 'session', default: false},
    ])];
    const v = {speed: preferences.cell('lab.speed'), volume: preferences.cell('lab.volume'), shuffle: preferences.cell('lab.shuffle'), chapter};
    const paint = () => { doc.getElementById('state').textContent = `Speed ${v.speed.getValue()}× · Volume ${v.volume.getValue()}% · Chapter ${v.chapter.getValue()} · Repeat ${v.shuffle.getValue() ? 'on' : 'off'}`; };
    offs.push(...Object.values(v).map(c => c.onDirty(paint)));
    for (const [k, label, text] of [['speed', 'Speed', x => `${x}×`], ['volume', 'Volume', pct], ['shuffle', 'Repeat', x => (x ? 'on' : 'off')]]) offs.push(v[k].onDirty(() => say(`${label}: ${text(v[k].getValue())}.`)));
    offs.push(commands.register([
      {name: 'lab.sleep', group: 'Player', label: 'Sleep timer', icon: 'timer', quick: 97, run: x => say(`Sleep timer set: ${x.minutes} min, fade ${x.fade ? 'on' : 'off'}, then ${x.then}. Several parameters get a panel, Run on your thumb's side.`), params: [
        {id: 'minutes', label: 'Minutes', type: 'range', min: 5, max: 90, step: 5, default: 30}, {id: 'fade', label: 'Fade out', type: 'toggle', default: true},
        {id: 'then', label: 'Then', type: 'choice', options: [{value: 'stop', label: 'Stop'}, {value: 'pause', label: 'Pause'}], default: 'stop'}]},
      {name: 'lab.chapter', group: 'Library', label: 'Chapter', icon: 'chapters', quick: 96, run: x => { chapter.setValue(x.chapter); say(`Chapter: ${x.chapter}.`); },
        params: [{id: 'chapter', label: 'Chapter', type: 'choice', default: chapter, options: Array.from({length: 12}, (_, i) => ({value: i + 1, label: `Chapter ${i + 1}`}))}]},
      {name: 'lab.note', group: 'Library', label: 'Bookmark with a note', icon: 'bookmark', quick: 94, params: [{id: 'text', label: 'Note', type: 'text'}], run: x => say(`Bookmarked: “${x.text}”. Text is typed, so it always asks in the menu's field.`)},
    ]));
    // the trace: finger path, where the drag began, its dead zone and one band per option of travel; the readout
    // prints what was measured against the threshold that decides it
    const cv = doc.createElement('canvas'), ctx = cv.getContext('2d');
    let path = [], at = null;
    const idle = 'Touch the nook in the phone: the readout shows what the recogniser measured against each threshold.';
    readout.textContent = idle;
    let zone = null; // the last zone event: what it decided and whether it held the page's scroll
    const draw = d => {
      if (d.zone) { zone = d; if (d.zone === 'down') { path = []; at = null; } }
      if (d.phase === 'pressed' && !d.lift) { path = []; at = null; }
      if (d.x != null) path.push([d.x, d.y]);
      cv.width = win.innerWidth; cv.height = win.innerHeight;
      ctx.lineWidth = 2; ctx.strokeStyle = '#e0457b'; ctx.beginPath(); path.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke();
      // from the press: the entry cone around inward (a swipe within it opens the quick row)
      const pos = n.frame.position, ix = pos.includes('left') ? 1 : pos.includes('right') ? -1 : 0, iy = pos.startsWith('top') ? 1 : -1;
      if (path.length) {
        const [px, py] = path[0], a = TH.band * Math.PI / 180, base = ix ? (ix > 0 ? 0 : Math.PI) : iy * Math.PI / 2;
        ctx.save(); ctx.lineWidth = 1; ctx.setLineDash([6, 6]); ctx.strokeStyle = '#2b7de9';
        for (const t of [base - a, base + a]) { ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + 220 * Math.cos(t), py + 220 * Math.sin(t)); ctx.stroke(); }
        ctx.restore();
      }
      if (zoneOn()) { // the swipe zone around the handle's mark, and where the press that began in it started
        const h = n.frame.handle?.firstChild?.getBoundingClientRect(), r = Number(n.frame.getAttribute('swipe-zone')) || zDefault();
        if (h) { ctx.save(); ctx.setLineDash([2, 6]); ctx.lineWidth = 2; ctx.strokeStyle = '#1a8f4c'; ctx.beginPath(); ctx.arc(h.left + h.width / 2, h.top + h.height / 2, r, 0, 7); ctx.stroke(); ctx.restore(); }
        if (zone && zone.x0 != null) { ctx.save(); ctx.strokeStyle = /void|scroll|yield/.test(zone.zone) ? '#c0392b' : '#1a8f4c'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(zone.x0 - 8, zone.y0); ctx.lineTo(zone.x0 + 8, zone.y0); ctx.moveTo(zone.x0, zone.y0 - 8); ctx.lineTo(zone.x0, zone.y0 + 8); ctx.stroke(); ctx.restore(); }
      }
      if (d.open) at = {x: d.x, y: d.y, level: d.open}; // where the last level opened
      if (at?.level) { ctx.save(); ctx.strokeStyle = '#1a8f4c'; ctx.fillStyle = '#1a8f4c'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(at.x, at.y, 10, 0, 7); ctx.stroke(); ctx.font = '12px system-ui'; ctx.fillText(at.level, at.x + 14, at.y - 8); ctx.restore(); }
      if (at?.level === 'control') {
        ctx.strokeStyle = '#2b7de9'; ctx.beginPath(); ctx.arc(at.x, at.y, FAST.dead, 0, 7); ctx.stroke();
        for (let k = 0; k < 6; k++) { const y = at.y - FAST.dead - k * FAST.travel; ctx.beginPath(); ctx.moveTo(at.x - 30, y); ctx.lineTo(at.x + 30, y); ctx.stroke(); }
      }
      const lock = LOCK[n.frame.prefs.sensitivity] ?? LOCK.normal, num = (v, of, unit) => `${v ?? '–'}${unit} of ${of}${unit}`;
      readout.textContent = [
        `phase ${d.phase}${d.level ? ` · level ${d.level}` : ''} · slot ${d.slot >= 0 ? d.slot + 1 : '–'}${d.end ? ` · END ${d.end}` : ''}`,
        `moved ${num(d.dist, lock, ' px')} to lock · angle ${d.angle ?? '–'}° from horizontal (within ${TH.band}° of inward: the quick row; the diagonal, from the handle only: the menu) · ${d.ms ?? '–'} ms (hold ${TH.hold} ms)`,
        `turn ${Math.round(d.lift ?? 0)} px across the level (the next opens past ${TH.turn} px) · back ${TH.back} px past a level's start cancels`,
        `${d.target != null ? `target ${d.target} ` : ''}${d.value != null ? `value ${d.value}` : ''}`,
        zoneOn() ? `zone ${zone ? `${zone.zone}${zone.why ? ` (${zone.why})` : ''}${zone.angle != null ? ` at ${zone.angle}°` : ''} · page scroll ${zone.blocked ? 'HELD' : 'free'}` : 'idle'}` : 'zone off',
      ].join('\n');
    };
    const redraw = () => { if (n.frame.trace) draw({phase: 'idle'}); };
    const onTrace = e => draw(e.detail);
    n.frame.addEventListener('x3-nook-trace', onTrace);
    const trace = on => { n.frame.trace = !!on; on ? doc.body.append(cv) : cv.remove(); readout.hidden = !on; };
    trace(true);
    paint();
    const feed = doc.getElementById('feed');
    feed.innerHTML = Array.from({length: 40}, (_, i) => `<p>Line ${i + 1}: scroll this list with a swipe that starts near the nook, or one that starts on it.</p>`).join('');
    for (const id of ['row', 'carousel']) doc.getElementById(id).innerHTML = Array.from({length: 8}, (_, i) => `<span>${id === 'row' ? 'Clip' : 'Card'} ${i + 1}</span>`).join('');
    win.setTimeout(redraw, 300); // the zone's ring, once the handle is laid out
    n.frame.setPref({hinted: true}); // the lab skips the first-run hint
    signal.addEventListener('abort', () => {
      offs.forEach(f => f()); n.frame.removeEventListener('x3-nook-trace', onTrace); Object.assign(FAST, DEFAULTS); Object.assign(TH, TH_DEFAULTS);
      doc.body.replaceChildren(); n.dispose(); toaster.dispose(); ui.dispose(); container.replaceChildren();
    });
  });
};
