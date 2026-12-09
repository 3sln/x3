// The `development` and default builds (package.json "imports": #dev). `bun run test` runs the
// suites under --conditions=development; `bun run test:node:default` runs them against the default
// build, where the dev-only checks (asserted by the other suites) are folded away and fail by design.
import test from 'node:test';
import assert from 'node:assert/strict';
import {DEV} from '#dev';
import {reserved, loadReserved} from '../../src/command-system/reserved.js';

const PC = {mac: false};

test('reserved tables: present at once in development, loaded on demand otherwise', async () => {
  if (DEV) assert.equal(reserved(PC)['Ctrl+w'], 'closes the tab');
  else assert.equal(reserved(PC)['Ctrl+w'], undefined, 'the default build ships the tables lazily');
  await loadReserved();
  assert.equal(reserved(PC)['Ctrl+w'], 'closes the tab');
  assert.equal(reserved({mac: true})['Meta+h'], 'hides the application');
  assert.equal(reserved(PC, {'Mod+J': 'opens downloads'})['Ctrl+j'], 'opens downloads');
});
