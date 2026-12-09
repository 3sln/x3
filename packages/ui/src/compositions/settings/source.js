// Settings as a search source: `search.provide(prefs.source())`. Rows show the value (a toggle its switch); picking
// one (anywhere on the row, any input) changes it in the same field: a toggle flips and stays, other types ask as a
// step. A setting with a link back to the app's settings UI gets an "Open … in Settings" button beside its option
// (the pick draws it from the row's `act`; a sibling of the option, never inside it) and Mod+Enter or ArrowRight at
// the end of the text; nothing else on the row navigates.
import {isCell, ready} from '../../internal/cells.js';

const read = v => { try { return isCell(v) ? (ready(v) ? v.getValue() : undefined) : v; } catch { return undefined; } };
const text = v => String(read(v) ?? '');
const fold = s => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export function settingsSource(ui, prefs, {id = 'settings', label, order = 50} = {}) {
  const fl = prefs.fields, S = f => ui.i18n.text(ui.doc.body, f, 'x3ui.settings'), wired = new WeakSet();
  const toRow = d => {
    const v = prefs.cell(d.id).getValue(), st = prefs.status(d.id).getValue();
    const hint = st.state === 'pending' ? S(t => t('Saving…')) : st.state === 'error' ? S(t => t('Not saved: {reason}', {reason: st.reason})) : '';
    return {
      id: d.id, from: id, setting: d.id, noRecent: true, link: !!prefs.link(d.id),
      act: prefs.link(d.id) ? {icon: 'go-to', label: S(t => t('Open {label} in Settings', {label: text(d.label)})), hint: S(t => t('Has a settings page'))} : undefined,
      title: text(d.label), subtitle: [text(d.group), hint].filter(Boolean).join(' · '), icon: st.state === 'error' ? 'error' : d.icon ?? 'settings',
      state: d.type === 'toggle' ? (v ? 'on' : 'off') : undefined, value: d.type === 'toggle' ? null : fl.format(d, v),
    };
  };
  const openLink = (p, name) => { p.close(); prefs.open(name); };
  return {
    id, order, minQuery: 1, events: prefs,
    label: label ?? (() => S(t => t('Settings'))),
    /** A setting that is also a command shows here (with its link) instead of in the commands section. */
    owns: name => !!prefs.field(name)?.listed,
    search(q) {
      const words = fold(q).split(/\s+/).filter(Boolean), out = [];
      for (const d of prefs.list()) {
        const title = fold(text(d.label)), hay = fold([text(d.group), text(d.description), ...d.keywords.map(text)].join(' '));
        if (!words.every(w => title.includes(w) || hay.includes(w))) continue;
        const at = Math.min(...words.map(w => (title.includes(w) ? title.indexOf(w) : 1e3)));
        out.push({...toRow(d), at, matches: words.map(w => [title.indexOf(w), w.length]).filter(([i]) => i >= 0).map(([i, l]) => [i, i + l])});
      }
      return out.sort((a, b) => a.at - b.at);
    },
    live: row => (row.from === id && prefs.field(row.setting) ? toRow(prefs.field(row.setting)) : null),
    accept(row) {
      const d = prefs.field(row.setting);
      if (!d) return 'stay';
      const cell = prefs.cell(d.id), set = v => prefs.set(d.id, v);
      if (d.type === 'toggle') { set(!cell.getValue()); return 'stay'; }
      const step = fl.control(d, {cell, set, surface: 'search', presentation: 'step'});
      return step ? {ask: step} : 'stay';
    },
    /** The row's link button (the pick's action) opens the link. */
    act: (row, p) => openLink(p, row.setting),
    /** Decorates the search's pick: the link's keys. */
    paint(p) {
      const root = p.host.shadowRoot;
      if (!wired.has(p)) {
        wired.add(p);
        const keys = prefs.commands?.bindings?.format('Mod+Enter') ?? 'Mod+Enter';
        p.hint(t => t('{keys} opens the highlighted setting where the app keeps it', {keys}), 'x3ui.settings');
        root.addEventListener('keydown', e => {
          const r = p.active, i = p.input, end = i.selectionStart === i.value.length && i.selectionEnd === i.value.length;
          const want = (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) || (e.key === 'ArrowRight' && end && !e.shiftKey);
          if (!want || e.altKey || e.isComposing || r?.from !== id || !r.link) return;
          e.preventDefault(); e.stopPropagation();
          openLink(p, r.setting);
        }, true);
      }
    },
  };
}
