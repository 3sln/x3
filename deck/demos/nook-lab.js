import {install} from '@3sln/ui';
import * as nook from '@3sln/ui/nook';
import * as toast from '@3sln/ui/toast';
import touch from '@3sln/ui/nook/touch';
import {FAST} from '@3sln/ui/fields';
import {cell} from '@3sln/dodo/reactive';
import {explain} from './explain.js';
import {spine} from './spine.js';

// The nook lab: a podcast player on a phone (an iframe, so the nook's layers stay inside it) with one quick
// item of each shape, the fast-path thresholds as deck Properties (they edit FAST live), and a trace of what
// the touch recogniser decided. Open it on a real phone to judge the feel.
const KNOBS = [ // [property, FAST key, min, max]
  ['Rest before slide up (ms)', 'dwell', 0, 600], ['Slide up to start (px)', 'lift', 20, 140], ['Dead zone (px)', 'dead', 0, 60],
  ['Travel per option (px)', 'travel', 16, 80], ['Drag off sideways (px)', 'off', 60, 300], ['Options above finger (px)', 'gap', 30, 160],
  ['Offset from thumb (px)', 'offset', 0, 140], ['Arc radius (px)', 'radius', 60, 220], ['Callout above finger (px)', 'callout', 30, 160],
  ['Range span (px)', 'span', 80, 600], ['Least px per step', 'stepPx', 1, 30], ['Acceleration ×100', 'accel', 100, 250, 100],
  ['Tap: most options in the strip', 'stripMax', 2, 12], ['Drag: most options', 'dragMax', 2, 12], ['Alt: most options', 'hintMax', 2, 9],
];
const PAGE = `<style>
  html,body{margin:0;block-size:100%}body{font:15px/1.4 system-ui,sans-serif;background:var(--x3-bg);color:var(--x3-fg);overflow:hidden}
  x3ui-nook-frame{display:block;block-size:100%}main{padding:16px;display:grid;gap:8px}main h1{font-size:18px;margin:0}
  main p{margin:0;color:var(--x3-fg-muted);font-variant-numeric:tabular-nums}
  canvas{position:fixed;inset:0;inline-size:100%;block-size:100%;pointer-events:none;z-index:2147483647}
  pre{position:fixed;inset:auto 8px 8px;margin:0;padding:6px 8px;border-radius:8px;background:#000b;color:#fff;font:11px/1.35 ui-monospace,monospace;pointer-events:none;white-space:pre-wrap}
</style><x3ui-nook-frame app="nook-lab" default="on"><main><h1>Episode 12: Tide tables</h1><p id="state"></p></main></x3ui-nook-frame>`;

export default driver => {
  const props = KNOBS.map(([label, key, min, max, scale = 1]) => [key, scale, driver.property(label, {type: 'range', min, max, defaultValue: FAST[key] * scale})]);
  const arc$ = driver.property('Arc layout', {type: 'checkbox', defaultValue: FAST.layout === 'arc'});
  const trace$ = driver.property('Gesture trace', {type: 'checkbox', defaultValue: true});
  driver.panel('Lab', (container, signal) => {
    const outer = container.ownerDocument ?? document, phone = outer.createElement('iframe');
    phone.title = 'A podcast player with one quick item of each shape';
    phone.style.cssText = 'display:block;box-sizing:border-box;inline-size:min(430px,100%);block-size:480px;margin:0 auto;border:8px solid #1c1c1e;border-radius:28px;background:#fff';
    const {steps, narrate} = explain(container);
    container.append(steps(
      '<b>Swipe sideways</b> from the nook, stop on Speed and <b>let go</b>: its options replace the strip. Tap one.',
      '<b>Swipe to Speed, rest, then slide up</b>: the options appear above and beside your finger. Keep sliding up to move through them; let go to pick, or slide back down to cancel.',
      'Do the same on <b>Volume</b> (a value bubble), <b>Sleep timer</b> (several settings: a panel) and <b>Chapter</b> (too many options: a list). Change the numbers in Properties and try again.',
      'Desktop: click in the phone, <b>hold Alt</b> and press 1 (Speed) or 2 (Volume, then ← →, let go of Alt).'), phone);
    const say = narrate();
    say('On a real phone: run `bun run dev -- --host` and open this card at the address it prints. No touch screen? Drag with the mouse.');
    const doc = phone.contentDocument, win = phone.contentWindow;
    doc.documentElement.style.colorScheme = 'light dark';
    doc.body.innerHTML = PAGE;
    const ui = install(doc), {commands, settings} = spine(ui), toaster = toast.install(ui), n = nook.install(ui, {commands, settings, toast: toaster});
    const v = {shuffle: cell(false), speed: cell(1), chapter: cell(3), volume: cell(60)};
    const pct = x => `${x}%`, paint = () => { doc.getElementById('state').textContent = `Speed ${v.speed.getValue()}× · Volume ${v.volume.getValue()}% · Chapter ${v.chapter.getValue()} · Repeat ${v.shuffle.getValue() ? 'on' : 'off'}`; };
    const offs = Object.values(v).map(c => c.onDirty(paint));
    offs.push(commands.register([
      {name: 'lab.speed', kind: 'choice', label: 'Speed', icon: 'speed', quick: 99, value: v.speed, options: [0.75, 1, 1.25, 1.5, 2].map(x => ({value: x, label: `${x}×`})), run: x => v.speed.setValue(x)},
      {name: 'lab.volume', kind: 'range', label: 'Volume', icon: 'volume', quick: 98, min: 0, max: 100, step: 5, format: pct, value: v.volume, run: x => v.volume.setValue(x)},
      {name: 'lab.sleep', label: 'Sleep timer', icon: 'timer', quick: 97, run: x => say(`Sleep timer set: ${x.minutes} min, fade ${x.fade ? 'on' : 'off'}, then ${x.then}. Several settings get a panel, Run on your thumb's side.`), params: [
        {id: 'minutes', label: 'Minutes', type: 'range', min: 5, max: 90, step: 5, default: 30}, {id: 'fade', label: 'Fade out', type: 'toggle', default: true},
        {id: 'then', label: 'Then', type: 'choice', options: [{value: 'stop', label: 'Stop'}, {value: 'pause', label: 'Pause'}], default: 'stop'}]},
      {name: 'lab.chapter', kind: 'choice', label: 'Chapter', icon: 'chapters', quick: 96, value: v.chapter, options: Array.from({length: 12}, (_, i) => ({value: i + 1, label: `Chapter ${i + 1}`})), run: x => v.chapter.setValue(x)},
      {name: 'lab.shuffle', kind: 'toggle', label: 'Repeat', icon: 'refresh', quick: 95, value: v.shuffle, run: x => v.shuffle.setValue(x)},
      {name: 'lab.note', label: 'Bookmark with a note', icon: 'bookmark', quick: 94, params: [{id: 'text', label: 'Note', type: 'text'}], run: x => say(`Bookmarked: “${x.text}”. Text is typed, so it always asks in the menu's field.`)},
    ]));
    commands.addEventListener('invoke', ({detail: d}) => d.name.startsWith('lab.') && d.name !== 'lab.sleep' && d.name !== 'lab.note' && say(`${commands.get(d.name).label}: ${d.value} (from ${({strip: 'the strip or a drag', nook: 'a tap presentation', hint: 'the Alt row'})[d.source] ?? d.source}).`), {signal});
    // the trace: finger path, where the drag began, its dead zone and one band per option of travel
    const cv = doc.createElement('canvas'), out = doc.createElement('pre'), ctx = cv.getContext('2d');
    let path = [], at = null;
    const draw = d => {
      if (d.phase === 'pressed' && !d.lift) { path = []; at = null; }
      path.push([d.x, d.y]);
      if (d.expand) at = {x: d.x, y: d.y};
      cv.width = win.innerWidth; cv.height = win.innerHeight;
      ctx.lineWidth = 2; ctx.strokeStyle = '#e0457b'; ctx.beginPath(); path.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke();
      if (at) {
        ctx.strokeStyle = '#2b7de9'; ctx.beginPath(); ctx.arc(at.x, at.y, FAST.dead, 0, 7); ctx.stroke();
        for (let k = 0; k < 6; k++) { const y = at.y - FAST.dead - k * FAST.travel; ctx.beginPath(); ctx.moveTo(at.x - 30, y); ctx.lineTo(at.x + 30, y); ctx.stroke(); }
      }
      out.textContent = `phase ${d.phase}${d.mode ? ` · ${d.mode}` : ''} · slot ${d.slot ?? '–'}${d.lift != null ? ` · lift ${Math.round(d.lift)}` : ''}${d.armed ? ' · armed' : ''}`
        + `${d.expand ? ` · expand → ${d.expand}` : ''}${d.target != null ? ` · target ${d.target}` : ''}${d.value != null ? ` · value ${d.value}` : ''}${d.end ? ` · END ${d.end}` : ''}`;
    };
    const onTrace = e => draw(e.detail);
    n.frame.addEventListener('x3ui-nook-trace', onTrace);
    const subs = [...props.map(([key, scale, p$]) => p$.subscribe(x => { if (x != null) FAST[key] = x / scale; })),
      arc$.subscribe(x => { FAST.layout = x ? 'arc' : 'column'; }),
      trace$.subscribe(on => { n.frame.trace = !!on; on ? doc.body.append(cv, out) : (cv.remove(), out.remove()); })];
    paint();
    n.frame.setPref({hinted: true}); // the lab skips the first-run hint
    if (!win.matchMedia('(any-pointer:coarse)').matches) offs.push((l => () => l.dispose())(n.frame.use(touch)));
    signal.addEventListener('abort', () => {
      subs.forEach(s => s.unsubscribe()); offs.forEach(f => f()); n.frame.removeEventListener('x3ui-nook-trace', onTrace);
      doc.body.replaceChildren(); n.dispose(); toaster.dispose(); ui.dispose(); container.replaceChildren();
    });
  });
};
