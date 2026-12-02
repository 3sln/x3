// The source strings @3sln/ui itself renders. This module exists so that
// `bun run i18n` (bab-extract) can see them: components call the same literals
// through `i18n.for(el, 'x3ui')`. Keep the two in step; a test checks the
// shipped catalogues against the extracted template.
import {createTranslator} from '@3sln/bab';

const tr = createTranslator().scope('x3ui');
const nook = tr.scope('nook');
const media = tr.scope('media');
const pick = tr.scope('pick');
const palette = tr.scope('palette');

export const source = {
  close: tr('Close'),
  cancel: tr('Cancel'),
  ok: tr('OK'),
  dismiss: tr('Dismiss'),
  undo: tr('Undo'),
  notifications: tr('Notifications'),
  search: tr('Search'),
  noResults: tr('No results'),
  more: tr('More'),
  moreActions: tr('More actions'),
  menu: tr('Menu'),
  selected: tr('{#} selected', {count: 2}).singular('{#} selected'),
  items: tr('{#} items', {count: 2}).singular('{#} item'),
  nookMenu: nook('Menu'),
  nookBack: nook('Back'),
  mediaPlay: media('Play'),
  mediaPause: media('Pause'),
  mediaSeek: media('Seek'),
  mediaSpeed: media('Speed'),
  mediaSleep: media('Sleep timer'),
  mediaOff: media('Off'),
  mediaEndOfChapter: media('End of chapter'),
  mediaNext: media('Next chapter'),
  mediaPrev: media('Previous chapter'),
  searchTop: tr('Top hit'),
  searchCommands: tr('Commands'),
  mediaNow: media('Now playing'),
  mediaPosition: media('{current} of {total}'),
  mediaBack: media('Back {#} seconds', {count: 2}).singular('Back {#} second'),
  mediaForward: media('Forward {#} seconds', {count: 2}).singular('Forward {#} second'),
  mediaMinutes: media('{#} minutes', {count: 2}).singular('{#} minute'),
  pickMore: pick('Show {#} more', {count: 2}),
  pickSlow: pick('still searching…'),
  pickDown: pick('unavailable'),
  pickTimeout: pick('timed out'),
  pickResults: pick('{#} results', {count: 2}).singular('{#} result'),
  pickNone: pick('No results'),
  pickSearching: pick('Searching…'),
  pickNoneFor: pick('No results for “{q}”', {q: ''}),
  pickType: pick('Type to search'),
  pickResultsLabel: pick('Results'),
  pickSet: pick('Set to {v}', {v: ''}),
  pickCurrent: pick('current'),
  pickRecent: pick('Recent'),
  paletteTitle: palette('Command palette'),
  paletteRun: palette('Run a command…'),
  paletteNone: palette('No commands'),
  paletteCommands: palette('Commands'),
};
