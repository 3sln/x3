import {adopt} from './adopt.js';
// Theme generator demo: seeds in, live preview and contrast report out.
// Imports the generator by relative path: the deck does not depend on @3sln/ui yet.
import {deriveTheme, themeCss, schemesFor} from '../../packages/ui/src/theme/index.js';

export default driver => {
  const accent$ = driver.property('Accent', {type: 'text', defaultValue: '#c8581f'});
  const bg$ = driver.property('Ground (one fixed scheme; blank = light + dark)', {type: 'text', defaultValue: ''});
  const more$ = driver.property('More contrast', {type: 'boolean', defaultValue: false});

  driver.panel('Preview', (container, signal) => {
    adopt(container);
    const style = document.createElement('style');
    const scope = document.createElement('div');
    scope.className = 'theme-demo';
    const report = document.createElement('pre');
    report.style.cssText = 'font-size:13px;color:var(--x3-fg-muted);white-space:pre-wrap;margin:0;';
    container.append(style, scope, report);

    const state = {accent: '#c8581f', bg: '', more: false};
    const render = () => {
      let input;
      try {
        input = state.bg.trim() ? {seeds: {bg: state.bg.trim(), accent: state.accent}} : {seeds: schemesFor(state.accent)};
        const css = themeCss(input, '.theme-demo');
        style.textContent = `${css}.theme-demo{--x3-contrast:${state.more ? 1 : 0};background:var(--x3-bg);color:var(--x3-fg);padding:16px;border-radius:8px;display:grid;gap:8px}`
          + '.theme-demo>*{padding:8px 12px;border-radius:6px}'
          + '.theme-demo .s{background:var(--x3-surface-2)}.theme-demo .m{color:var(--x3-fg-muted)}'
          + '.theme-demo .b{background:var(--x3-accent);color:var(--x3-accent-ink);border:0;font:inherit}'
          + '.theme-demo .l{color:var(--x3-accent-text)}.theme-demo .d{background:var(--x3-danger);color:var(--x3-danger-ink)}';
        scope.innerHTML = '<div>Body text on the ground</div><div class="s">Surface, with <span class="l">an accent link</span></div>'
          + '<div class="m">Secondary text</div><button class="b">Primary action</button><div class="d">Destructive action</div>';
        const t = deriveTheme(input, {contrast: state.more ? 'more' : 'normal'});
        const reports = t.scheme === 'light-dark' ? [['light', t.light.report], ['dark', t.dark.report]] : [[t.scheme, t.report]];
        report.textContent = reports.map(([n, r]) => {
          const fails = r.pairs.filter(p => !p.pass).length;
          return `${n}: ${r.pairs.length - fails}/${r.pairs.length} pairs pass, fg ${r.fg}:1, accent-text ${r.accentText}:1${r.warnings.map(w => `\n  ! ${w}`).join('')}`;
        }).join('\n');
      } catch (e) {
        report.textContent = String(e.message);
      }
    };
    const subs = [
      accent$.subscribe(v => { state.accent = v; render(); }),
      bg$.subscribe(v => { state.bg = v; render(); }),
      more$.subscribe(v => { state.more = !!v; render(); }),
    ];
    signal.addEventListener('abort', () => { subs.forEach(s => s.unsubscribe()); container.replaceChildren(); });
  });
};
