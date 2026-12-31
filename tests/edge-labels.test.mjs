import test from 'node:test';
import assert from 'node:assert/strict';
import { buildIndex } from '../js/family/family-index.js';
import { VIEWS } from '../js/tree/views.js';
import { ourTree } from './helpers/families.js';

test('only the timeline has lines with years, and only “Generations” those with numbers', () => {
  const ix = buildIndex(ourTree());
  const [home] = ix.byId.keys();
  const linesOf = (mode, isSketch) => {
    const { years, generations = [] } = VIEWS[mode].layout(ix, home, { isSketch });
    return [!!years, generations.length > 0];
  };
  for (const isSketch of [false, true]) {
    assert.deepEqual(linesOf('tree', isSketch), [false, false]);
    assert.deepEqual(linesOf('generations', isSketch), [false, true]);
    assert.deepEqual(linesOf('timeline', isSketch), [true, false]);
  }
});
