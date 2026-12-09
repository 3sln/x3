// Nook's model: which items become quick slots and how the full menu groups them. DOM-free: it
// works on `commands.list()` states and preference items (`prefItem`), so the rules run under Node.
//
// Items are commands, and the preferences that ask for it with `quick` (they keep their own fast path: a toggle
// flips, a choice or a range is set). A command or preference with `quick: rank | true | {rank, when}` and an icon is a candidate; a higher
// rank comes first, `true` counts as 0, ties keep registration order. `when` (a cell over the app's context
// flags) makes it a candidate only while it holds: that is the CONTEXT. Inside one context the slots are a
// pure function of what is registered and which `when`s hold, so they never reshuffle while it lasts; an
// item that is unavailable (its own `when`, disabled) stays in place, dimmed, with its reason. Nook's own
// commands (`nook.*`, `quick.*`) are never quick items.
const OWN = /^(nook|quick)\./;

const rank = s => s.quickRank ?? (s.quick === true ? 0 : s.quick?.rank ?? (Number(s.quick) || 0));

export const isOwn = s => OWN.test(s.name);

const read = v => { try { return v && typeof v.onDirty === 'function' ? (v.hasValue?.() === false ? undefined : v.getValue()) : v; } catch { return undefined; } };
const qs = q => ({quick: q ?? false, quickRank: q === true ? 0 : q?.rank ?? (Number(q) || 0), quickCtx: !!q?.when, quickOn: !q?.when || !!read(q.when)});
/**
 * Preference definition `d` of `prefs` (the preferences driver) as a nook item: the fields the nook reads from a
 * command's state (name, label, icon, group, enabled, quick…), plus `pref` (its field), `type`, `value` and `options`.
 * `order` places it after the commands (preferences have no registration order of their own).
 */
export function prefItem(prefs, d, order = 0, groupIcon) {
  const value = prefs.cell(d.id).getValue(), st = prefs.status(d.id).getValue();
  return {
    name: d.id, pref: d, type: d.type, value, options: d.type === 'choice' ? read(d.options) ?? [] : undefined,
    label: read(d.label), description: read(d.description), icon: d.icon, group: read(d.group) ?? 'General', groupIcon,
    enabled: true, unavailable: null, error: st.state === 'error' ? st.reason : null, listed: d.listed, priority: 0, order: 1e6 + order,
    when: d.when ?? null, keys: [], display: [], aliases: d.keywords ?? [], params: null, ...qs(d.quick),
  };
}

/** The listed preferences of `prefs` that are nook items (they have `quick`), as items. */
export const prefItems = (prefs, groupIcon = () => undefined) => (prefs?.list() ?? []).filter(d => d.quick != null && d.quick !== false)
  .map((d, i) => prefItem(prefs, d, i, groupIcon(read(d.group) ?? 'General')));
export const isQuick = s => !!s.quick && !!s.icon && !isOwn(s);

/** The context's key: the names of the context-bound quick items that hold now (`''` when none do). */
export const quickContext = (list, {only = null} = {}) => list.filter(s => isQuick(s) && s.quickCtx && s.quickOn && (!only || only.has(s.name))).map(s => s.name).sort().join(',');

/** The person's order for a context: `order` is a list (every context) or `{[context]: list, '*': list}`; null when they have none. */
export const orderFor = (order, context) => (Array.isArray(order) ? order : order?.[context] ?? order?.['*'] ?? null);

/**
 * Ordered quick slots. `only` (a Set of names) narrows to a scope: a modal's or a takeover's. `order` (the person's
 * quick-items preference, see `orderFor`) replaces the app's ranking in the current context with those commands, in that
 * order (any listed command with an icon; names not registered are skipped).
 */
export function quickSlots(list, {cap = 9, only = null, order = null} = {}) {
  const fits = s => s && (!only || only.has(s.name)), mine = orderFor(order, quickContext(list, {only}));
  if (mine) {
    const by = new Map(list.map(s => [s.name, s]));
    return mine.map(n => by.get(n)).filter(s => fits(s) && s.icon && !isOwn(s)).slice(0, cap);
  }
  return list.filter(s => isQuick(s) && s.quickOn !== false && fits(s))
    .sort((a, b) => rank(b) - rank(a) || a.order - b.order)
    .slice(0, cap);
}

/** The person's `order` after pinning (`on`) or unpinning `name` in the current context, starting from the `slots` shown now. */
export function pinned(order, context, slots, name, on) {
  const names = slots.map(s => s.name).filter(n => n !== name), next = on ? [...names, name] : names;
  return {...(Array.isArray(order) ? {'*': order} : order), [context]: next};
}

/** How many slots fit: by room on touch (4 at 320 px, 5 at 390, 6 at 430), 9 with a keyboard (Alt+1..9). */
export const capFor = ({touch = false, width = 1024} = {}) =>
  (touch ? Math.max(4, Math.min(6, Math.floor((width - 60) / 60))) : 9);

/**
 * The full menu: `[{label, here, own, items}]`. Listed, labelled commands (nook's `quick.*` aside), grouped
 * by `group` in registration order. A group holding an available `when` command (something live because
 * of where the user is) comes first; nook's own group comes last. Within a group: priority, then order.
 */
export function menuGroups(list, {only = null} = {}) {
  const groups = new Map();
  for (const s of list) {
    if (!s.listed || !s.label || s.name.startsWith('quick.') || (only && !only.has(s.name) && !isOwn(s))) continue;
    const g = groups.get(s.group) ?? groups.set(s.group, {label: s.group, icon: s.groupIcon, here: false, own: true, at: s.order, items: []}).get(s.group);
    g.here ||= s.enabled && !!s.when;
    g.own &&= isOwn(s);
    g.items.push(s);
  }
  const weight = g => (g.own ? 2 : g.here ? 0 : 1);
  return [...groups.values()]
    .sort((a, b) => weight(a) - weight(b) || a.at - b.at)
    .map(g => ({...g, items: g.items.sort((a, b) => b.priority - a.priority || a.order - b.order)}));
}

/** What a preference item shows as its value (`fmt(field, value)` formats it), or null (a toggle, a command). */
export const valueText = (s, fmt) => (!s.pref || s.type === 'toggle' || s.value == null ? null
  : s.type === 'choice' ? String(read(s.options?.find(o => String(o.value) === String(s.value))?.label) ?? s.value) : fmt(s.pref, s.value));
