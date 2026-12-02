import {install} from '@3sln/ui';
import {ssr} from '@3sln/ui/ssr';
import '@3sln/ui/icons/material';

// install() into an iframe's own document: the semantic keys drawn by the active set, a set
// switcher (the --x3-icons chain plus refresh()), colour layers, pins, and a deliberately slow and
// a deliberately failing set to show :state(pending), :state(error) and retry.
const KEYS = ['close', 'back', 'more', 'check', 'add', 'search', 'menu', 'info', 'warning', 'error', 'play', 'pause', 'volume', 'mic',
  'bookmark', 'heart', 'star', 'bell', 'bell-dot', 'user', 'light', 'dark', 'settings', 'delete', 'share', 'calendar', 'keyboard', 'cloud-download'];

const page = `<style>
  body{margin:0;padding:12px;font-size:var(--x3-text-sm)}
  .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(5.5rem,1fr));gap:6px}
  .cell{display:grid;justify-items:center;gap:4px;padding:8px 4px;border-radius:8px;background:var(--x3-surface-2,#8881);font-size:11px}
  .row{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:10px 0}
  x3ui-icon:state(pending){outline:1px dashed #d90}
  x3ui-icon:state(error){outline:1px dashed #c33}
  .big{--x3-icon-size:2.5rem}
  .brand{--x3-icon-color:#b4532a;--x3-icon-color-2:#2a7fb4}
</style>
<div class="row" id="bar"></div>
<div class="grid" id="grid"></div>
<div class="row">Layers:
  <x3ui-icon class="brand big" key="bell-dot" label="Notifications"></x3ui-icon>
  <button class="x3-quiet" aria-label="Favourite" aria-pressed="false" id="fav"><x3ui-icon key="heart"></x3ui-icon></button>
  <button class="x3-quiet" aria-label="Bookmark" aria-pressed="true"><x3ui-icon key="bookmark"></x3ui-icon></button>
  Pins: <x3ui-icon key="lucide:audio-lines" class="big"></x3ui-icon><x3ui-icon key="material:notifications_off" class="big"></x3ui-icon>
  Text: <span style="font-size:22px">Aligned <x3ui-icon key="play"></x3ui-icon> to the cap height</span>
</div>
<div class="row" id="states">States:
  <x3ui-icon key="not-a-real-key"></x3ui-icon> unknown
  <x3ui-icon key="slow-one"></x3ui-icon> slow (pending after 100 ms)
  <x3ui-icon key="flaky-one" id="flaky"></x3ui-icon> fails <button id="retry" class="x3-secondary">Retry</button>
</div>
<div id="log" style="font:11px ui-monospace,monospace;opacity:.75"></div>`;

export default driver => {
  driver.panel('Demo', (container, signal) => {
    container.innerHTML = '<iframe style="inline-size:100%;block-size:520px;border:1px solid var(--x3-line);border-radius:var(--x3-radius-2)"></iframe>';
    const frame = container.querySelector('iframe');
    frame.srcdoc = `<!doctype html><html><head>${ssr.head()}</head><body>${page}</body></html>`;
    frame.addEventListener('load', () => {
      const doc = frame.contentDocument, ui = install(doc);
      const $ = id => doc.getElementById(id);
      const log = msg => { $('log').textContent = msg; };
      let broken = true;
      ui.icons.registerSet('demo-slow', {shards: {s: {keys: ['slow-one'], load: () => new Promise(r => setTimeout(() => r({'slow-one': 'M4 12h16M12 4v16'}), 1500))}}});
      ui.icons.registerSet('demo-flaky', {shards: {s: {keys: ['flaky-one'], load: async () => { if (broken) throw new Error('offline'); return {'flaky-one': 'M5 12l5 5L20 7'}; }}}});
      doc.documentElement.style.setProperty('--x3-icons', 'demo-slow, demo-flaky');
      $('grid').innerHTML = KEYS.map(k => `<div class="cell"><x3ui-icon key="${k}"></x3ui-icon>${k}</div>`).join('');
      $('bar').innerHTML = `Set: <select id="set"><option value="">lucide (default)</option><option value="material">material (Rounded)</option></select>
        <label>stroke <input id="stroke" type="range" min="1" max="3" step=".25" value="1.5"></label>
        <label>size <input id="size" type="range" min="14" max="40" value="20"></label>`;
      const apply = () => {
        const set = $('set').value;
        doc.documentElement.style.setProperty('--x3-icons', ['demo-slow', 'demo-flaky', set].filter(Boolean).join(', '));
        ui.icons.refresh(); // no CSS change event for custom properties
      };
      $('set').addEventListener('change', apply);
      $('stroke').addEventListener('input', e => doc.documentElement.style.setProperty('--x3-icon-stroke', `${e.target.value}px`));
      $('size').addEventListener('input', e => $('grid').style.setProperty('--x3-icon-size', `${e.target.value}px`));
      $('fav').addEventListener('click', e => { const b = e.currentTarget; b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true')); });
      $('retry').addEventListener('click', () => { broken = false; $('flaky').retry(); });
      doc.addEventListener('x3ui-icon-error', e => log(`x3ui-icon-error: ${JSON.stringify(e.detail)}`));
      signal.addEventListener('abort', () => ui.dispose());
    }, {once: true});
  });
};
