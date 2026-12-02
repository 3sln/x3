import '@3sln/ui/icons/material';
import {adopt} from './adopt.js';
import {explain} from './explain.js';

// A podcast player's controls. The markup names meanings (play, heart, bell-dot), never glyphs;
// the --x3-icons chain on the player picks the drawings, so switching sets is one property.
const btn = (key, label, extra = '', cls = '') => `<button class="x3-quiet${cls}" aria-label="${label}"${extra}><x3ui-icon key="${key}"></x3ui-icon></button>`;

export default driver => {
  const set$ = driver.property('Icon set (lucide or material)', {type: 'text', defaultValue: 'lucide'});
  const stroke$ = driver.property('Stroke (tenths of a px)', {type: 'range', min: 10, max: 30, defaultValue: 15});
  driver.panel('Player', (container, signal) => {
    const ui = adopt(container);
    container.innerHTML = `<style>
        .pl{display:grid;gap:var(--x3-space-3);max-inline-size:30rem;padding:var(--x3-space-4);border-radius:var(--x3-radius-card);background:var(--x3-surface-1);border:1px solid var(--x3-line)}
        .pl .top{display:flex;align-items:center;gap:var(--x3-space-3)}.pl .top div{flex:1}
        .pl .art{display:grid;place-items:center;inline-size:3rem;block-size:3rem;border-radius:var(--x3-radius-full);background:var(--x3-accent-soft);color:var(--x3-accent-soft-ink)}
        .pl .meta{font-size:var(--x3-text-sm);color:var(--x3-fg-muted)}
        .pl .ctl{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:var(--x3-space-1)}
        .pl .bell{--x3-icon-color-2:var(--x3-danger-text);--x3-icon-fill-2:var(--x3-danger-text)}
      </style>
      <div class="pl"><div class="top"><span class="art"><x3ui-icon key="headphones"></x3ui-icon></span>
          <div><strong>Designing for thumbs</strong><div class="meta"><x3ui-icon key="clock"></x3ui-icon> 38 min · Episode 12</div></div>
          ${btn('bell-dot', 'Notifications, 2 new', '', ' bell')}</div>
        <div class="ctl">${btn('heart', 'Favourite', ' aria-pressed="false" data-toggle')}${btn('skip-back', 'Back 15 seconds')}
          <button class="x3-primary x3-round" aria-label="Play" id="play"><x3ui-icon key="play"></x3ui-icon></button>
          ${btn('skip-forward', 'Forward 30 seconds')}${btn('download', 'Download')}${btn('share', 'Share')}</div></div>`;
    const {steps, narrate} = explain(container);
    container.prepend(steps(
      'Set Icon set to <b>material</b> in Properties: every icon redraws, because the markup says <code>key="play"</code>, not a vendor glyph name.',
      'Press the heart: <code>aria-pressed="true"</code> turns on its solid layer, so the same icon fills in.',
      'Look at the bell: its dot is the accent layer, coloured with <code>--x3-icon-color-2</code>. The clock in the meta line sits on the text\'s cap height.',
    ));
    const say = narrate();
    const pl = container.querySelector('.pl');
    pl.addEventListener('click', e => {
      const b = e.target.closest?.('button');
      if (b?.id === 'play') {
        const playing = b.getAttribute('aria-label') === 'Play';
        b.setAttribute('aria-label', playing ? 'Pause' : 'Play');
        b.querySelector('x3ui-icon').setAttribute('key', playing ? 'pause' : 'play');
        say(`Swapped key="${playing ? 'pause' : 'play'}" and the aria-label with it: the label, not the icon, is what a screen reader announces.`);
      } else if (b?.hasAttribute('data-toggle')) {
        const on = b.getAttribute('aria-pressed') !== 'true';
        b.setAttribute('aria-pressed', String(on));
        say(on ? 'aria-pressed="true" set --x3-icon-fill, so the heart\'s solid layer filled. No second icon needed.' : 'Back to the outline.');
      }
    }, {signal});
    const subs = [
      set$.subscribe(v => {
        const set = (v || '').trim() === 'material' ? 'material' : '';
        pl.style.setProperty('--x3-icons', set);
        ui.icons.refresh(pl); // a custom property change fires no event: ask icons to re-resolve
        say(set ? 'Now drawn by Material Symbols, loaded on first use.' : '');
      }),
      stroke$.subscribe(v => pl.style.setProperty('--x3-icon-stroke', `${(v || 15) / 10}px`)),
    ];
    signal.addEventListener('abort', () => { subs.forEach(s => s.unsubscribe()); container.replaceChildren(); });
  });
};
