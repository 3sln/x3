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
  assert.equal(lintImports(tree("await import('@3sln/ui/pick');")).length, 1);
  assert.equal(lintImports(tree("export * from '@3sln/ui/nook';")).length, 1);
});
