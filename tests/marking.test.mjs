import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toggled, withWholeCards } from '../js/tree/marking.js';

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

test('whoever joins a marked card is marked too, and an unchanged list stays the same', () => {
  const card = (...ids) => ({ rows: ids.map((id) => ({ id })) });
  const nodes = [card('jerzy', 'bozena', 'robert'), card('krystian', 'joanna'), card('lilianna')];
  assert.deepEqual(withWholeCards(['bozena', 'krystian'], nodes), [
    'bozena',
    'krystian',
    'jerzy',
    'robert',
    'joanna',
  ]);
  const whole = ['lilianna'];
  assert.equal(withWholeCards(whole, nodes), whole);
});
