import {adopt} from './adopt.js';
import {explain} from './explain.js';

// A notification list. New rows play `enter` and dismissed rows play `exit` through the Web
// Animations API (ui.motion.play); the unread badge uses the same motion library from CSS
// (`animation: x3-pop …`, from ui.css.anim).
const NEWS = ['Ana commented on "Quarterly notes"', 'Your export is ready', 'Ben shared "Trip plan"', 'Weekly summary is ready'];

export default driver => {
  const reduced$ = driver.property('Reduced motion', {type: 'checkbox', defaultValue: false});
  driver.panel('Notifications', (container, signal) => {
    const ui = adopt(container);
    container.innerHTML = `<style>
        .news{max-inline-size:28rem}.news header{display:flex;align-items:center;gap:var(--x3-space-2)}
        .news .badge{min-inline-size:1.5rem;padding-inline:var(--x3-space-1);border-radius:var(--x3-radius-full);text-align:center;
          font-size:var(--x3-text-xs);background:var(--x3-surface-inverse);color:var(--x3-fg-inverse)}
        .news .badge.bump{animation:${ui.motion.shorthand('pop')}}
        .news header button{margin-inline-start:auto}
        .news ul{margin:var(--x3-space-2) 0 0;padding:0;list-style:none;display:grid;gap:var(--x3-space-1)}
        .news li{display:flex;align-items:center;gap:var(--x3-space-2);padding-inline-start:var(--x3-space-3);border-radius:var(--x3-radius-2);background:var(--x3-surface-2)}
        .news li span{flex:1}.news ul:empty::after{content:'All caught up.';color:var(--x3-fg-muted)}
      </style>
      <section class="news"><header><strong>Notifications</strong><span class="badge">1</span>
        <button class="x3-secondary" id="add"><x3ui-icon key="add"></x3ui-icon>Simulate one</button></header>
        <ul></ul></section>`;
    const {steps, narrate} = explain(container);
    container.prepend(steps(
      'Press <b>Simulate one</b>: the row plays <code>enter</code> and the badge plays <code>pop</code> from CSS.',
      'Dismiss a row with <b>×</b>: it plays <code>exit</code> and is removed when the animation finishes.',
      'Tick <b>Reduced motion</b> in Properties and repeat: the same calls keep the fade and drop the movement. The CSS badge follows only the OS setting, because a media query cannot read <code>--x3-motion-scale</code>.',
    ));
    const say = narrate();
    const $ = s => container.querySelector(s);
    const news = $('.news'), list = news.querySelector('ul'), badge = $('.badge');
    let n = 0;
    const row = text => Object.assign(document.createElement('li'), {innerHTML: `<span>${text}</span><button class="x3-quiet" aria-label="Dismiss"><x3ui-icon key="close"></x3ui-icon></button>`});
    list.append(row(NEWS[n++]));
    const count = () => {
      badge.textContent = list.children.length;
      badge.classList.remove('bump');
      void badge.offsetWidth; // restart the CSS animation
      badge.classList.add('bump');
    };
    const how = () => (ui.motion.reduced(news) ? ' Motion is reduced, so only the fade remains.' : '');
    $('#add').addEventListener('click', () => {
      const li = row(NEWS[n++ % NEWS.length]);
      list.prepend(li);
      ui.motion.play(li, 'enter');
      count();
      say(`ui.motion.play(row, 'enter'): it rises and fades in, timed by the --x3-duration and --x3-ease tokens.${how()}`);
    }, {signal});
    list.addEventListener('click', async e => {
      const li = e.target.closest?.('button')?.closest('li');
      if (!li || li.dataset.leaving) return;
      li.dataset.leaving = 'true';
      await ui.motion.play(li, 'exit').finished.catch(() => {});
      li.remove();
      count();
      say(`ui.motion.play(row, 'exit'), then remove it once animation.finished resolves.${how()}`);
    }, {signal});
    const sub = reduced$.subscribe(v => news.style.setProperty('--x3-motion-scale', v ? '0' : ''));
    signal.addEventListener('abort', () => { sub.unsubscribe(); container.replaceChildren(); });
  });
};
