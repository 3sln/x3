import {relative, resolve} from 'node:path';
// externals are named relative to the package, so a measurement doesn't depend on where the checkout lives
const stable = file => '#' + relative(import.meta.dirname, file);
// Size budgets (D044). Lazy icon shards are loaded through dynamic import(), so each entry counts only
// what it loads up front: dynamic imports are left external, and the shards and the pin catalogue are
// measured as entries of their own.
const lazy = {
  name: 'lazy-imports',
  setup(build) { build.onResolve({filter: /.*/}, args => (args.kind === 'dynamic-import' ? {path: args.path, external: true} : undefined)); },
};
// A composition's budget excludes core (an app that imports a composition has core already): imports that
// resolve into src/core, into another composition (palette builds on pick, which has its own entry) or into the
// shared drivers seam (internal/driver.js, its own entry) are left external, so only the composition and the anchors seam are counted.
const coreExternal = {
  name: 'core-external',
  setup(build) {
    // dodo itself (the app's instance, or the shared default the seam imports on demand) is never counted
    build.onResolve({filter: /^@3sln\/dodo(\/|$)/}, args => ({path: args.path, external: true}));
    build.onResolve({filter: /^\.\.?\//}, args => {
      const file = resolve(args.resolveDir, args.path);
      const from = args.resolveDir + '/';
      // The shell (pick) is a composition apps import beside search: counted in its own entry, not again here.
      const shared = /\/src\/core\//.test(file) && !/\/src\/core\//.test(from);
      const pick = /\/compositions\/pick\/index\.js$/.test(file) && !/\/compositions\/pick\//.test(from);
      const commands = /\/pick\/commands\.js$/.test(file) && !/\/compositions\/pick\//.test(from);
      const shell = /\/pick\/commands\.js$/.test(args.importer) && /\/pick\/index\.js$/.test(file); // commands.js is its own entry
      const driver = /\/src\/internal\/driver\.js$/.test(file); // the drivers seam every composition shares: its own entry
      const spine = /\/src\/spine\/(ui-flags|keys|commands)\.js$/.test(file) && file !== args.importer; // opt-in drivers: entries of their own
      const cells = /\/src\/internal\/cells\.js$/.test(file); // the internal cell helpers the drivers share: their own entry
      const fast = /\/fields\/fast\.js$/.test(file); // the fast-path controls nook's layers share: their own entry
      const dodo = /\/src\/internal\/dodo\.js$/.test(file); // the dodo seam (settings, keymap): its own entry
      const position = /\/nook\/position\.js$/.test(file); // nook's DOM-free position rules, shared by its frame and layers: their own entry
      const capture = /\/compositions\/capture\/index\.js$/.test(file) && !/\/compositions\/capture\//.test(from); // the capture session: its own entry
      return position || capture || shared || pick || commands || shell || driver || spine || cells || fast || dodo ? {path: stable(file), external: true} : undefined;
    });
  },
};
const modifyEsbuildConfig = config => ({...config, plugins: [...(config.plugins ?? []), lazy]});
const composition = config => ({...config, plugins: [...(config.plugins ?? []), lazy, coreExternal]});
const entry = (name, path, limit) => ({name, path, limit: `${limit} KB`, gzip: true, modifyEsbuildConfig: /compositions\/|spine\/|internal\/(driver|cells|dodo)/.test(path) ? composition : modifyEsbuildConfig});

export default [
  entry('@3sln/ui (core)', 'src/core/index.js', 26.7), // 26.66 (26,657 B): + layers.inClosed, the closed-layer test commands and keys use (P5.42, D-pending; was 26.6); 26.6 after P5.35 (the check in icon menus, hover only after a real move; paid for in the same files: tidier button selectors, the redundant submenu placement and separator form dropped); 25.64 after context, keys and commands became opt-in drivers (P5.6; was 35, D071)
  entry('@3sln/ui/ssr', 'src/ssr/index.js', 14),
  entry('@3sln/ui/theme', 'src/theme/index.js', 6),
  entry('@3sln/ui/icons/material (manifest)', 'src/icons/material/index.js', 4),
  entry('icons: lucide shard (media)', 'src/icons/lucide/media.js', 2),
  entry('icons: lucide pin index (semantic glyphs)', 'src/icons/lucide/catalogue.js', 3),
  entry('icons: lucide pin index (all 2,490)', 'src/icons/lucide/catalogue-all.js', 30),
  entry('icons: material shard (media)', 'src/icons/material/media.js', 4),
  entry('internal: composition drivers (shared by every composition)', 'src/internal/driver.js', 0.7),
  entry('internal: cells (shared by the drivers)', 'src/internal/cells.js', 0.6), // 0.48: cell, derive, constant, isCell, ready (P5.8; was the public @3sln/ui/cell)
  entry('internal: dodo seam (an app-passed instance or one shared default, loaded on demand)', 'src/internal/dodo.js', 0.6), // 0.54: dodoFor (P5.12)
  entry('@3sln/ui/ui-flags', 'src/spine/ui-flags.js', 3), // 2.92: + toData/fromData/flags() for user conditions (P5.9; was 2.7)
  entry('@3sln/ui/keys', 'src/spine/keys.js', 5.35), // 5.32 (5,323 B): + bindings follow the layer they sit in: closed layers are off, overLayers defaults on inside the held layer (P5.42, D-pending; was 5.2); 5.14: + a focused scroll container keeps its scrolling keys (P5.22; was 5); 4.96: + binding records (command source, own/inherited when, args), the bindings cell (P5.9; was 4.5)
  entry('@3sln/ui/commands', 'src/spine/commands.js', 6.3), // 6.2: + params (state, run(values) with defaults, the fields option) (P5.11; was 6.1)
  entry('@3sln/ui/pick', 'src/compositions/pick/index.js', 8.5), // 8.46: + short-screen sheet without grip/title, a direction change re-runs an open step, mirrored row-action arrow (P5.29, D-pending; was 8.4); 8.34: + link-out action beside the option, Back restores the highlight, nudge announcement, hint(), no-op nudges, RTL signs, empty-text parity, crumb truncation (P5.27, D-pending; was 7.85); 7.80: + status rows, disabled refusal, step stack and Back, Page clamp, aria-expanded, keyboard fit, active bar (P5.26, D-pending; was 7.25); 7.21: the driver (create + live picks) replaces the service (P5.3a)
  entry('@3sln/ui/select', 'src/compositions/select/index.js', 7.9), // 7.85 (7,85x B): + trial round 2 fixes (P5.53, D-pending; was 7.4): detail yields first in the trigger, wrapping popup details, the sheet's kept height, the forced-colours error line, one description text, a press that never scrolls, a mouse open as a popover; 7.37 (7,37x B): + trial round 1 fixes (P5.50, D-pending; was 6.8): wrapping-label name, search icon and placeholder, scroll-into-view settling, truncation, touch sheet, invalid state, one-Tab, forced-colour selected row, disabled reason, group separator, icon column; 6.7 (new, P5.46, D-pending): P5.46: the choice control (trigger, listbox popup, adaptive filter, custom rendering, form association)
  entry('@3sln/ui/pick/commands (shared by palette and search)', 'src/compositions/pick/commands.js', 1),
  entry('@3sln/ui/palette', 'src/compositions/palette/index.js', 3.35), // 3.29: + the lexical matcher (shared with search, counted in both), groups while typing, the opening chord closes (P5.26, D-pending; was 2.5); 2.42: + the Add shortcut row action (P5.9; was 2)
  entry('@3sln/ui/fields', 'src/compositions/fields/index.js', 5.35), // 5.33 (5,33x B): + the choice control is an x3ui-select loaded on first use, and the shared --x3-field-inline-size on every control (P5.46, D-pending; was 5.05; this environment measured the unchanged base at 5.11); 5.04: + a range readout that reserves its widest value, so the slider never moves (was 5); 4.97: + invalid() for custom controls, reveal() above the keyboard for every rendered field, range-naming reasons (P5.34, D-pending; was 4.7); 4.65: + the typed controls' reason, aria-errormessage and Escape draft revert, reason() (P5.30, D-pending; was 4.4); 4.33: + the typed step's current value and format hint (P5.27, D-pending; was 4.3); 4.22: + FAST, the resolver table, paramsOf, provide(), the toggle step (P5.11; was 4)
  entry('@3sln/ui/fields/fast: strip, drag and hint controls (lazy, loaded by nook)', 'src/compositions/fields/fast.js', 4.45), // 4.40: + the drag controls open along any inward direction: a frame rotated to it (down from a strip along the top), a rotated gauge (P5.51, D-pending; was 4.1); 4.06 here with no change to fast.js or schema.js (the unchanged base measured 4.08 in this environment; was 4.05, P5.46 note); 4.03: + the strip's range readout reserves its widest value (was 4); 3.94: + the column that never overlaps (shifted), 12 px digits, the current option in the spoken row (P5.35); 3.88: three presentations for list and range types, their sheet and the drag geometry (P5.11)
  entry('@3sln/ui/settings', 'src/compositions/settings/index.js', 5), // P5.10: prefs over stores, local store, search source, the element
  entry('@3sln/ui/settings: view (lazy)', 'src/compositions/settings/view.js', 5.25), // 5.20: + a visible label for the filter, Changed and Reset always laid out (hidden until changed), an edit during Reset all ends its Undo (P5.36, D-pending; was 5.15); 5.10: + reserved Changed line with a 44px hit area, link at the top end of a narrow row, Reset all with an immediate Undo and a truthful failure report; the keyboard reveal moved to fields (P5.34, D-pending; was 4.95); 4.91: + reset per row and Reset all with Undo, Changed mark, row grid, describedby/alert/status, filter count, keyboard reveal, narrow tracking, forced-colours chevron (P5.30, D-pending; was 3.1); 3.0: the <x3ui-settings> screen, loaded on first connect, rendered with dodo (P5.12; dodo not counted)
  entry('@3sln/ui/search', 'src/compositions/search/index.js', 6),
  entry('@3sln/ui/search/engines', 'src/compositions/search/engines.js', 3),
  entry('@3sln/ui/keymap', 'src/compositions/keymap/index.js', 7.95), // 7.91: + the session's keyboard-seen flag and the args override in the layer (P5.31; was 7.85); 7.79: + hints live region, readable overlay, placement that avoids what it describes, toast option, restore, sticky sheet title (P5.28; was 7.3); 7.16: the driver, hints and the editor's element; its screen is the lazy entry below (P5.13; was 12.4 with it, 12.29)
  entry('@3sln/ui/keymap: editor view (lazy)', 'src/compositions/keymap/view.js', 7.85), // 7.79: + a keycap on the pending recorder, the keyboard reason clearing, a named flags group with a visible Match after the flags, one "everywhere" choice (P5.33, D-pending; was 7.75); 7.74: + clash/refusal association, reset that never leaves a clash, inline reasons for the off recorder, plainer condition builder (P5.31; was 7.35); 7.30: + Reset all confirm and Undo, focus handling, touch-only recording, keep recording after a refusal, pending display, named shortcuts, 44 px targets (P5.28; was 6.3); 6.17: the <x3ui-keymap-editor> screen, loaded on first connect, rendered with dodo (P5.13; dodo not counted)
  entry('@3sln/ui/nook: position rules (shared by the frame and its layers)', 'src/compositions/nook/position.js', 1.1), // 1.06: + the touch swipe geometry: inward per spot, quick, groups and diagonal (P5.51, D-pending; was 1)
  entry('@3sln/ui/nook', 'src/compositions/nook/index.js', 10), // eager: frame, dock, prefs, model, anchors; the parts below load on demand
  entry('@3sln/ui/nook: menu (lazy)', 'src/compositions/nook/menu.js', 3.5), // 3.44: + one Tab stop in the quick row (P5.38, D-pending; was 3.4); 3.35: + the reason line under the quick row, the touch popover's Close, no focus ring on a popover a finger opened (P5.37, D-pending; was 3.3); 3.27: + focus back where it was, touch popover focus, wrapping quick row, forced-colours chip (P5.35, D-pending; was 3.1); 3.0: freezes the commands driver's context (P5.6)
  entry('@3sln/ui/nook: options (lazy)', 'src/compositions/nook/options.js', 2),
  entry('@3sln/ui/nook: guide (lazy)', 'src/compositions/nook/guide.js', 3.6), // 3.55: + the steps scroll inside the dialog, the practice nook stays put (P5.38, D-pending; was 3.5); 3.50: + the hint seen only on screen (IntersectionObserver), the side switch only while floating, a heading style and the practice nook's gutter (P5.37, D-pending; was 3.3); 3.28: + a pointer step, the mouse note, opens at its heading, the hint is marked once seen (P5.35, D-pending; was 3.2); ~3.0: the guide, its practice scope and the first-run hint; mostly English text (D-pending in P3.4)
  entry('@3sln/ui/nook: touch (lazy)', 'src/compositions/nook/mobile.js', 8.4), // 8.33: + the groups strip, a group's items expanding (and collapsing) beside it, the one classifier for every spot, the options' inward direction (P5.51, D-pending; was 7.55);  7.52 after P5.47 (the swipe geometry in the edge's own axes, a strip along any edge, hold then drag to move; position rules counted in their own entry; was 6.8); 6.68 after P5.35 (edge-aware cancel); 6.63 after P5.32 (live status, viewport clamping, forced-colours/reduced-motion CSS); 5.4 before: the gesture engine + its own sheet; coarse-pointer devices only (D-pending in P3.2)
  entry('@3sln/ui/nook: move (lazy)', 'src/compositions/nook/move.js', 2), // the outlines, the preview and the keyboard and mouse move (P5.47)
  entry('@3sln/ui/nook: tap presentations (lazy)', 'src/compositions/nook/present.js', 3), // 2.88 after P5.32 (wrapping strip, thumb-side Back, viewport clamp, menu fallback); 2.48 before: strip, panel and step for an item that asks (P5.11)
  entry('@3sln/ui/nook: desktop (lazy)', 'src/compositions/nook/desktop.js', 5.5), // 5.41: + no tooltip on a hover over the strip (P5.38, D-pending; was 5.4); 5.40 after P5.37 (the hold row's remapped key, no tooltip over the strip, one border on the hints card; was 5.27 at 5.4 limit); 5.27: + the hint mode (keys owned until Alt lifts), the status region, paramsOf (P5.11; was 4.5; own code + internal anchors ~1.2 counted again, D075)
  entry('@3sln/ui/capture', 'src/compositions/capture/index.js', 1.05), // 1.02: + start(), the chooser alone, so the press that asks is the press that opens it (P5.43, D-pending; was 1); 0.97: the tab capture session and supported() (P5.40)
  entry('@3sln/ui/feedback', 'src/compositions/feedback/index.js', 1.5), // 1.49: + the share inbox read, drainShared, the marker and launchQueue handling (P5.41, D-pending; was 1); 0.96: the driver, addToDraft and the feedback.open command (P5.40)
  entry('@3sln/ui/feedback: form and capture toolbar (lazy)', 'src/compositions/feedback/view.js', 10.7), // 10.67: + verify leftovers (P5.53, D-pending; was 10.6): a compact Remove capped to its row, Capture and Done kept together (arrows follow the screen order), the grip contained; 10.51: the trial round 3 leftovers (P5.49, D-pending; was 9.7): reconcile-on-send by attachment id (draft.js), the opener kept across a session, grouped limit message, the single-scroller layout with a sticky footer and label (and the scroll padding that keeps the caret clear of them), compact landscape previews; 9.67: the trial round 2 fixes (P5.44, D-pending; was 9): wrapping toolbar and scrolling previews, tile Remove overlays, the short-height layout, the attach grid, kept-after-send, new announcements, forced-colours primary; 8.97: the trial round 1 fixes (P5.43, D-pending; was 7.75): focus rules for pickers, toolbar and previews, the limit note, capture from the press, the attach row, a pinned footer, sending and closing results, stable names, the shortcut hint; 7.71: unchanged by P5.41; re-measured in a fresh install (D-pending: was 7.7 at 7.69); 7.69: 7.69: the form, attachments, the capture toolbar, the persisted draft (IndexedDB with a memory fallback), its CSS and the i18n calls (P5.40)
  entry('@3sln/ui/feedback/share (service worker)', 'src/compositions/feedback/share.js', 0.75), // 0.69: handleShare, shareTarget and the inbox writer (P5.41)
  entry('@3sln/ui/toast', 'src/compositions/toast/index.js', 3.2), // toast ~2 + internal anchors ~1.2 (nook's own budget counts anchors again)
  entry('@3sln/ui/toolbar', 'src/compositions/toolbar/index.js', 5.1), // 5.04: + an x3ui-select folds into More like a native select (P5.46, D-pending; was 5); 4.92: a select folds into More as a submenu, value-fit floors, parked fields, menu typeahead (P5.19); 4.25: roving, commands mirror, RTL, coarse targets; the element resolves its driver (P5.3a); measure-once folding, focus handoff, menu hints and reasons (P5.17)
  entry('@3sln/ui/media', 'src/compositions/media/index.js', 6), // 5.90: + knob gap via masks, preview ARIA, bubble pinned, aria-hidden (P5.24; was 5.9); 5.81: time tip popover + hover, commit on cancel, Escape, throttled ARIA, scoped keys, big-step verbs, radios (P5.22; was 4.5); 4.46: the transport is cells; verbs derive from them (P5.8; was 4.3)
];
