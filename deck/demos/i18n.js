import {adopt} from './adopt.js';
import {i18n} from '@3sln/ui';

// One label, resolved per element through the chain. Change the lang to see the
// shipped catalogue arrive lazily and the labels refresh themselves.
export default driver => {
  const lang$ = driver.property('lang', {type: 'text', defaultValue: 'es'});
  const override$ = driver.property('App override for Close', {type: 'text', defaultValue: ''});

  driver.panel('Demo', (container, signal) => {
    adopt(container);
    const host = document.createElement('div');
    container.append(host);
    const root = host.attachShadow({mode: 'open'});
    adopt(root);
    root.innerHTML = `<style>.row{display:flex;flex-wrap:wrap;gap:8px 12px;padding:12px;font-size:var(--x3-text-sm);align-items:center}.row span,.row code{white-space:nowrap;color:var(--x3-fg-muted)}</style>
      <div class="row"><button class="x3-secondary" id="close"></button><button class="x3-secondary" id="cancel"></button><span id="count"></span><span id="time"></span><code id="loc"></code></div>`;
    const $ = id => root.getElementById(id);
    const fill = () => {
      $('close').textContent = i18n.text($('close'), tr => tr('Close'), 'x3ui');
      $('cancel').textContent = i18n.text($('cancel'), tr => tr('Cancel'), 'x3ui');
      $('count').textContent = String(i18n.for(host, 'x3ui')('{#} items', {count: 1234}));
      $('time').textContent = i18n.duration(host, 3723);
      $('loc').textContent = i18n.locale(host);
    };
    let override = '';
    const offs = ['en', 'es'].map(l => i18n.add(l, (scope, id) => (scope === 'x3ui' && id === 'Close' && override) || undefined));
    const stops = [i18n.watch(host, fill)];
    const subs = [
      lang$.subscribe(v => { host.lang = v || 'en'; fill(); i18n.refresh(root); }),
      override$.subscribe(v => { override = v; fill(); }),
    ];
    signal.addEventListener('abort', () => {
      stops.forEach(s => s());
      offs.forEach(o => o());
      subs.forEach(s => s.unsubscribe());
      container.replaceChildren();
    });
  });
};
