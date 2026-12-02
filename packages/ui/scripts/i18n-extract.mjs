// Regenerate the translation template from the source manifest:
//   bun run i18n   (from the repo root or packages/ui)
// Writes src/i18n/template.json, a bab catalogue with null for untranslated.
import {writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {extract, formatJSON} from '@3sln/bab-extract';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const {messages, warnings} = await extract({include: ['src/i18n/source.js'], cwd: root});
for (const w of warnings) console.warn(typeof w === 'string' ? w : JSON.stringify(w));
writeFileSync(join(root, 'src/i18n/template.json'), formatJSON(messages, {locale: 'en'}));
console.log(`template: ${messages.length} messages`);
