import assert from 'node:assert/strict';
import { test } from 'node:test';
import { typedDateTexts } from '../js/person/age-check.js';

test('someone not in the tree yet is warned about a date that cannot be right', () => {
  const texts = (values) => Object.values(typedDateTexts(values)).map((list) => list.length);
  assert.deepEqual(texts({ birth_date: '2990' }), [1, 0]);
  assert.deepEqual(texts({ birth_date: '1980', deceased: true, death_date: '1970' }), [1, 1]);
  assert.deepEqual(texts({ birth_date: '1980' }), [0, 0]);
});
