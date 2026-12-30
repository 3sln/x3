// The semantic icon vocabulary (the keys apps use), its Lucide and Material Symbols mappings,
// the lazy group shards and the layer annotations. Pure data: scripts/bake-icons.mjs turns it
// into the generated files under src/icons/. Adding a semantic key is a mapping line here, a
// group entry and (optionally) a layer annotation, then `bun run bake`.

/** Shipped in the core bundle (always present, no fetch). */
export const CORE = ['close', 'back', 'more', 'more-vertical', 'chevron-down', 'chevron-up', 'chevron-left', 'chevron-right',
  'check', 'add', 'search', 'menu', 'help', 'error', 'warning', 'info'];

/** Lazy shards: 10 to 25 icons each (D038), one static import() per shard. */
export const GROUPS = {
  nav: ['forward', 'home', 'discover', 'library', 'inspector', 'expand', 'collapse', 'external', 'go-to', 'link', 'layers'],
  actions: ['remove', 'edit', 'delete', 'copy', 'share', 'download', 'upload', 'settings', 'filter', 'sort', 'refresh', 'undo', 'redo', 'drag', 'move', 'flag', 'cloud', 'cloud-download', 'zoom-in', 'zoom-out'],
  media: ['play', 'pause', 'skip-back', 'skip-forward', 'replay', 'forward-skip', 'volume', 'mute', 'record', 'stop', 'headphones', 'mic', 'speed', 'timer', 'chapters', 'waveform', 'cast', 'camera'],
  content: ['book', 'bookmark', 'list', 'file', 'folder', 'image', 'text', 'bold', 'italic', 'heading', 'quote', 'code', 'annotate', 'comment', 'highlight'],
  status: ['success', 'lock', 'unlock', 'show', 'hide', 'star', 'heart', 'bell', 'bell-dot', 'offline'],
  system: ['user', 'users', 'study', 'light', 'dark', 'system', 'keyboard', 'command', 'calendar', 'clock'],
};

/** semantic key -> Lucide icon name */
export const LUCIDE = {
  close: 'x', back: 'arrow-left', forward: 'arrow-right', 'chevron-down': 'chevron-down', 'chevron-up': 'chevron-up',
  'chevron-left': 'chevron-left', 'chevron-right': 'chevron-right', more: 'ellipsis', 'more-vertical': 'ellipsis-vertical',
  menu: 'menu', search: 'search', add: 'plus', remove: 'minus', check: 'check', edit: 'pencil', delete: 'trash-2', copy: 'copy',
  share: 'share', download: 'download', upload: 'upload', external: 'external-link', 'go-to': 'circle-arrow-right', link: 'link', settings: 'sliders-horizontal',
  filter: 'list-filter', sort: 'arrow-up-down', refresh: 'refresh-cw', undo: 'undo-2', redo: 'redo-2', drag: 'grip-vertical', move: 'move',
  expand: 'maximize-2', collapse: 'minimize-2', play: 'play', pause: 'pause', 'skip-back': 'skip-back', 'skip-forward': 'skip-forward',
  replay: 'rotate-ccw', 'forward-skip': 'rotate-cw', volume: 'volume-2', mute: 'volume-x', record: 'circle', stop: 'square',
  headphones: 'headphones', mic: 'mic', speed: 'gauge', timer: 'timer', chapters: 'list-music', waveform: 'audio-lines', cast: 'cast',
  book: 'book-open', library: 'library', bookmark: 'bookmark', list: 'list', file: 'file', folder: 'folder', image: 'image',
  text: 'type', bold: 'bold', italic: 'italic', heading: 'heading', quote: 'quote', code: 'code', annotate: 'message-square-text', comment: 'message-square',
  highlight: 'highlighter', info: 'info', warning: 'triangle-alert', error: 'circle-alert', success: 'circle-check',
  help: 'circle-question-mark', lock: 'lock', unlock: 'lock-open', show: 'eye', hide: 'eye-off', star: 'star', heart: 'heart',
  bell: 'bell', 'bell-dot': 'bell-dot', offline: 'wifi-off', cloud: 'cloud', 'cloud-download': 'cloud-download', user: 'user',
  users: 'users', home: 'house', discover: 'compass', layers: 'layers', study: 'graduation-cap', light: 'sun', dark: 'moon',
  system: 'monitor', keyboard: 'keyboard', command: 'command', calendar: 'calendar', clock: 'clock', flag: 'flag', inspector: 'panel-right',
  camera: 'camera', 'zoom-in': 'zoom-in', 'zoom-out': 'zoom-out',
};

/** semantic key -> Material Symbols (Rounded) icon name */
export const MATERIAL = {
  close: 'close', back: 'arrow_back', forward: 'arrow_forward', 'chevron-down': 'keyboard_arrow_down', 'chevron-up': 'keyboard_arrow_up',
  'chevron-left': 'chevron_left', 'chevron-right': 'chevron_right', more: 'more_horiz', 'more-vertical': 'more_vert', menu: 'menu',
  search: 'search', add: 'add', remove: 'remove', check: 'check', edit: 'edit', delete: 'delete', copy: 'content_copy', share: 'share',
  download: 'download', upload: 'upload', external: 'open_in_new', 'go-to': 'arrow_circle_right', link: 'link', settings: 'settings', filter: 'filter_list', sort: 'sort',
  refresh: 'refresh', undo: 'undo', redo: 'redo', drag: 'drag_indicator', move: 'open_with', expand: 'open_in_full', collapse: 'close_fullscreen',
  play: 'play_arrow', pause: 'pause', 'skip-back': 'skip_previous', 'skip-forward': 'skip_next', replay: 'replay', 'forward-skip': 'forward_10',
  volume: 'volume_up', mute: 'volume_off', record: 'fiber_manual_record', stop: 'stop', headphones: 'headphones', mic: 'mic', speed: 'speed',
  timer: 'timer', chapters: 'queue_music', waveform: 'graphic_eq', cast: 'cast', book: 'menu_book', library: 'local_library',
  bookmark: 'bookmark', list: 'list', file: 'description', folder: 'folder', image: 'image', text: 'text_fields', bold: 'format_bold',
  italic: 'format_italic', heading: 'title', quote: 'format_quote', code: 'code', annotate: 'comment', comment: 'chat_bubble', highlight: 'ink_highlighter',
  info: 'info', warning: 'warning', error: 'error', success: 'check_circle', help: 'help', lock: 'lock', unlock: 'lock_open',
  show: 'visibility', hide: 'visibility_off', star: 'star', heart: 'favorite', bell: 'notifications', 'bell-dot': 'notifications_unread',
  offline: 'wifi_off', cloud: 'cloud', 'cloud-download': 'cloud_download', user: 'person', users: 'group', home: 'home', discover: 'explore',
  layers: 'layers', study: 'school', light: 'light_mode', dark: 'dark_mode', system: 'desktop_windows', keyboard: 'keyboard',
  command: 'keyboard_command_key', calendar: 'calendar_today', clock: 'schedule', flag: 'flag', inspector: 'right_panel_open',
  camera: 'photo_camera', 'zoom-in': 'zoom_in', 'zoom-out': 'zoom_out',
};

/**
 * Lucide layer annotations in the shared vocabulary (base | accent | solid): child index -> classes.
 * Unlisted children are base. Indexes are checked against the pinned package by the generator.
 */
export const LUCIDE_LAYERS = {
  'bell-dot': {2: 'accent solid'}, 'cloud-download': {0: 'accent', 2: 'accent'}, success: {0: 'accent solid'}, offline: {6: 'accent'},
  heart: {0: 'solid'}, bell: {1: 'solid'}, dark: {0: 'solid'}, flag: {0: 'solid'}, star: {0: 'solid'}, bookmark: {0: 'solid'},
  record: {0: 'accent solid'}, stop: {0: 'solid'}, 'skip-back': {0: 'solid'}, 'skip-forward': {1: 'solid'}, play: {0: 'solid'},
  pause: {0: 'solid', 1: 'solid'},
};

/** Per-set metrics (viewBox, paint, optical adjustments). */
export const LUCIDE_METRICS = {viewBox: '0 0 24 24', paint: 'stroke'};
export const MATERIAL_METRICS = {viewBox: '0 -960 960 960', paint: 'fill', scale: 0.92, layers: ['base']};

/** Material glyphs offered as pins beyond the semantic map (the full ~3,900-glyph catalogue is not committed). */
export const MATERIAL_EXTRA = ['notifications_active', 'notifications_off', 'bookmark_add', 'bookmarks', 'fullscreen', 'fullscreen_exit',
  'language', 'translate', 'tune', 'shuffle', 'repeat', 'volume_down', 'volume_mute', 'first_page', 'last_page', 'arrow_upward',
  'arrow_downward', 'dashboard', 'account_circle', 'logout', 'login'];
