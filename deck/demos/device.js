// Demo-local helper (not library API): a demo page shown at a real device size. The page lives in an iframe whose
// size IS the device's (390 x 844 by default), so the page sees true CSS pixels and its own media queries, safe
// areas and gesture maths run unchanged. The whole device is always shown, never cropped: when the pane is smaller
// it is scaled down uniformly (CSS transform), keeping the aspect ratio. Mouse and touch hit-test through the scale.
//
//   const {frame, stage, bar} = deviceFrame(container, signal, {title, size: 390});
//   container.append(bar, stage);   // `bar` holds the size presets, Rotate and Open full size
//   stage.layout();                 // after the elements are in the page
//
// Presets are portrait sizes keyed by their width (320x640, 390x844, 430x932); Rotate swaps width and height
// (844x390 in landscape). "Open full size" shows the device at 1:1 in a window-sized overlay, under a row of its own for Close,
// scaled down when the window is smaller than the device (Escape or Close returns); the iframe is never reparented or reloaded, so the page keeps its state.
// Every page shown here installs through `installOnDevice(doc, options)` (`input: 'touch'`).
// `beside` (the lab): other content sits next to the device, not under it, so only the bar and `reserve()` count.
// `reserve()` (optional) is the height the pane keeps for things under the device (the lab's readout). An outer window
// resize is forwarded to the page inside as a `resize`, so a gesture it is tracking cancels as it would on a phone.
import {install} from '@3sln/x3';
import {adopt} from './adopt.js';

/** Installs the system into a phone page: it behaves as touch (no hover, a mouse is a finger), whatever drives the demo. */
export const installOnDevice = (doc, options) => install(doc, {...options, dev: true, input: 'touch'});

export const PRESETS = [[320, 640], [390, 844], [430, 932]];
// the bezel, the screen's corner radius (the screen clips to it), and the safe area a phone reports for it (the island at the
// top and the home indicator at the bottom in portrait; the island's side, both sides, and the indicator in landscape), given to
// the page inside as core's `--x3-inset-*` because a page cannot set `env(safe-area-inset-*)`
const BORDER = 8, RADIUS = 44;
const SAFE = {portrait: {top: 47, right: 0, bottom: 34, left: 0}, landscape: {top: 0, right: 47, bottom: 21, left: 47}};

export function deviceFrame(container, signal, {title, size = 390, presets = PRESETS, landscape = false, beside = false, reserve = () => 0} = {}) {
  adopt(container); // the buttons use the system's button styles
  const outer = container.ownerDocument ?? document, win = outer.defaultView;
  const el = (tag, css, props) => { const e = Object.assign(outer.createElement(tag), props); if (css) e.style.cssText = css; return e; };
  let preset = presets.find(p => p[0] === size) ?? presets[0], land = landscape, full = false;
  const dims = () => (land ? [preset[1], preset[0]] : [preset[0], preset[1]]);

  const frame = el('iframe', `display:block;border:0;background:#fff;border-radius:${RADIUS}px;overflow:hidden`, {title});
  // `veil` is the stage's content: in place it is a plain box the device sits in; at full size it is the window-sized overlay
  const device = el('div', `background:#1c1c1e;border-radius:${RADIUS + BORDER}px;box-sizing:content-box;position:absolute;inset:0 auto auto 0;transform-origin:0 0`);
  device.append(frame);
  // at full size the Close control has a row of its own above the device, so it never covers a spot of the page inside
  const holder = el('div', 'display:contents');
  holder.append(device);
  const close = el('button', 'min-block-size:2.75rem', {type: 'button', className: 'x3-secondary', textContent: 'Close (Esc)'});
  const top = el('div', 'flex:none;display:none;justify-content:flex-end;padding:8px');
  top.append(close);
  const veil = el('div', 'position:relative');
  veil.append(top, holder);
  veil.setAttribute('role', 'group');
  veil.setAttribute('aria-label', title);
  const stage = el('div', 'position:relative;margin:0 auto');
  stage.append(veil);

  const bar = el('div', 'display:flex;flex-wrap:wrap;gap:6px 12px;justify-content:center;align-items:center;margin-block-end:8px;font-size:var(--x3-text-sm);color:var(--x3-fg-muted)');
  const group = el('div', 'display:flex;flex-wrap:wrap;gap:6px;align-items:center;justify-content:center;max-inline-size:100%');
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', 'Device size');
  group.style.flex = '0 1 auto'; // the label and the presets move together; a row too narrow for them wraps the presets, nothing is clipped
  group.append(Object.assign(el('span', 'white-space:nowrap'), {textContent: 'Width'}));
  // quiet chrome: the presets and Rotate are quiet toggles (their pressed state shows), Open full size is plain text
  const tool = (text, onclick, props, className = 'x3-quiet') => {
    const b = el('button', 'min-block-size:2.75rem', {type: 'button', className, textContent: text, ...props});
    b.addEventListener('click', onclick, {signal});
    return b;
  };
  const buttons = presets.map(p => {
    const b = tool(String(p[0]), () => { preset = p; layout(); }, {title: `${p[0]} × ${p[1]}`});
    b.style.minInlineSize = '2.75rem';
    group.append(b);
    return [p, b];
  });
  const rotate = tool('Rotate', () => { land = !land; watch(); layout(); }, {title: 'Swap width and height'});
  const open = tool('Open full size', () => setFull(true), {}, 'x3-plain');
  const note = el('span');
  bar.append(group, rotate, open, note);

  // the pane that scrolls this demo (the deck's panel), if any: the device must fit inside it
  const scroller = () => { for (let n = stage; n; n = n.parentNode ?? n.host) if (n.nodeType === 1 && /auto|scroll/.test(win.getComputedStyle(n).overflowY)) return n; return null; };
  // the height of everything stacked with the stage in the pane: its siblings, and its parents' siblings up to the container
  const others = () => {
    let sum = bar.offsetHeight + reserve();
    if (beside) return sum;
    for (let n = stage; n && n !== container; n = n.parentNode) {
      for (const sib of n.parentNode?.children ?? []) if (sib !== n && sib !== bar && sib.localName !== 'style') sum += sib.getBoundingClientRect().height + 12;
    }
    return sum;
  };
  let scale = 1;
  function layout() {
    const [w, h] = dims(), fw = w + 2 * BORDER, fh = h + 2 * BORDER;
    frame.style.inlineSize = `${w}px`;
    frame.style.blockSize = `${h}px`;
    device.style.padding = `${BORDER}px`;
    for (const [p, b] of buttons) b.setAttribute('aria-pressed', String(p === preset));
    rotate.setAttribute('aria-pressed', String(land));
    if (full) {
      // the whole device in the room under the Close row: real size, or scaled down to fit a smaller window
      veil.style.cssText = 'position:fixed;inset:0;z-index:2147483000;display:flex;flex-direction:column;overflow:auto;overscroll-behavior:contain;background:rgba(0,0,0,.72)';
      scale = Math.min(1, (win.innerWidth - 16) / fw, (win.innerHeight - top.offsetHeight - 8) / fh);
      holder.style.cssText = `position:relative;flex:none;margin:auto;inline-size:${fw * scale}px;block-size:${fh * scale}px`;
      device.style.cssText = `background:#1c1c1e;border-radius:${RADIUS + BORDER}px;box-sizing:content-box;padding:${BORDER}px;position:absolute;inset:0 auto auto 0;transform-origin:0 0;${scale < 1 ? `transform:scale(${scale})` : ''}`;
      note.textContent = '';
      return;
    }
    holder.style.cssText = 'display:contents';
    const host = container.host ?? container, pane = scroller();
    const availW = Math.max(120, Math.min(stage.parentElement?.clientWidth || 1e4, host.clientWidth || 1e4, pane?.clientWidth || 1e4) - 8);
    // the pane's height less everything else in it (the steps, the bar, the caption); never under 55% of the pane, which then scrolls
    const own = pane ? Math.max(pane.clientHeight * 0.55, pane.clientHeight - others() - 16) : 1e4;
    const availH = Math.max(200, Math.min(own, win.innerHeight * 0.9 - bar.offsetHeight - reserve()));
    scale = Math.min(1, availW / fw, availH / fh);
    veil.style.cssText = 'position:relative';
    device.style.cssText = `background:#1c1c1e;border-radius:${RADIUS + BORDER}px;box-sizing:content-box;padding:${BORDER}px;position:absolute;inset:0 auto auto 0;transform-origin:0 0;${scale < 1 ? `transform:scale(${scale})` : ''}`;
    stage.style.inlineSize = `${fw * scale}px`;
    stage.style.blockSize = `${fh * scale}px`;
    // a narrow screen shows the device far too small to use: the way to try it is full size, so that button leads
    const tiny = scale < 0.7;
    open.className = tiny ? 'x3-primary' : 'x3-plain';
    open.toggleAttribute('data-prominent', tiny);
    note.textContent = scale < 1 ? `Shown at ${Math.round(scale * 100)}% of real size${tiny ? ': open it full size to try it' : ''}` : '';
  }
  function setFull(on) {
    if (full === on) return;
    full = on;
    top.style.display = on ? 'flex' : 'none';
    veil.setAttribute('role', on ? 'dialog' : 'group');
    veil.setAttribute('aria-label', on ? `${title}, full size` : title);
    layout();
    (on ? close : open).focus({preventScroll: true});
  }
  close.addEventListener('click', () => setFull(false), {signal});
  const esc = e => { if (full && e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); setFull(false); } };
  win.addEventListener('keydown', esc, {signal});
  // keys typed in the page inside do not reach the outer window
  const watch = () => {
    try {
      frame.contentWindow.addEventListener('keydown', esc, {signal});
      for (const [k, v] of Object.entries(SAFE[land ? 'landscape' : 'portrait'])) frame.contentDocument.documentElement.style.setProperty(`--x3-inset-${k}`, `${v}px`);
    } catch { /* the frame navigated away */ }
  };
  frame.addEventListener('load', watch, {signal});

  let raf = 0; // lay out after the observer's turn: the device's own size changes the container's, and must never loop it
  const ro = new win.ResizeObserver(() => { raf ||= win.requestAnimationFrame(() => { raf = 0; if (!full) layout(); }); });
  stage.layout = () => {
    watch();
    layout();
    ro.observe(container.host ?? container);
    if (stage.parentElement) ro.observe(stage.parentElement);
    const pane = scroller();
    if (pane) ro.observe(pane);
  };
  const resized = () => { layout(); frame.contentWindow?.dispatchEvent(new win.Event('resize')); };
  win.addEventListener('resize', resized, {signal});
  signal.addEventListener('abort', () => { ro.disconnect(); win.cancelAnimationFrame(raf); });
  stage.scale = () => scale;
  stage.isFull = () => full;
  return {frame, stage, bar};
}
