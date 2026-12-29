import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toggled } from '../js/tree/marking.js';

test('marking a card again removes the mark', () => {
  assert.deepEqual(toggled([], ['a']), ['a']);
  assert.deepEqual(toggled(['a'], ['b']), ['a', 'b']);
  assert.deepEqual(toggled(['a', 'b'], ['a']), ['b']);
});

test('a couple is marked together, also when one of them already was', () => {
  assert.deepEqual(toggled(['x'], ['a', 'b']), ['x', 'a', 'b']);
  assert.deepEqual(toggled(['a', 'x'], ['a', 'b']), ['x', 'a', 'b']);
  assert.deepEqual(toggled(['x', 'a', 'b'], ['a', 'b']), ['x']);
});
