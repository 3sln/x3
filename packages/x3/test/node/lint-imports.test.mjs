import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, mkdirSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {lintImports} from '../../scripts/lint-imports.mjs';

function tree(coreSrc) {
  const root = mkdtempSync(join(tmpdir(), 'lint-'));
  mkdirSync(join(root, 'core'));
  mkdirSync(join(root, 'compositions/pick'), {recursive: true});
  writeFileSync(join(root, 'compositions/pick/index.js'), 'export {};');
  writeFileSync(join(root, 'core/index.js'), coreSrc);
  return root;
}

test('clean core passes', () => {
  assert.deepEqual(lintImports(tree("import './x.js'; export {};")), []);
});

test('relative core -> composition fails', () => {
  assert.equal(lintImports(tree("import '../compositions/pick/index.js';")).length, 1);
});

test('dynamic and bare-specifier imports fail', () => {
  assert.equal(lintImports(tree("await import('@3sln/x3/pick');")).length, 1);
  assert.equal(lintImports(tree("export * from '@3sln/x3/nook';")).length, 1);
});

test('the registries are core; only the lazy preferences screen may import a composition, and only the adaptive fields', () => {
  const root = tree("import './commands.js'; import './prefs.js';");
  mkdirSync(join(root, 'compositions/adaptive-fields'));
  writeFileSync(join(root, 'compositions/adaptive-fields/index.js'), 'export {};');
  writeFileSync(join(root, 'core/preferences-view.js'), "import '../compositions/adaptive-fields/index.js';");
  assert.deepEqual(lintImports(root), []);
  writeFileSync(join(root, 'core/preferences-view.js'), "import '../compositions/adaptive-fields/index.js'; import '../compositions/pick/index.js';");
  assert.deepEqual(lintImports(root), ["core/preferences-view.js: core/preferences-view.js imports composition '../compositions/pick/index.js'"]);
  writeFileSync(join(root, 'core/prefs.js'), "import '../compositions/adaptive-fields/index.js';");
  assert.equal(lintImports(root).length, 2, 'any other core module may not');
});

test('dodo only through the internal seam: core and compositions may not import it', () => {
  assert.equal(lintImports(tree("await import('@3sln/dodo');")).length, 1);
  const root = tree('export {};');
  mkdirSync(join(root, 'internal'));
  writeFileSync(join(root, 'internal/dodo.js'), "export const load = () => import('@3sln/dodo/reactive');");
  writeFileSync(join(root, 'compositions/pick/view.js'), "import {h} from '@3sln/dodo';");
  assert.deepEqual(lintImports(root), ["compositions/pick/view.js: a composition imports dodo '@3sln/dodo'"]);
});
