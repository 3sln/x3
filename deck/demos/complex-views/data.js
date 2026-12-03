// The audiobook's tracks and the small helpers the timeline views share.
export const TOTAL = 60; // seconds
export const ICON = {error: 'error', warning: 'warning', modified: 'edit', working: 'refresh'};
const RANK = ['', 'modified', 'working', 'warning', 'error'];
export const stateOf = c => (c.working ? 'working' : c.state || '');
export const worst = states => RANK[Math.max(0, ...states.map(s => RANK.indexOf(s)))];
export const time = s => `${Math.floor(s / 60)}:${String(Math.floor(s) % 60).padStart(2, '0')}`;
export const glyph = (st, cls = 'cv-glyph') => (st ? `<x3ui-icon class="${cls}" data-state="${st}" key="${ICON[st]}"></x3ui-icon>` : '');
export const WORDS = {error: 'error', warning: 'warning', modified: 'edited', working: 'working'};

export function makeTracks() {
  let n = 0;
  const c = (t, d, label, state = '', issues = []) => ({id: `c${++n}`, t, d, label, state, issues});
  return [
    {id: 't1', name: 'Narration', muted: false, solo: false, clips: [c(0, 11, 'Opening'),
      c(12, 9, 'The ledger', 'warning', ['Pace is 18% faster than the scene', 'Breath at 0:17 is clipped']),
      c(22, 14, 'The road east', 'modified', ['Text changed after this take']), c(37, 12, 'Larrow'),
      c(50, 9, 'Smoke', 'error', ['Narration failed: the provider timed out'])]},
    {id: 't2', name: 'Ambience', muted: false, solo: false, clips: [c(0, 21, 'Market crowd'), c(24, 30, 'Wind, open road')]},
    {id: 't3', name: 'Music', muted: false, solo: false, clips: [c(4, 18, 'Theme (bed)', 'modified', ['Fade-out edited']), c(40, 18, 'Theme reprise')]},
    {id: 't4', name: 'Effects', muted: false, solo: false, clips: [c(9, 2, 'Door', 'warning', ['Not linked to a passage']),
      c(13, 1, 'Step'), c(15, 1, 'Step'), c(17, 1, 'Step', 'warning', ['Clipped at 0:17']), c(31, 3, 'Hooves'), c(52, 2, 'Bell')]},
  ];
}

export const clipName = (c, track) => `${c.label}, ${time(c.t)} to ${time(c.t + c.d)}${stateOf(c) ? `, ${WORDS[stateOf(c)]}` : ''}${track.muted ? ', muted' : ''}`;
export const trackName = t => `${t.name}${t.muted ? ', muted' : ''}${t.solo ? ', solo' : ''}${(w => (w ? `, ${WORDS[w]}` : ''))(worst(t.clips.map(stateOf)))}`;

export const PLURAL = {error: 'errors', warning: 'warnings', modified: 'edited', working: 'working'};

/** The name of a merged mark: how many clips, where, and how many are in the worst state. */
export const aggName = g => {
  const st = worst(g.map(stateOf)), t = g[0].t, e = g.at(-1).t + g.at(-1).d, n = g.filter(c => stateOf(c) === st).length;
  return `${g.length} clips, ${time(t)} to ${time(e)}${st ? `, ${n} ${n === 1 ? WORDS[st] : PLURAL[st]}` : ''}`;
};

/**
 * The cells of one track's lane at a zoom, in px: `{clip}` or `{agg: clips}` with the hit area (`left`, `width`)
 * and the visible bar (`vl`, `vw`). Hit areas never overlap: each is at least `hit` wide, grows only into free
 * space, and neighbours that cannot both get that much (or whose bars would touch) merge into one counted mark.
 * `end` is the right edge of the lane.
 */
export function itemsOf(track, px, hit, end) {
  const AGG = 40, mk = clips => {
    const agg = clips.length > 1, t = clips[0].t, e = clips.at(-1).t + clips.at(-1).d;
    const vw = Math.max((e - t) * px - 2, agg ? AGG : 16), cx = ((t + e) / 2) * px;
    return {clips, agg, vl: Math.max(0, cx - vw / 2), vw, min: agg ? Math.max(hit, AGG) : hit};
  };
  const items = [];
  const bound = i => { let l = 0; for (let k = 0; k <= i; k++) l = Math.max(items[k].vl + items[k].vw, l + items[k].min); return l; };
  const squeeze = () => {
    while (items.length > 1) {
      const n = items.length, a = items[n - 2], b = items[n - 1];
      if (bound(n - 2) <= b.vl + 0.01) break;
      items.splice(n - 2, 2, mk([...a.clips, ...b.clips]));
    }
  };
  for (const c of track.clips) { items.push(mk([c])); squeeze(); }
  while (items.length > 1 && bound(items.length - 1) > end + 0.01) { const [a, b] = items.splice(-2); items.push(mk([...a.clips, ...b.clips])); squeeze(); }
  const hi = [];
  for (let i = items.length - 1; i >= 0; i--) hi[i] = i === items.length - 1 ? Math.max(end, bound(i)) : Math.min(items[i + 1].vl, hi[i + 1] - items[i + 1].min);
  let l = 0;
  return items.map((it, i) => {
    const w = Math.max(it.vw, it.min), right = Math.min(Math.max(it.vl + it.vw, Math.max(l, it.vl + it.vw / 2 - w / 2) + w), hi[i]);
    const left = Math.max(l, Math.min(it.vl + it.vw / 2 - w / 2, right - w));
    l = right;
    return {...(it.agg ? {agg: it.clips} : {clip: it.clips[0]}), left, width: right - left, vl: it.vl, vw: it.vw};
  });
}
