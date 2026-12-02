import {motion} from '@3sln/ui';
import {adopt} from './adopt.js';

// One definition, two outputs: the left box runs `el.animate(ui.motion.<name>)`,
// the right box runs the same motion from the `x3-<name>` @keyframes in the anim sheet.
export default driver => {
  const name$ = driver.property('Motion', {type: 'text', defaultValue: 'enter'});
  const reduced$ = driver.property('Reduced motion', {type: 'checkbox', defaultValue: false});
  const replay$ = driver.property('Replay (change this)', {type: 'range', min: 0, max: 100, defaultValue: 0});

  driver.panel('Demo', (container, signal) => {
    const host = document.createElement('div');
    container.append(host);
    const root = host.attachShadow({mode: 'open'});
    const state = {name: 'enter', reduced: false};
    const local = new CSSStyleSheet();
    local.replaceSync(`
      :host{display:block}
      .row{display:flex;gap:24px;padding:16px}
      figure{margin:0;text-align:center;font-size:var(--x3-text-sm,.875rem);color:var(--x3-fg-muted)}
      .box{width:96px;height:64px;margin-bottom:6px;border-radius:8px;background:var(--x3-accent)}
      .overflow{overflow:hidden;padding:8px}
      #note{font-size:var(--x3-text-sm,.875rem);color:var(--x3-fg-muted);padding-inline:16px}`);
    root.adoptedStyleSheets = [local];
    adopt(root);
    root.innerHTML = `<div class="row overflow">
      <figure><div class="box" id="waapi"></div>WAAPI</figure>
      <figure><div class="box" id="css"></div>@keyframes</figure></div>
      <p id="note"></p>`;
    const run = () => {
      const name = state.name;
      const note = root.getElementById('note');
      if (!motion.names.includes(name)) {
        note.textContent = `Unknown motion. Try: ${motion.names.join(', ')}`;
        return;
      }
      const scale = state.reduced ? '0' : '';
      document.documentElement.style.setProperty('--x3-motion-scale', scale);
      const w = root.getElementById('waapi');
      const c = root.getElementById('css');
      w.getAnimations().forEach(a => a.cancel());
      motion.play(w, name);
      c.style.animation = 'none';
      void c.offsetWidth;
      c.style.animation = `${motion.shorthand(name)}`;
      note.textContent = state.reduced ? 'Reduced: movement removed, opacity kept (WAAPI side; the CSS side follows prefers-reduced-motion).' : '';
    };
    const subs = [
      name$.subscribe(v => { state.name = v || 'enter'; run(); }),
      reduced$.subscribe(v => { state.reduced = !!v; run(); }),
      replay$.subscribe(run),
    ];
    signal.addEventListener('abort', () => {
      subs.forEach(s => s.unsubscribe());
      document.documentElement.style.removeProperty('--x3-motion-scale');
      container.replaceChildren();
    });
  });
};
