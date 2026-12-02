import {adopt} from './adopt.js';
import {gesture} from '../../packages/ui/src/core/gesture.js';

// Two sliders and a live readout of gesture.active. Drag the first thumb across the
// second slider: only the first moves. Start a drag outside both: neither reacts.
export default driver => {
  const underlay$ = driver.property('Underlay', {type: 'boolean', defaultValue: false});
  driver.panel('Gesture ownership', (container, signal) => {
    adopt(container);
    let underlay = false;
    let offs = [];
    const readout = document.createElement('p');
    readout.style.cssText = 'margin:12px 0 0;font-size:13px;color:var(--x3-fg-muted)';
    const show = () => { readout.textContent = `${gesture.active.length ? 'Held by one slider' : 'Nobody is dragging'}`; };
    gesture.addEventListener('claim', show);
    gesture.addEventListener('release', show);

    const slider = (label, color, ink) => {
      const track = document.createElement('div');
      track.style.cssText = 'position:relative;height:44px;margin:8px 0;border-radius:22px;background:var(--x3-surface-2)';
      const thumb = document.createElement('div');
      thumb.style.cssText =
        `position:absolute;top:4px;left:4px;width:36px;height:36px;border-radius:50%;background:${color};color:${ink};` +
        'display:grid;place-items:center;font-weight:600;font-size:var(--x3-text-sm);user-select:none';
      thumb.textContent = label;
      track.append(thumb);
      let x0 = 0;
      const wire = () => gesture.drag(thumb, {
        axis: 'x', threshold: 4, underlay,
        onDown: () => { x0 = thumb.offsetLeft; },
        onMove: (e, g) => {
          const max = track.clientWidth - 40;
          thumb.style.left = Math.max(4, Math.min(max, x0 + e.clientX - g.x)) + 'px';
        },
      });
      return {track, wire};
    };
    const a = slider('A', 'var(--x3-accent)', 'var(--x3-accent-ink)'), b = slider('B', 'var(--x3-surface-inverse)', 'var(--x3-fg-inverse)');
    container.append(a.track, b.track, readout);
    const arm = () => { offs.forEach(o => o()); offs = [a.wire(), b.wire()]; };
    arm(); show();
    const sub = underlay$.subscribe(v => { underlay = !!v; arm(); });
    signal.addEventListener('abort', () => {
      sub.unsubscribe();
      offs.forEach(o => o());
      gesture.removeEventListener('claim', show);
      gesture.removeEventListener('release', show);
      container.replaceChildren();
    });
  });
};
