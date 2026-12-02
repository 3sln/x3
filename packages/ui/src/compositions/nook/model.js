// Nook's model: which commands become quick slots and how the full menu groups them. DOM-free: it
// works on `commands.list()` states, so the rules run under Node.
//
// Items ARE commands. The quick strip is explicit: a command with `quick: number | true` and an icon
// is a candidate; a higher number comes first, `true` counts as 0, ties keep registration order.
// Slots are computed from what is registered, never from what is available, so slot N keeps its
// meaning while a `when` flips (an unavailable item stays in place, dimmed, with its reason). Nook's
// own commands (`nook.*`, `quick.*`) are never quick items.
const OWN = /^(nook|quick)\./;
const rank = q => (q === true ? 0 : Number(q) || 0);

export const isOwn = s => OWN.test(s.name);
export const isQuick = s => s.quick != null && s.quick !== false && !!s.icon && !isOwn(s);

/**
 * Ordered quick slots. `only` (a Set of names) narrows to a scope: a modal's or a takeover's. `order` (the person's
 * quick-items setting: command names) replaces the app's `quick` ranking with those commands, in that order
 * (any listed command with an icon; names not registered are skipped).
 */
export function quickSlots(list, {cap = 9, only = null, order = null} = {}) {
  const fits = s => s && (!only || only.has(s.name));
  if (order) {
    const by = new Map(list.map(s => [s.name, s]));
    return order.map(n => by.get(n)).filter(s => fits(s) && s.icon && !isOwn(s)).slice(0, cap);
  }
  return list.filter(s => isQuick(s) && fits(s))
    .sort((a, b) => rank(b.quick) - rank(a.quick) || a.order - b.order)
    .slice(0, cap);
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
    const g = groups.get(s.group) ?? groups.set(s.group, {label: s.group, here: false, own: true, at: s.order, items: []}).get(s.group);
    g.here ||= s.enabled && !!s.when;
    g.own &&= isOwn(s);
    g.items.push(s);
  }
  const weight = g => (g.own ? 2 : g.here ? 0 : 1);
  return [...groups.values()]
    .sort((a, b) => weight(a) - weight(b) || a.at - b.at)
    .map(g => ({...g, items: g.items.sort((a, b) => b.priority - a.priority || a.order - b.order)}));
}
