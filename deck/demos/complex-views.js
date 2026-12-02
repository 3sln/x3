import {adopt} from './adopt.js';
import {explain} from './explain.js';

// An audiobook timeline. Its sideways scroll is the point: the first part of it shrinks the track
// headers (CSS scroll-driven animation; a scroll listener feeds the same CSS where unsupported).
// Clips hint at state with an icon and a tint; the detail opens on tap. Clips pick what to show
// from their own width (container queries), so zoom and density need no script.
const TRACKS = [
  ['Narration', [[0, 11, 'Opening'], [12, 9, 'The ledger', 'warning', ['Pace is 18% faster than the scene', 'Breath at 0:17 is clipped']],
    [22, 14, 'The road east', 'modified', ['Text changed after this take']], [37, 12, 'Larrow'], [50, 9, 'Smoke', 'error', ['Narration failed: the provider timed out']]]],
  ['Ambience', [[0, 21, 'Market crowd'], [24, 30, 'Wind, open road']]],
  ['Music', [[4, 18, 'Theme (bed)', 'modified', ['Fade-out edited']], [40, 18, 'Theme reprise']]],
  ['Effects', [[9, 2, 'Door', 'warning', ['Not linked to a passage']], [31, 3, 'Hooves'], [52, 2, 'Bell']]],
];
const ICON = {error: 'error', warning: 'warning', modified: 'edit'};
const RANK = [undefined, 'modified', 'warning', 'error'];
const time = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const glyph = (st, cls = 'cv-glyph') => st ? `<x3ui-icon class="${cls}" data-state="${st}" key="${ICON[st]}"></x3ui-icon>` : '';

const STYLE = `
.cv{container:cv/inline-size;border:1px solid var(--x3-line);border-radius:var(--x3-radius-2);overflow:hidden;font-size:var(--x3-text-sm)}
.cv[data-phone]{max-inline-size:22rem}
.cv-bar{display:flex;align-items:center;gap:var(--x3-space-2);padding:var(--x3-space-1) var(--x3-space-2);border-block-end:1px solid var(--x3-line)}
.cv-bar h3{flex:1;min-inline-size:0;margin:0;font-size:inherit;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cv-bar input{inline-size:5rem}
.cv-scroll{--head:10rem;--head-min:6rem;--px:var(--cv-zoom,1rem);overflow-x:auto;overscroll-behavior-inline:contain}
@container cv (width < 40rem){.cv-scroll{--head:7rem;--head-min:max(2.75rem,var(--x3-hit))}}
.cv-row{display:grid;grid-template-columns:var(--head) calc(60 * var(--px));inline-size:max-content;min-inline-size:100%;min-block-size:var(--x3-row-h)}
.cv-row+.cv-row{border-block-start:1px solid var(--x3-line)}
.cv-head{position:sticky;inset-inline-start:0;z-index:1;box-sizing:border-box;inline-size:var(--head);container:cvhead/inline-size;
  display:flex;align-items:center;padding-inline-end:var(--x3-space-1);background:var(--x3-bg);border-inline-end:1px solid var(--x3-line)}
@supports (animation-timeline:scroll()){.cv-head{animation:cv-head linear both;animation-timeline:scroll(nearest inline);animation-range:0 calc(var(--head) - var(--head-min))}}
@supports not (animation-timeline:scroll()){.cv-head{inline-size:max(var(--head-min),calc(var(--head) - var(--cv-x,0px)))}}
@keyframes cv-head{to{inline-size:var(--head-min)}}
.cv-head:is(:hover,:focus-within):not(.cv-ruler *){animation:none;inline-size:var(--head);box-shadow:var(--x3-elevation-float)}
.cv-track{all:unset;flex:1;min-inline-size:0;display:flex;align-items:center;gap:var(--x3-space-1);min-block-size:var(--x3-hit);padding-inline-start:var(--x3-space-2);cursor:pointer;font-weight:var(--x3-weight-strong)}
.cv-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.cv-ini{display:none}
.cv-tools button{min-inline-size:1.5rem;block-size:1.5rem;padding:0;font-size:var(--x3-text-xs)}
@container cvhead (width < 8.5rem){.cv-tools{display:none}}
@container cvhead (width < 4.5rem){.cv-name{display:none}.cv-ini{display:block}.cv-track{padding:0;gap:0;flex-direction:column;justify-content:center;line-height:1}.cv-ini{flex:none}.cv-track .cv-mark{--x3-icon-size:.75rem}}
.cv-lane{position:relative}
.cv-ruler .cv-head{padding-inline-start:var(--x3-space-2);white-space:nowrap;overflow:hidden}
.cv-ruler{min-block-size:1.75rem;color:var(--x3-fg-subtle);font-size:var(--x3-text-xs);font-variant-numeric:tabular-nums}
.cv-tick{position:absolute;inset-block:0;inset-inline-start:calc(var(--t) * var(--px));display:flex;align-items:center;padding-inline-start:4px;border-inline-start:1px solid var(--x3-line)}
.cv-clip{all:unset;box-sizing:border-box;position:absolute;inset-block:4px;inset-inline-start:calc(var(--t) * var(--px));inline-size:calc(var(--d) * var(--px) - 2px);
  container-type:inline-size;cursor:pointer;border-radius:var(--x3-radius-1);background:var(--x3-surface-2)}
.cv-clip[data-state=warning]{background:var(--x3-warning-soft);color:var(--x3-warning-text)}
.cv-clip[data-state=error]{background:var(--x3-danger-soft);color:var(--x3-danger-text)}
.cv-clip:focus-visible,.cv-track:focus-visible{outline:var(--x3-focus-width) solid var(--x3-focus);outline-offset:1px}
.cv-clip[aria-expanded=true]{outline:2px solid var(--x3-accent-graphic);outline-offset:1px}
.cv-glyph,.cv-mark{flex:none;--x3-icon-size:var(--x3-icon-control)}
[data-state=modified]:is(.cv-glyph,.cv-mark){color:var(--x3-fg-muted)}
.cv-mark[data-state=warning]{color:var(--x3-warning-text)}.cv-mark[data-state=error]{color:var(--x3-danger-text)}
.cv-in{display:flex;align-items:center;gap:4px;block-size:100%;padding-inline:6px}
.cv-label{min-inline-size:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cv-count{margin-inline-start:auto;padding-inline:5px;border-radius:var(--x3-radius-full);background:color-mix(in oklch,currentColor 18%,transparent);font-size:var(--x3-text-xs)}
@container (width < 7rem){.cv-count{display:none}}
@container (width < 4rem){.cv-label{display:none}.cv-in{justify-content:center;padding:0}}
@container (width < 1.5rem){.cv-glyph{display:none}}
.cv-detail{display:grid;gap:var(--x3-space-2);padding:var(--x3-space-2);max-inline-size:22rem}
.cv-detail h4{margin:0;font-size:var(--x3-text-md)}#detail:state(sheet) h4{display:none}.cv-detail ul{margin:0;padding-inline-start:1.2em;list-style:disc}
.cv-meta{color:var(--x3-fg-muted);font-variant-numeric:tabular-nums}`;

export default driver => {
  const phone$ = driver.property('Phone width', {type: 'boolean', defaultValue: false});
  const density$ = driver.property('Density (-1, 0, 1; blank follows the pointer)', {type: 'text', defaultValue: ''});
  driver.panel('Timeline', (container, signal) => {
    adopt(container);
    const {steps, narrate} = explain(container);
    container.innerHTML = `<style>${STYLE}</style>
      <div class="cv" id="cv"><div class="cv-bar">
        <button class="x3-quiet" aria-label="Play"><x3ui-icon key="play"></x3ui-icon></button><span class="cv-meta">0:00</span>
        <h3>The Burning, chapter 1</h3><input type="range" id="zoom" aria-label="Zoom" min="0.25" max="2" step="0.25" value="1"></div>
      <div class="cv-scroll" id="scroll" role="region" aria-label="Timeline" tabindex="0">
        <div class="cv-row cv-ruler" aria-hidden="true"><div class="cv-head">Track</div><div class="cv-lane">${
          [0, 10, 20, 30, 40, 50].map(t => `<span class="cv-tick" style="--t:${t}">${time(t)}</span>`).join('')}</div></div>
        ${TRACKS.map(([name, clips], ti) => {
          const worst = RANK[Math.max(...clips.map(c => RANK.indexOf(c[3])))];
          return `<div class="cv-row" role="group" aria-label="${name}"><div class="cv-head">
            <button class="cv-track" data-t="${ti}" aria-haspopup="dialog" aria-label="${name}${worst ? `, ${worst}` : ''}"><span class="cv-name">${name}</span><span class="cv-ini" aria-hidden="true">${name.slice(0, 2)}</span>${glyph(worst, 'cv-mark')}</button>
            <span class="cv-tools"><button class="x3-quiet" aria-pressed="false" aria-label="Mute ${name}">M</button><button class="x3-quiet" aria-pressed="false" aria-label="Solo ${name}">S</button></span></div>
            <div class="cv-lane">${clips.map(([t, d, label, st, issues = []], ci) => `<button class="cv-clip" data-t="${ti}" data-c="${ci}" data-state="${st ?? ''}" style="--t:${t};--d:${d}"
              aria-haspopup="dialog" aria-expanded="false" aria-label="${label}, ${time(t)} to ${time(t + d)}${st ? `, ${st}` : ''}"><span class="cv-in" aria-hidden="true">${glyph(st)}<span class="cv-label">${label}</span>${
              issues.length > 1 ? `<span class="cv-count">${issues.length}</span>` : ''}</span></button>`).join('')}</div></div>`;
        }).join('')}</div></div>
      <x3ui-popover id="detail"><div class="cv-detail" id="body"></div></x3ui-popover>`;
    container.prepend(steps('Scroll the timeline sideways (this scroll is the point): the track headers shrink first, to a short name or to initials at phone width, and Mute/Solo drop out. Scroll back to restore them.',
      'Tap the red or amber clip: the timeline only hints at the problem; the detail opens beside it, or as a sheet at phone width.',
      'Drag Zoom down: short clips drop their label, then keep only their state icon.'));
    const say = narrate();
    const q = s => container.querySelector(s);
    const cv = q('#cv'), scroll = q('#scroll'), detail = q('#detail'), body = q('#body'), head = q('.cv-row:not(.cv-ruler) .cv-head');
    let opener = null, collapsed = false, raf = 0;
    const fallback = !CSS.supports('animation-timeline: scroll()');
    scroll.addEventListener('scroll', () => { raf ||= requestAnimationFrame(() => {
      raf = 0;
      if (fallback) scroll.style.setProperty('--cv-x', `${Math.abs(scroll.scrollLeft)}px`);
      const x = Math.abs(scroll.scrollLeft), full = parseFloat(getComputedStyle(head.parentElement).gridTemplateColumns);
      if (!collapsed && head.getBoundingClientRect().width + x > full + 2 && (collapsed = true)) say('The headers shrank while you scrolled, not after: the clips stay glued to their edge. Hover or focus a header to see it in full.');
      if (collapsed && !x && !(collapsed = false)) say('Back at the start, so the headers are full width again.');
    }); }, {passive: true, signal});
    scroll.addEventListener('click', e => {
      const b = e.target.closest('.cv-clip, .cv-track'), tool = e.target.closest('.cv-tools button');
      if (tool) return tool.setAttribute('aria-pressed', String(tool.getAttribute('aria-pressed') !== 'true'));
      if (!b) return;
      const [name, clips] = TRACKS[b.dataset.t], clip = b.dataset.c && clips[b.dataset.c];
      const [t, d, label, st, issues = []] = clip || [];
      body.innerHTML = clip ? `<h4>${label}</h4><span class="cv-meta">${name} · ${time(t)} to ${time(t + d)}</span>${
        issues.length ? `<ul>${issues.map(i => `<li>${i}</li>`).join('')}</ul>` : '<span>Ready</span>'}
        <div><button class="x3-secondary">Play</button> ${st === 'error' ? '<button class="x3-primary">Retry</button>' : ''}</div>`
        : `<h4>${name}</h4><span class="cv-meta">${clips.length} clips</span><div><button class="x3-secondary">Mute</button> <button class="x3-secondary">Solo</button></div>`;
      opener?.setAttribute('aria-expanded', 'false');
      (opener = b).setAttribute('aria-expanded', 'true');
      detail.setAttribute('label', clip ? label : name);
      detail.setAttribute('presentation', cv.hasAttribute('data-phone') ? 'sheet' : 'auto');
      detail.show(b);
      say(st ? `${label}: the timeline showed only an icon and a tint; the ${st === 'modified' ? 'change' : 'issues'} and the fix live one tap away.` : '');
    }, {signal});
    body.addEventListener('click', e => { if (e.target.closest('button')) detail.hide(); }, {signal});
    detail.addEventListener('x3ui-close', () => { opener?.setAttribute('aria-expanded', 'false'); opener = null; }, {signal});
    q('#zoom').addEventListener('input', e => {
      scroll.style.setProperty('--cv-zoom', `${e.target.value}rem`);
      if (e.target.value < 0.75) say('Zoomed out: each clip picks what to show from its own width (label, then icon, then a tinted bar).');
    }, {signal});
    const subs = [phone$.subscribe(v => { cv.toggleAttribute('data-phone', !!v); detail.hide(); }),
      density$.subscribe(v => cv.style.setProperty('--x3-density', v?.trim() || null))];
    signal.addEventListener('abort', () => { cancelAnimationFrame(raf); subs.forEach(s => s.unsubscribe()); detail.hide(); container.replaceChildren(); });
  });
};
