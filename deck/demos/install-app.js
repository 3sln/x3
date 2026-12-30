import {adopt} from './adopt.js';
import {explain} from './explain.js';
import * as installApp from '@3sln/x3/install-app';

// The offer as a sheet, as a card in the page, and the steps, for a browser picked from a list instead of the one you are in. "Chrome or Edge" stands in for a
// browser with an install dialog of its own: the demo sends the event such a browser sends, and nothing is installed.
const BROWSERS = [
  ['ios-safari', 'Safari on iPhone'], ['ios-safari-18', 'Safari on iPhone, before iOS 26'], ['ipad-safari', 'Safari on iPad'],
  ['ios-chrome', 'Chrome on iPhone'], ['ios-edge', 'Edge on iPhone'], ['ios-firefox', 'Firefox on iPhone'],
  ['android-firefox', 'Firefox on Android'], ['mac-safari', 'Safari on a Mac'], ['', 'Chrome or Edge (has its own dialog)'],
];
const ICON = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 44 44"><rect width="44" height="44" fill="#4a6cf0"/><path d="M12 24l7 7 13-17" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>')}`;

export default driver => {
  driver.panel('Install offer', (container, signal) => {
    const ui = adopt(container), {hint} = explain(container), win = container.ownerDocument.defaultView;
    container.innerHTML = `<style>.ia{display:grid;gap:var(--x3-space-4);max-inline-size:28rem;padding:var(--x3-space-3)}.ia label{display:grid;gap:var(--x3-space-2)}.ia output{color:var(--x3-fg-muted);font-size:var(--x3-text-sm)}</style>
      <div class="ia"><label>Browser<select>${BROWSERS.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></label><div><button class="x3-primary" id="save">Save a receipt</button></div><div class="at"></div><output></output></div>`;
    container.prepend(hint('Pick a browser, then save a receipt: the offer comes up after it. An app asks once; here, every time. Below is the same offer as a card.'));
    const $ = s => container.querySelector(s);
    let d = null;
    const start = () => {
      d?.dispose();
      ui.prefs.set('install.dismissed', false);
      const platform = $('select').value || null;
      d = installApp.install(ui, {name: 'Tally', icon: ICON, platform, reasons: ['Works offline', 'Opens like any other app']});
      ui.prefs.set('install.dismissed', false);
      $('output').textContent = '';
      if (!platform) {
        const e = new Event('beforeinstallprompt', {cancelable: true});
        e.prompt = async () => { $('output').textContent = 'The browser’s own install dialog opens here.'; };
        e.userChoice = Promise.resolve({outcome: 'dismissed'});
        win.dispatchEvent(e);
      }
      d.card($('.at'));
    };
    $('#save').addEventListener('click', async () => {
      if (d.state.getValue() === 'unavailable') start();
      ui.prefs.set('install.dismissed', false);
      await d.offer();
      start();
    }, {signal});
    $('select').addEventListener('change', start, {signal});
    start();
    signal.addEventListener('abort', () => { d?.dispose(); container.replaceChildren(); });
  });
};
