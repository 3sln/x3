// @3sln/ui/icons/lucide/all: opt in to pins for every Lucide icon (`lucide:<any-name>`). Without it,
// pins cover the Lucide glyphs behind the semantic keys (`lucide:trash-2`, `lucide:audio-lines`), so
// an app's bundle does not grow one tiny chunk per Lucide icon (2,490 of them) unless it asks.
import {setCatalogue} from '../../core/icons-registry.js';

setCatalogue('lucide', () => import('./catalogue-all.js'));
