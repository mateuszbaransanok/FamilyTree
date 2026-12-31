import test from 'node:test';
import assert from 'node:assert/strict';
import { holdPlace } from '../js/tree/staying.js';

const layoutOf = (places) => ({
  nodes: Object.entries(places).map(([id, [x, y]]) => ({ key: id, x, y, rows: [{ id }] })),
});
const treeOf = (places, view = {}) => ({
  layout: layoutOf(places),
  view: { x: 200, y: 200, scale: 2, fitted: false, size: () => ({ w: 400, h: 400 }), ...view },
});
const BEFORE = { middle: [0, 0], beside: [50, 0], far: [500, 100] };
const AFTER = { middle: [10, -4000], beside: [90, -4100], far: [500, -9000], added: [0, 0] };

function shiftFor(anchor, after, view) {
  const tree = treeOf(BEFORE, view);
  const shiftAfter = holdPlace(tree, anchor);
  tree.layout = layoutOf(after);
  return shiftAfter();
}

test('the anchor stays in place, and without one the person in the middle of the screen', () => {
  assert.deepEqual(shiftFor('far', AFTER), { dx: 0, dy: 18200 });
  assert.deepEqual(shiftFor(null, AFTER), { dx: -20, dy: 8000 });
  assert.deepEqual(shiftFor('added', AFTER), { dx: -20, dy: 8000 }, 'someone just added had no place before');
});

test('when the one in the middle is gone, the next nearest stays', () => {
  const { middle: _, ...others } = AFTER;
  assert.deepEqual(shiftFor(null, others), { dx: -80, dy: 8200 });
  assert.equal(shiftFor(null, { added: [0, 0] }), null);
});

test('a chart fitted to the window does not hold anyone but the anchor', () => {
  assert.equal(shiftFor(null, AFTER, { fitted: true }), null);
  assert.deepEqual(shiftFor('middle', AFTER, { fitted: true }), { dx: -20, dy: 8000 });
});
