import {playwrightLauncher} from '@web/test-runner-playwright';
import {inflateSync} from 'node:zlib';

/** The [r, g, b] of a 1x1 PNG (what a one-pixel screenshot is): IHDR's colour type, then the one filtered row. */
function pixelOf(png) {
  let at = 8, type = 2;
  const data = [];
  while (at < png.length) {
    const len = png.readUInt32BE(at), name = png.toString('ascii', at + 4, at + 8);
    if (name === 'IHDR') type = png[at + 8 + 9];
    if (name === 'IDAT') data.push(png.subarray(at + 8, at + 8 + len));
    at += 12 + len;
  }
  const row = inflateSync(Buffer.concat(data)); // filter byte, then the pixel (with no neighbours every filter leaves it as is)
  return type === 0 || type === 4 ? [row[1], row[1], row[1]] : [row[1], row[2], row[3]];
}

// Real input for gesture tests. Chromium: CDP Input.dispatchTouchEvent (real touch
// pointers, multi-touch). Firefox has no touch injection in Playwright, so tests fall
// back to real mouse input there (command `mouse`).
const touches = new Map(); // session id -> Map(touchId -> {x, y})
const cdps = new Map();
function inputPlugin() {
  return {
    name: 'gesture-input',
    async executeCommand({command, payload, session}) {
      if (command !== 'touch' && command !== 'mouse' && command !== 'media' && command !== 'ax' && command !== 'pixel') return undefined;
      const page = session.browser.getPage(session.id);
      if (command === 'media') { await page.emulateMedia(payload); return true; } // e.g. {forcedColors: 'active'}
      if (command === 'pixel') return pixelOf(await page.screenshot({clip: {x: payload.x, y: payload.y, width: 1, height: 1}, animations: 'disabled'})); // [r, g, b] at a point of the page
      if (command === 'ax') { // Chromium's accessibility node for a selector in the test page: {role, name, description, value, min, max}; false elsewhere
        if (session.browser.type !== 'playwright' || page.context().browser()?.browserType().name() !== 'chromium') return false;
        const cdp = await page.context().newCDPSession(page);
        try {
          const {root} = await cdp.send('DOM.getDocument');
          const {nodeId} = await cdp.send('DOM.querySelector', {nodeId: root.nodeId, selector: payload.selector});
          const [n] = (await cdp.send('Accessibility.getPartialAXTree', {nodeId, fetchRelatives: false})).nodes;
          const prop = name => n.properties?.find(p => p.name === name)?.value.value;
          return {role: n.role?.value, name: n.name?.value, description: n.description?.value, value: n.value?.value, min: prop('valuemin'), max: prop('valuemax')};
        } finally { await cdp.detach(); }
      }
      if (command === 'mouse') {
        const {type, x, y, button} = payload;
        if (type === 'wheel') { await page.mouse.move(x, y); await page.mouse.wheel(payload.dx ?? 0, payload.dy ?? 0); return true; } // a real wheel turn over a point
        if (type === 'click') { await page.mouse.click(x, y, {button}); return true; } // move, press and release in one go: no round trip for a hover timer to race
        await page.mouse.move(x, y);
        if (type === 'down') await page.mouse.down();
        if (type === 'up') await page.mouse.up();
        return true;
      }
      let cdp = cdps.get(page);
      if (!cdp) { cdp = await page.context().newCDPSession(page); cdps.set(page, cdp); }
      const pts = touches.get(session.id) ?? touches.set(session.id, new Map()).get(session.id);
      const {type, id, x, y} = payload; // type: down | move | up | cancel
      const list = () => [...pts].map(([i, p]) => ({id: i, x: p.x, y: p.y}));
      if (type === 'down') { pts.set(id, {x, y}); await cdp.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: list()}); }
      if (type === 'move') { pts.set(id, {x, y}); await cdp.send('Input.dispatchTouchEvent', {type: 'touchMove', touchPoints: list()}); }
      if (type === 'up') {
        const before = list();
        pts.delete(id);
        await cdp.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: before.filter(p => p.id !== id)});
      }
      if (type === 'cancel' && pts.size) { pts.clear(); await cdp.send('Input.dispatchTouchEvent', {type: 'touchCancel', touchPoints: []}); }
      return true;
    },
  };
}

// web-test-runner sends each file's results through structuredClone (its web-socket `stable()`). A failing
// assertion whose actual or expected value is an element, a function or anything holding one (a cell, a claim)
// throws DataCloneError there, the results never arrive, and the file sits until the 120 s testsFinishTimeout
// instead of failing. For that one caller only, retry with a plain copy (functions and nodes as text).
const cloneSafe = `<script>(() => {
  const clone = structuredClone;
  const plain = (v, seen) => {
    if (typeof v === 'function') return \`[Function \${v.name || 'anonymous'}]\`;
    if (v === null || typeof v !== 'object') return v;
    if (typeof Node === 'function' && v instanceof Node) return \`<\${v.nodeName.toLowerCase()}\${v.id ? '#' + v.id : ''}\${v.className && typeof v.className === 'string' ? '.' + v.className.trim().split(/\\s+/).join('.') : ''}>\`;
    if (seen.has(v)) return '[Circular]';
    seen.add(v);
    try { return clone(v); } catch { /* holds something uncloneable: copy by hand */ }
    if (Array.isArray(v)) return v.map(x => plain(x, seen));
    const o = {};
    for (const k of Object.keys(v)) o[k] = plain(v[k], seen);
    return o;
  };
  globalThis.structuredClone = function (v, opts) {
    try { return clone(v, opts); } catch (e) {
      if (!String(new Error().stack).includes('__web-dev-server__web-socket')) throw e;
      return clone(plain(v, new WeakSet()), opts);
    }
  };
})();</script>`;

// Real browsers for DOM modules (D043). One file in one browser: `X3_BROWSER=firefox bunx web-test-runner --files test/dom/nook.test.js`. WebKit is unavailable locally.
export default {
  files: ['test/dom/**/*.test.js'],
  rootDir: '../..', // the shadow-root/RTL pass imports the deck demos (deck/demos/)
  nodeResolve: true,
  browsers: (process.env.X3_BROWSER ? process.env.X3_BROWSER.split(',') : ['chromium', 'firefox']).map(product => playwrightLauncher({product})), // X3_BROWSER=firefox narrows a run
  plugins: [inputPlugin()],
  // Real mouse/keyboard input reaches only one page at a time in Firefox, so test
  // files run one at a time per browser (D070).
  concurrency: 1,
  testFramework: {config: {timeout: '5000'}},
  testRunnerHtml: framework => `<!DOCTYPE html><html><head>${cloneSafe}</head><body><script type="module" src="${framework}"></script></body></html>`,
};
