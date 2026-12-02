import {playwrightLauncher} from '@web/test-runner-playwright';

// Real input for gesture tests. Chromium: CDP Input.dispatchTouchEvent (real touch
// pointers, multi-touch). Firefox has no touch injection in Playwright, so tests fall
// back to real mouse input there (command `mouse`).
const touches = new Map(); // session id -> Map(touchId -> {x, y})
const cdps = new Map();
function inputPlugin() {
  return {
    name: 'gesture-input',
    async executeCommand({command, payload, session}) {
      if (command !== 'touch' && command !== 'mouse' && command !== 'media') return undefined;
      const page = session.browser.getPage(session.id);
      if (command === 'media') { await page.emulateMedia(payload); return true; } // e.g. {forcedColors: 'active'}
      if (command === 'mouse') {
        const {type, x, y} = payload;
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

// Real browsers for DOM modules (D043). WebKit is unavailable locally.
export default {
  files: ['test/dom/**/*.test.js'],
  rootDir: '../..', // the shadow-root/RTL pass imports the deck demos (deck/demos/)
  // X3_BUILD=default runs the suite against the default (production) build: dev-only checks are folded away.
  nodeResolve: {exportConditions: process.env.X3_BUILD === 'default' ? [] : ['development']},
  browsers: [playwrightLauncher({product: 'chromium'}), playwrightLauncher({product: 'firefox'})],
  plugins: [inputPlugin()],
  // Real mouse/keyboard input reaches only one page at a time in Firefox, so test
  // files run one at a time per browser (D070).
  concurrency: 1,
  testFramework: {config: {timeout: '5000'}},
};
