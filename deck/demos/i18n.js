import {adopt} from './adopt.js';
import {explain} from './explain.js';
import {i18n} from '@3sln/x3';

// A podcast app's downloads panel with a language picker. The app's own words come from a catalogue
// the app adds; "Cancel", "Close" and "{#} items" are library text from the shipped catalogue; numbers
// and durations are formatted for the panel's locale. Changing `lang` and calling refresh() re-renders.
const APP = {es: {'demo.podcasts': {Downloads: 'Descargas', Language: 'Idioma', 'Episode {n}': 'Episodio {n}'}}};
const EPISODES = [{n: 12, secs: 3723, mb: 1234.5}, {n: 11, secs: 2710, mb: 96.25}];

export default driver => {
  driver.panel('Demo', (container, signal) => {
    adopt(container);
    const {steps, narrate} = explain(container);
    container.append(steps(
      'Set <b>Language</b> to Español. The app’s words come from its own catalogue; <b>Cancel</b>, <b>Close</b> and the item count come from the library’s, which loads the first time Spanish is needed.',
      'Compare the sizes and durations: separators and plurals follow the language too.',
      'Choose 日本語 or العربية: the library’s words come from those shipped catalogues, while the app’s own stay English because the app has no catalogue for them. Then choose Suomi: no catalogue ships for Finnish, so the library text is English, but numbers still use Finnish formatting.',
    ));
    const app = document.createElement('div');
    app.innerHTML = `<style>
        .pods{display:grid;gap:var(--x3-space-2);max-inline-size:28rem;padding:var(--x3-space-3);border:1px solid var(--x3-line);border-radius:var(--x3-radius-2)}
        .pods header,.pods li,.pods footer{display:flex;gap:var(--x3-space-2);align-items:center;justify-content:space-between;flex-wrap:wrap}
        .pods h4{margin:0} .pods ul{list-style:none;margin:0;padding:0;display:grid;gap:var(--x3-space-1)}
        .pods li span:last-child,.pods footer span{color:var(--x3-fg-muted)}
      </style>
      <div class="pods" lang="en">
        <header><h4></h4><label><span></span> <select>
          <option value="en">English</option><option value="es">Español</option><option value="ja">日本語</option><option value="ar">العربية</option><option value="fi">Suomi</option></select></label></header>
        <ul></ul>
        <footer><span></span><span><button class="x3-secondary"></button> <button class="x3-secondary"></button></span></footer>
      </div>`;
    container.append(app);
    const say = narrate();
    const pods = app.querySelector('.pods'), $ = s => pods.querySelector(s);
    const off = i18n.add('es', APP.es); // the app's own catalogue; off() removes it

    const fill = () => {
      const tr = i18n.for(pods, 'demo.podcasts'), lib = i18n.for(pods, 'x3ui');
      $('h4').textContent = tr('Downloads');
      $('label span').textContent = tr('Language');
      $('ul').replaceChildren(...EPISODES.map(e => {
        const li = document.createElement('li');
        li.innerHTML = '<span></span><span></span>';
        li.firstChild.textContent = tr('Episode {n}', {n: e.n});
        li.lastChild.textContent = `${i18n.duration(pods, e.secs)} · ${i18n.number(pods, e.mb, {maximumFractionDigits: 1})} MB`;
        return li;
      }));
      $('footer > span').textContent = String(lib('{#} items', {count: EPISODES.length}));
      const [cancel, close] = $('footer > span:last-child').children;
      cancel.textContent = i18n.text(cancel, t => t('Cancel'), 'x3ui');
      close.textContent = i18n.text(close, t => t('Close'), 'x3ui');
    };
    const stop = i18n.watch(pods, fill); // re-runs fill on refresh, and when a shipped catalogue arrives
    $('select').addEventListener('change', async e => {
      const lang = pods.lang = e.target.value;
      pods.dir = lang === 'ar' ? 'rtl' : 'ltr';
      i18n.refresh(pods); // lang changes are not detected: tell i18n
      await i18n.ready();
      if (pods.lang !== lang) return; // changed again meanwhile
      say(`Now ${i18n.locale(pods)}. ${lang === 'fi' ? 'No Finnish catalogue ships, so the English source text is the fallback.' : 'Every label re-rendered through the same lookup chain.'}`);
    }, {signal});
    fill();

    signal.addEventListener('abort', () => { stop(); off(); container.replaceChildren(); });
  });
};
