import {adopt} from './adopt.js';
import {explain} from './explain.js';

// A notification list. New rows play `enter` and dismissed rows play `exit` through the Web
// Animations API (ui.motion.play); the unread badge uses the same motion library from CSS
// (`animation: x3-pop …`, from the `anim` sheet).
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
        <button class="x3-secondary" id="add"><x3-icon key="add"></x3-icon>Simulate one</button></header>
        <ul></ul></section>`;
    const {hint} = explain(container);
    container.prepend(hint('Simulate and dismiss a few, then tick Reduced motion in Properties and compare.'));
    const $ = s => container.querySelector(s);
    const news = $('.news'), list = news.querySelector('ul'), badge = $('.badge');
    let n = 0;
    const row = text => Object.assign(document.createElement('li'), {innerHTML: `<span>${text}</span><button class="x3-quiet" aria-label="Dismiss"><x3-icon key="close"></x3-icon></button>`});
    list.append(row(NEWS[n++]));
    const count = () => {
      badge.textContent = list.children.length;
      badge.classList.remove('bump');
      void badge.offsetWidth; // restart the CSS animation
      badge.classList.add('bump');
    };
    $('#add').addEventListener('click', () => {
      const li = row(NEWS[n++ % NEWS.length]);
      list.prepend(li);
      ui.motion.play(li, 'enter');
      count();
    }, {signal});
    list.addEventListener('click', async e => {
      const li = e.target.closest?.('button')?.closest('li');
      if (!li || li.dataset.leaving) return;
      li.dataset.leaving = 'true';
      await ui.motion.play(li, 'exit').finished.catch(() => {});
      li.remove();
      count();
    }, {signal});
    const sub = reduced$.subscribe(v => news.style.setProperty('--x3-motion-scale', v ? '0' : ''));
    signal.addEventListener('abort', () => { sub.unsubscribe(); container.replaceChildren(); });
  });
};
