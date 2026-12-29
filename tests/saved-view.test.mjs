import test from 'node:test';
import assert from 'node:assert/strict';
import { drawSavedView, viewOf } from '../js/tree/saved-view.js';

const NODES = [
  { key: 'a', x: 0, y: 0 },
  { key: 'b', x: 500, y: 100 },
];

function fakeTree(nodes = NODES) {
  const placed = [];
  return {
    placed,
    ix: { byId: new Map([['1', {}]]) },
    el: { classList: { toggle: () => {} } },
    layout: { nodes },
    mode: 'timeline',
    scope: 'ancestors',
    range: { from: -Infinity, to: 2 },
    group: ['1', '9'],
    setGroup(ids) {
      this.group = ids;
    },
    view: {
      ...{ x: -800, y: 0, scale: 2, fitted: false },
      size: () => ({ w: 400, h: 400 }),
      place: (...point) => placed.push(point),
    },
    showMode(mode) {
      this.mode = mode;
    },
    render: () => {},
    fit: () => placed.push('fit'),
  };
}
const saved = (tree) => JSON.parse(JSON.stringify(viewOf(tree)));

test('the view comes back the same, without people who are gone', () => {
  const tree = fakeTree();
  drawSavedView(tree, saved(fakeTree()));
  assert.deepEqual(tree.placed, [[500, 100, 2]]);
  assert.deepEqual(tree.range, { from: -Infinity, to: 2 });
  assert.deepEqual([tree.group, tree.scope], [['1'], 'ancestors']);
});

test('the position follows its card, and without the card the tree fits the window', () => {
  const moved = fakeTree([{ key: 'b', x: 700, y: 100 }]);
  drawSavedView(moved, saved(fakeTree()));
  assert.deepEqual(moved.placed, [[700, 100, 2]]);

  const gone = fakeTree([{ key: 'a', x: 0, y: 0 }]);
  drawSavedView(gone, saved(fakeTree()));
  assert.deepEqual(gone.placed, ['fit']);

  const fitted = fakeTree();
  fitted.view.fitted = true;
  const again = fakeTree();
  drawSavedView(again, saved(fitted));
  assert.deepEqual(again.placed, ['fit']);
});
