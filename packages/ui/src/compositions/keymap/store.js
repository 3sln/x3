// Persistence of the user's remaps. DOM-free, so it runs under Node.
//
// Stored under `x3ui:v1:app:<app>:keys` as {"v":1,"keys":{"<command id>":["Mod+K", ...]}}.
// Reading never throws and never trusts the text: unreadable JSON, another version or a
// wrong shape is "no remaps"; ids are kept even when no command has them right now (a lazy
// panel or a later release may bring the command back); combos that no longer parse or are
// now reserved are dropped and reported.
export const VERSION = 1;
export const storageKey = app => `x3ui:v1:app:${app}:keys`;

/** @returns {{map: Record<string, string[]>, dropped: {id: string, combo: string, reason: string}[]}} */
export function parseOverrides(text, check = () => null) {
  const map = {}, dropped = [];
  let data;
  try { data = JSON.parse(text); } catch { return {map, dropped}; }
  if (data?.v !== VERSION || !data.keys || typeof data.keys !== 'object' || Array.isArray(data.keys)) return {map, dropped};
  for (const [id, v] of Object.entries(data.keys)) {
    const list = [].concat(v);
    if (!list.every(c => typeof c === 'string')) continue;
    const kept = [];
    for (const combo of list) {
      const reason = check(id, combo);
      reason ? dropped.push({id, combo, reason}) : kept.push(combo);
    }
    if (kept.length || !list.length) map[id] = kept; // [] is a real choice: "unassigned"
  }
  return {map, dropped};
}

export const stringifyOverrides = map => JSON.stringify({v: VERSION, keys: map});

/** `win.localStorage` or null (blocked, private mode, sandboxed iframe). */
export function webStorage(win) {
  try { const s = win.localStorage; s.getItem(storageKey('')); return s; } catch { return null; }
}
