// Key identity: ONE rule that the matcher, the recorder (`identify`) and the display
// (`format`) all share, so what you record is what fires, on every layout. Pure: no DOM,
// so it runs under Node and Bun. Platform and layout arrive as `env = {mac, layout?}`
// (`layout` is anything with `get(code)`, like `navigator.keyboard.getLayoutMap()`).
//
// The rule, in order:
//  1. digits by position (code): AZERTY's unshifted `&é"` row and Mac ⌥1 are 1, 2, 3;
//  2. a printable ASCII `e.key` is what the key types (AZERTY Ctrl+A is A, QWERTZ Z is Z),
//     with or without Alt (Windows and Linux Alt never mangle `e.key`);
//  3. named keys by name (Space, Enter, F5, MediaPlayPause…);
//  4. a non-ASCII or dead `e.key` (Mac ⌥ characters like ≤ and å, Cyrillic): the layout's
//     base character for that position, else the US character for the code.
// Symbols ignore Shift (`?` is `?` on every layout); letters, digits and named keys keep it.

export const MODS = ['Ctrl', 'Alt', 'Shift', 'Meta']; // canonical order; Apple's display order is ⌃⌥⇧⌘
const ALIAS = {Control: 'Ctrl', Option: 'Alt', Opt: 'Alt', Cmd: 'Meta', Command: 'Meta', Win: 'Meta', Super: 'Meta',
  Space: ' ', Spacebar: ' ', Esc: 'Escape', Del: 'Delete', Return: 'Enter',
  Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Minus: '-', Equal: '=', Plus: '+'};
const US = {Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']',
  Backslash: '\\', Minus: '-', Equal: '=', Backquote: '`', IntlBackslash: '<'};
const SKIP = /^(Dead|Unidentified|Process)$/;
const printable = s => /^[\x21-\x7e]$/.test(s);
/** A single character that is neither letter, digit nor space: Shift is already part of it. */
export const isSymbol = k => k.length === 1 && !/[a-z0-9 ]/i.test(k);

const modOf = (m, env) => (m === 'Mod' ? (env.mac ? 'Meta' : 'Ctrl') : ALIAS[m] ?? m);

/** The key an event stands for, per the rule above: a lowercase character or a named key. */
export function keyOf(e, env = {}) {
  const k = e.key ?? '', c = e.code ?? '';
  if (/^Digit\d$/.test(c)) return c[5];
  if (/^Numpad\d$/.test(c) && /^\d$/.test(k)) return c[6]; // NumLock off reports ArrowLeft etc.: a named key
  if (k.length === 1 && printable(k)) return k.toLowerCase();
  if (k === ' ' || c === 'Space') return ' ';
  if (k.length > 1 && !SKIP.test(k)) return k;
  const b = env.layout?.get?.(c);
  if (b && printable(b)) return b.toLowerCase();
  if (/^Key[A-Z]$/.test(c)) return c[3].toLowerCase();
  return US[c] ?? k;
}

/** AltGr (Ctrl+Alt on Windows, AltGraph on Linux) types a character: it is never Ctrl or Alt. */
export function eventMods(e) {
  const altGr = !!e.getModifierState?.('AltGraph');
  return {Ctrl: !!e.ctrlKey && !altGr, Alt: !!e.altKey && !altGr, Shift: !!e.shiftKey, Meta: !!e.metaKey};
}

const canon = (mods, key) => {
  const k = key.length === 1 ? key.toLowerCase() : key;
  return [...MODS.filter(m => mods.has(m) && !(m === 'Shift' && isSymbol(k))), k].join('+');
};

/** Canonical form of an event, comparable with `normalize(combo)`: 'Ctrl+Shift+k'. */
export function canonOf(e, env = {}) {
  const m = eventMods(e);
  return canon(new Set(MODS.filter(x => m[x])), keyOf(e, env));
}

/** 'Mod+Shift+K' -> {mods:Set, key}. Throws TypeError on an unknown modifier or an empty key. */
export function parseChord(str, env = {}) {
  let s = String(str).trim(), key;
  if (s === '+') { key = '+'; s = ''; }
  else if (s.endsWith('++')) { key = '+'; s = s.slice(0, -2); }
  else { const i = s.lastIndexOf('+'); key = i < 0 ? s : s.slice(i + 1); s = i < 0 ? '' : s.slice(0, i); }
  if (!key) throw new TypeError(`empty key in "${str}"`);
  key = ALIAS[key] ?? (/^f\d{1,2}$/i.test(key) ? key.toUpperCase() : key);
  const mods = new Set((s ? s.split('+') : []).map(p => {
    const m = modOf(p, env);
    if (!MODS.includes(m)) throw new TypeError(`unknown modifier "${p}" in "${str}"`);
    return m;
  }));
  return {mods, key: key.length === 1 ? key.toLowerCase() : key};
}

/** 'g h' | 'Mod+K' -> [{mods, key, canon}]; throws like parseChord. */
export function parseCombo(combo, env = {}) {
  const parts = String(combo).trim().split(/\s+/).filter(Boolean);
  if (!parts.length) throw new TypeError('empty combo');
  return parts.map(p => { const c = parseChord(p, env); return {...c, canon: canon(c.mods, c.key)}; });
}

/** Canonical combo ('Meta+k', 'g h'): equal strings mean the same keys. Throws like parseCombo. */
export const normalize = (combo, env = {}) => parseCombo(combo, env).map(c => c.canon).join(' ');

/** identify(keydownEvent) -> 'Mod+Shift+K': what a recorder stores. matches(identify(e), e) always holds. */
export function identify(e, env = {}) {
  const m = eventMods(e), key = keyOf(e, env), mods = [];
  if (env.mac ? m.Meta : m.Ctrl) mods.push('Mod');
  if (env.mac && m.Ctrl) mods.push('Ctrl');
  if (!env.mac && m.Meta) mods.push('Meta');
  if (m.Alt) mods.push('Alt');
  if (m.Shift && !isSymbol(key)) mods.push('Shift');
  return [...mods, key === ' ' ? 'Space' : key.length === 1 ? key.toUpperCase() : key].join('+');
}

/** Does this chord/combo's first chord equal the event? */
export const matches = (combo, e, env = {}) => parseCombo(combo, env)[0].canon === canonOf(e, env);

const GLYPH_MAC = {Ctrl: '⌃', Alt: '⌥', Shift: '⇧', Meta: '⌘'};
const WORD = {Ctrl: 'Ctrl', Alt: 'Alt', Shift: 'Shift', Meta: 'Win'};
const ARROW = {ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓'};
const MAC_KEY = {Enter: '↵', Tab: '⇥', Backspace: '⌫', Delete: '⌦'};
const NAME = {' ': 'Space', Escape: 'Esc', PageUp: 'Page Up', PageDown: 'Page Down'};

/**
 * Display text for a combo. Apple glyphs (⌃⌥⇧⌘, in that order) on Mac and never translated;
 * words elsewhere ('Ctrl+Shift+P'). `t` translates only the WORD forms (Ctrl, Alt, Shift, Win,
 * Space, Esc, Tab, then…), so composites pass `w => ui.i18n.t(w, 'x3ui.keymap')`.
 */
export function format(combo, env = {}, {t = w => w} = {}) {
  const tw = w => String(t(w));
  return parseCombo(combo, env).map(ch => {
    const mods = MODS.filter(x => ch.mods.has(x)).map(x => (env.mac ? GLYPH_MAC[x] : tw(WORD[x])));
    const k = ch.key;
    const key = ARROW[k] ?? (env.mac ? MAC_KEY[k] : undefined) ?? (k.length === 1 && k !== ' ' ? k.toUpperCase() : tw(NAME[k] ?? k));
    return env.mac ? mods.join('') + key : [...mods, key].join('+');
  }).join(` ${tw('then')} `);
}

/** The `aria-keyshortcuts` form of a single-chord combo: 'Control+Shift+K'. */
export function aria(combo, env = {}) {
  const c = parseCombo(combo, env)[0];
  return [...MODS.filter(m => c.mods.has(m)).map(m => (m === 'Ctrl' ? 'Control' : m)),
    c.key === ' ' ? 'Space' : c.key.length === 1 ? c.key.toUpperCase() : c.key].join('+');
}

/** Display a space-separated `aria-keyshortcuts` value ('Control+K Meta+K') as 'Ctrl+K / Ctrl+K'. */
export const formatAria = (value, env = {}, opts) =>
  String(value).trim().split(/\s+/).map(c => format(c.replace(/\bControl\b/g, 'Ctrl'), env, opts)).join(' / ');

const SHARED = {
  'Mod+W': 'closes the tab', 'Mod+T': 'opens a new tab', 'Mod+N': 'opens a new window',
  'Mod+Q': 'quits the browser (Mac, Linux)', 'Mod+L': 'focuses the address bar', 'Mod+R': 'reloads the page',
  'Mod+Shift+T': 'reopens the closed tab', 'Mod+Shift+N': 'opens a private window',
  'Mod+Shift+W': 'closes the window', 'Mod+Shift+Q': 'quits the browser',
  'Ctrl+Tab': 'switches tabs', 'Ctrl+Shift+Tab': 'switches tabs', F5: 'reloads the page', F11: 'toggles full screen',
  F12: 'opens developer tools', Tab: 'moves keyboard focus', 'Shift+Tab': 'moves keyboard focus',
  Escape: 'closes what is open and stops loading',
};
const MAC = {'Mod+Tab': 'switches applications', 'Mod+H': 'hides the application', 'Mod+M': 'minimises the window', 'Mod+Space': 'opens system search'};
const PC = {'Alt+Tab': 'switches applications', 'Alt+F4': 'closes the window'};

/**
 * Chords the browser or OS takes before the page sees them: `{normalizedCombo: reason}` for
 * this platform. Apps add more with `keys.configure({reserved: {'Mod+J': 'opens downloads'}})`.
 */
export function reserved(env = {}, extra = {}) {
  const out = {};
  for (const [c, why] of Object.entries({...SHARED, ...(env.mac ? MAC : PC), ...extra})) out[normalize(c, env)] = why;
  return out;
}
