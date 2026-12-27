import assert from 'node:assert/strict';
import { test } from 'node:test';
import { groupWith } from '../js/tree/picking.js';

const nobody = { group: [], selected: null, single: false, lines: [] };

test('another click adds a person to the selected ones or removes them', () => {
  assert.deepEqual(groupWith(nobody, 'a'), ['a']);
  assert.deepEqual(groupWith({ ...nobody, selected: 'a' }, 'b'), ['a', 'b']);
  assert.deepEqual(groupWith({ ...nobody, group: ['a', 'b'] }, 'a'), ['b']);
});

test('holding a finger never removes, also with only that family shown', () => {
  const compact = { ...nobody, single: true, lines: ['a'] };
  assert.deepEqual(groupWith(compact, 'a', true), ['a']);
  assert.deepEqual(groupWith(compact, 'b', true), ['a', 'b']);
});
