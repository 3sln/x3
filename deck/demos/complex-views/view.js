import {TOTAL, glyph, stateOf, worst, time, clipName, trackName, itemsOf, aggName, WORDS} from './data.js';

const esc = s => String(s).replace(/[&<>"]/g, ch => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[ch]);

const px1 = n => `${Math.round(n * 100) / 100}px`;
/** The cells of a track's lane at the current zoom: one gridcell per clip or merged group, laid out in px. */
export function laneHtml(track, px, hit, end) {
  return itemsOf(track, px, hit, end).map(it => {
    const box = `inset-inline-start:${px1(it.left)};inline-size:${px1(it.width)};--vm:${px1(it.vl - it.left)};--vw:${px1(it.vw)}`;
    if (it.agg) {
      const g = it.agg, st = worst(g.map(stateOf)), t = g[0].t, d = g.at(-1).t + g.at(-1).d - t, name = aggName(g);
      return `<div class="cv-clip cv-agg" role="gridcell" tabindex="-1" data-key="a:${g[0].id}" data-ids="${g.map(c => c.id).join(' ')}" data-t="${t}" data-d="${d}" data-state="${st}"
        aria-selected="false" aria-label="${esc(name)}" aria-description="Activate to zoom in" data-tip="${esc(name)}" style="${box}">
        <span class="cv-vis"><span class="cv-in">${glyph(st) || '<x3ui-icon class="cv-glyph" key="layers"></x3ui-icon>'}<span class="cv-n">${g.length}</span></span></span></div>`;
    }
    const c = it.clip, st = stateOf(c), name = clipName(c, track);
    return `<div class="cv-clip" role="gridcell" tabindex="-1" data-key="${c.id}" data-ids="${c.id}" data-t="${c.t}" data-d="${c.d}" data-state="${st}"
      aria-selected="false" aria-haspopup="dialog" aria-expanded="false"${c.working ? ' aria-busy="true"' : ''}
      aria-label="${esc(name)}" data-tip="${esc(name)}" style="${box}"><span class="cv-vis"><span class="cv-in">${glyph(st)}<span class="cv-label">${esc(c.label)}</span>${
      c.issues.length > 1 && !c.working ? `<span class="cv-count" aria-hidden="true">${c.issues.length}</span>` : ''}</span></span></div>`;
  }).join('');
}

/** The header cell: name, initials, state marks that survive collapse, and the two toggles. */
export function headHtml(track) {
  const st = worst(track.clips.map(stateOf));
  return `<span class="cv-name">${esc(track.name)}</span><span class="cv-ini" aria-hidden="true">${esc(track.name.slice(0, 2))}</span>
    <span class="cv-marks" aria-hidden="true">${glyph(st, '')}${track.muted ? '<x3ui-icon key="mute"></x3ui-icon>' : ''}${track.solo ? '<x3ui-icon key="headphones"></x3ui-icon>' : ''}</span>`;
}
/** Mute and Solo for the mouse. They sit beside the header cell, outside the accessibility tree: M, O and the track detail do the same. */
export function toolsHtml(track, keys) {
  const tip = (w, k) => `${w} ${esc(track.name)}${k ? ` ${k}` : ''}`;
  return `<button class="x3-quiet" tabindex="-1" data-tool="mute" aria-pressed="${track.muted}" aria-label="Mute ${esc(track.name)}" data-tip="${tip('Mute', keys.mute)}"><x3ui-icon key="mute"></x3ui-icon></button><button class="x3-quiet" tabindex="-1" data-tool="solo" aria-pressed="${track.solo}" aria-label="Solo ${esc(track.name)}" data-tip="${tip('Solo', keys.solo)}"><x3ui-icon key="headphones"></x3ui-icon></button>`;
}
export const headLabel = trackName;

export function rulerHtml(px) {
  const step = [1, 2, 5, 10, 15, 30, 60].find(s => s * px >= 64) ?? 60;
  let out = '';
  for (let t = 0; t < TOTAL; t += step) out += `<span class="cv-tick" style="--t:${t}">${time(t)}</span>`;
  return out;
}

/** The detail of a clip or track: what is wrong, in words, and the fix as the primary action. */
const head = title => `<div class="cv-dh"><h4 tabindex="-1">${esc(title)}</h4><button class="x3-quiet cv-close" data-act="close" aria-label="Close"><x3ui-icon key="close"></x3ui-icon></button></div>`;
export function detailHtml(model, target) {
  const track = model.find(t => t.id === target.track), clip = target.clip && track?.clips.find(c => c.id === target.clip);
  if (!track || (target.clip && !clip)) return '';
  if (clip) {
    const st = stateOf(clip);
    return `${head(clip.label)}<span class="cv-meta">${esc(track.name)} · ${time(clip.t)} to ${time(clip.t + clip.d)}${st ? ` · ${WORDS[st]}` : ''}</span>${
      clip.working ? '<span role="status">Narrating again…</span>' : clip.issues.length ? `<ul>${clip.issues.map(i => `<li>${esc(i)}</li>`).join('')}</ul>` : '<span>Ready</span>'}
      <div class="cv-acts">${st === 'error' ? '<button class="x3-primary" data-act="retry" data-primary>Retry</button>' : ''}<button class="${st === 'error' ? 'x3-secondary' : 'x3-primary'}" data-act="play"${st === 'error' ? '' : ' data-primary'}>Play</button>
      <button class="x3-secondary" data-act="show">Show in timeline</button><button class="x3-secondary" data-act="move">Move to playhead</button></div>`;
  }
  const bad = track.clips.filter(c => stateOf(c) === 'error' || stateOf(c) === 'warning' || stateOf(c) === 'working')
    .sort((a, b) => ['warning', 'working', 'error'].indexOf(stateOf(b)) - ['warning', 'working', 'error'].indexOf(stateOf(a)));
  return `${head(track.name)}<span class="cv-meta">${track.clips.length} clips${track.muted ? ' · muted' : ''}${track.solo ? ' · solo' : ''}</span>${
    bad.length ? `<div>${bad.map((c, i) => `<button class="x3-quiet cv-issue" data-act="open" data-clip="${c.id}"${i ? '' : ' data-primary'}>${glyph(stateOf(c), '')}<span>${esc(c.label)} · ${time(c.t)} · ${esc(c.issues[0] ?? WORDS[stateOf(c)])}</span></button>`).join('')}</div>` : '<span>No problems</span>'}
    <div class="cv-acts cv-sheet-tools"><button class="x3-secondary" data-act="mute" aria-pressed="${track.muted}"${bad.length ? '' : ' data-primary'}>Mute</button><button class="x3-secondary" data-act="solo" aria-pressed="${track.solo}">Solo</button></div>`;
}

/** Update `el` to look like `next` while keeping the element (so focus and anchors survive). */
export function syncEl(el, next) {
  for (const a of [...el.attributes]) if (!next.hasAttribute(a.name) && a.name !== 'tabindex') el.removeAttribute(a.name);
  for (const a of next.attributes) if (a.name !== 'tabindex' && el.getAttribute(a.name) !== a.value) el.setAttribute(a.name, a.value);
  if (el.innerHTML !== next.innerHTML) el.innerHTML = next.innerHTML;
}
/** Make `parent`'s children match `html`, matching by data-key. */
export function morph(parent, html) {
  const tpl = parent.ownerDocument.createElement('template');
  tpl.innerHTML = html;
  const old = new Map([...parent.children].map(c => [c.dataset.key, c]));
  const want = [...tpl.content.children].map(n => {
    const o = old.get(n.dataset.key);
    if (!o) return n;
    old.delete(n.dataset.key);
    // keep the roving state and the open mark, which the controller owns
    const keep = ['aria-selected', 'aria-expanded'].map(a => [a, o.getAttribute(a)]);
    syncEl(o, n);
    for (const [a, v] of keep) if (v != null) o.setAttribute(a, v);
    return o;
  });
  for (const o of old.values()) o.remove();
  want.forEach((n, i) => { if (parent.children[i] !== n) parent.insertBefore(n, parent.children[i] ?? null); });
}
