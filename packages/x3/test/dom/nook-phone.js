// Test helper: a nook in an iframe of a given size, at the page's top-left corner (so a point in the iframe is the same
// point on the page: real touch input lands on it). The page inside is its own window: its own viewport (portrait or
// landscape on demand), safe-area insets and focus. The handle is the large circle unless `handle` says otherwise (a
// `nook.handle` preference): the gesture, position and menu tests press its visible part; nook-handle.test.js covers the default dot.
import {install} from '../../src/core/install.js';
import {install as installNook} from '../../src/compositions/nook/index.js';

const frames = (n = 3) => new Promise(r => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); });

export async function phone(w, h, {on = true, app = 'ph', hand, input, handle = 'large'} = {}) {
  const fr = document.createElement('iframe');
  fr.style.cssText = `position:fixed;left:0;top:0;border:0;inline-size:${w}px;block-size:${h}px;z-index:99999;background:#fff`;
  fr.srcdoc = '<!doctype html><body style="margin:0"><main style="block-size:100vh"><input id="field"></main></body>';
  const loaded = new Promise(r => fr.addEventListener('load', r, {once: true}));
  document.body.append(fr);
  await loaded;
  const doc = fr.contentDocument, win = fr.contentWindow, ui = install(doc, {app, input});
  const nook = installNook(ui);
  const f = doc.createElement('x3-nook-frame');
  f.setAttribute('app', app);
  if (!on) f.setAttribute('optional', '');
  if (hand) f.setAttribute('hand', hand);
  doc.body.append(f);
  await f.setPref({hinted: true, handle, ...(on ? {} : {enabled: false})});
  await frames(2);
  const size = (nw, nh) => { fr.style.inlineSize = `${nw}px`; fr.style.blockSize = `${nh}px`; return frames(3); };
  const dispose = async () => {
    f.remove();
    nook.dispose();
    fr.remove();
    for (const k of Object.keys(localStorage)) if (k.startsWith(`x3:v1:app:${app}:`)) localStorage.removeItem(k);
    await frames(2);
  };
  return {fr, doc, win, ui, nook, f, size, dispose, handle: () => f.root.querySelector('.handle'), key: (key, init = {}) => win.dispatchEvent(new win.KeyboardEvent('keydown', {key, bubbles: true, cancelable: true, composed: true, ...init}))};
}
