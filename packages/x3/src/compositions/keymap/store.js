// Persistence of the user's layer over the binding records. DOM-free, so it runs under Node.
//
// Stored under `x3ui:v1:app:<app>:keys` as
//   {"v":1,
//    "change": {"<record id>": {"keys"?: ["Mod+K"], "when"?: <when data>, "args"?: …}},  app records: new keys ([] = removed), condition, value
//    "add": [{"id": "user:…", "command": "<name>", "keys": ["L"], "args"?: …, "when"?: <when data>}]}   records the user created
// `<when data>` is a flag id, {not: d}, {all: [d…]} or {any: [d…]} (context's `toData`).
// Reading never throws and never trusts the text: unreadable JSON, another version or a wrong shape is
// "nothing changed"; ids are kept even when no record has them right now (a lazy panel or a later release may
// bring the command back); combos that no longer parse or are now reserved are dropped and reported.
export const VERSION = 1;
export const storageKey = app => `x3ui:v1:app:${app}:keys`;
export const empty = () => ({change: {}, add: []});

const obj = v => !!v && typeof v === 'object' && !Array.isArray(v);
const strings = v => Array.isArray(v) && v.every(c => typeof c === 'string');
const isWhen = d => typeof d === 'string' ? !!d : obj(d) && Object.keys(d).length === 1
  && ('not' in d ? isWhen(d.not) : Array.isArray(d.all ?? d.any) && (d.all ?? d.any).every(isWhen));

/** @returns {{layer: {change: object, add: object[]}, dropped: {id: string, combo?: string, reason: string}[]}} */
export function parseLayer(text, check = () => null) {
  const layer = empty(), dropped = [];
  let data;
  try { data = JSON.parse(text); } catch { return {layer, dropped}; }
  if (data?.v !== VERSION || !obj(data)) return {layer, dropped};
  const keep = (id, list) => list.filter(combo => { const reason = check(id, combo); if (reason) dropped.push({id, combo, reason}); return !reason; });
  for (const [id, p] of Object.entries(obj(data.change) ? data.change : {})) {
    if (!obj(p) || ('keys' in p && !strings(p.keys)) || ('when' in p && !isWhen(p.when))) continue;
    const out = {};
    const kept = p.keys && keep(id, p.keys);
    if (kept && (kept.length || !p.keys.length)) out.keys = kept; // [] is a real choice: "removed"; all dropped is "unchanged"
    if (p.when !== undefined) out.when = p.when;
    if (p.args !== undefined) out.args = p.args;
    if (Object.keys(out).length) layer.change[id] = out;
  }
  for (const r of Array.isArray(data.add) ? data.add : []) {
    if (!obj(r) || typeof r.id !== 'string' || typeof r.command !== 'string' || !strings(r.keys) || ('when' in r && !isWhen(r.when))) continue;
    const keys = keep(r.id, r.keys);
    if (keys.length) layer.add.push({...r, keys});
  }
  return {layer, dropped};
}

export const stringifyLayer = ({change, add}) => JSON.stringify({v: VERSION, change, add});

/** `win.localStorage` or null (blocked, private mode, sandboxed iframe). */
export function webStorage(win) {
  try { const s = win.localStorage; s.getItem(storageKey('')); return s; } catch { return null; }
}
