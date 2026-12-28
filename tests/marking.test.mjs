import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toggled } from '../js/tree/marking.js';

test('marking a person again removes the mark', () => {
  assert.deepEqual(toggled([], 'a'), ['a']);
  assert.deepEqual(toggled(['a'], 'b'), ['a', 'b']);
  assert.deepEqual(toggled(['a', 'b'], 'a'), ['b']);
});
