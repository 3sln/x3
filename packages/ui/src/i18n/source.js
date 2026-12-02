// The source strings @3sln/ui itself renders. This module exists so that
// `bun run i18n` (bab-extract) can see them: components call the same literals
// through `i18n.for(el, 'x3ui')`. Keep the two in step; a test checks the
// shipped catalogues against the extracted template.
import {createTranslator} from '@3sln/bab';

const tr = createTranslator().scope('x3ui');
const nook = tr.scope('nook');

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
  menu: tr('Menu'),
  selected: tr('{#} selected', {count: 2}).singular('{#} selected'),
  items: tr('{#} items', {count: 2}).singular('{#} item'),
  nookMenu: nook('Menu'),
  nookBack: nook('Back'),
};
