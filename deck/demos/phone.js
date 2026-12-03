// Demo-local helper (not library API): a phone-shaped iframe that fits its pane. The page inside sees the phone's
// real width (so the nook counts its quick slots by it); the phone is scaled down only when the pane is smaller,
// and a width toggle (320, 390, 430) shows the 4, 5 and 6 slot cases.
//
//   const {phone, stage, pick} = phoneStage(container, signal, {title, natural: 424, widths: [320, 390, 430], width: 390});
//   container.append(pick, stage);   // `pick` is the width toggle (omitted when there is one width)
//   stage.layout();                  // after the elements are in the page
const BORDER = 16;

export function phoneStage(container, signal, {title, natural = 424, widths = [320, 390, 430], width = 390} = {}) {
  const outer = container.ownerDocument ?? document, win = outer.defaultView;
  const phone = outer.createElement('iframe'), stage = outer.createElement('div'), pick = outer.createElement('div');
  phone.title = title;
  phone.style.cssText = `display:block;box-sizing:border-box;inline-size:${width + BORDER}px;block-size:${natural}px;border:8px solid #1c1c1e;border-radius:28px;background:#fff;position:absolute;inset:0 auto auto 0;transform-origin:0 0`;
  stage.style.cssText = 'position:relative;margin:0 auto';
  stage.append(phone);
  pick.setAttribute('role', 'group');
  pick.setAttribute('aria-label', 'Phone width');
  pick.style.cssText = 'display:flex;gap:6px;justify-content:center;align-items:center;margin-block-end:8px;font-size:var(--x3-text-sm);color:var(--x3-fg-muted)';
  pick.append('Phone width');
  const buttons = widths.map(w => {
    const b = outer.createElement('button');
    b.type = 'button';
    b.className = 'x3-secondary';
    b.textContent = String(w);
    b.style.minBlockSize = '2.75rem';
    b.addEventListener('click', () => { width = w; layout(); }, {signal});
    pick.append(b);
    return [w, b];
  });
  // the pane that scrolls this demo (the deck's panel), if any: the phone must fit inside it
  const scroller = () => { for (let n = stage; n; n = n.parentNode ?? n.host) if (n.nodeType === 1 && /auto|scroll/.test(win.getComputedStyle(n).overflowY)) return n; return null; };
  const layout = () => {
    const host = container.host ?? container, pane = scroller();
    const availW = Math.max(200, Math.min(host.clientWidth || 1e4, pane?.clientWidth || 1e4) - 8);
    const availH = pane ? Math.max(200, pane.clientHeight - pick.offsetHeight - 16) : Infinity;
    const k = Math.min(1, availW / (width + BORDER), availH / natural);
    phone.style.inlineSize = `${width + BORDER}px`;
    phone.style.transform = k < 1 ? `scale(${k})` : '';
    stage.style.inlineSize = `${(width + BORDER) * k}px`;
    stage.style.blockSize = `${natural * k}px`;
    for (const [w, b] of buttons) b.setAttribute('aria-pressed', String(w === width));
  };
  const ro = new win.ResizeObserver(layout);
  stage.layout = () => {
    layout();
    ro.observe(container.host ?? container);
    const pane = scroller();
    if (pane) ro.observe(pane);
  };
  signal.addEventListener('abort', () => ro.disconnect());
  if (widths.length < 2) pick.hidden = true;
  return {phone, stage, pick};
}
