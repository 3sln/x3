import {test} from 'node:test';
import assert from 'node:assert/strict';

test('smoke: the node:test suite runs', () => {
  assert.equal(1 + 1, 2);
});
