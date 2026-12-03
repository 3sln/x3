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

/** Clips and aggregates of one track at a zoom: clips under `tiny` px that sit within `hit` px of each other merge. */
export function itemsOf(track, px, tiny, hit) {
  const out = [];
  let group = [];
  const flush = () => { if (group.length > 1) out.push({agg: group}); else out.push(...group.map(clip => ({clip}))); group = []; };
  for (const clip of track.clips) {
    if (clip.d * px >= tiny) { flush(); out.push({clip}); continue; }
    const last = group.at(-1);
    if (last && (clip.t - last.t - last.d) * px >= hit) flush();
    group.push(clip);
  }
  flush();
  return out;
}
