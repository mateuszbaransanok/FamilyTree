import test from 'node:test';
import assert from 'node:assert/strict';
import { ourTree } from './helpers/families.js';
import { buildIndex } from '../js/family/family-index.js';
import { VIEWS } from '../js/tree/views.js';
import { boxesOf, dotsOf, treeIn } from '../js/tree/wood-parts.js';

globalThis.matchMedia = () => ({ matches: false }); // asked for as soon as the module opens
const { tilesFor } = await import('../js/tree/sharp-wood.js');
const { levelOf } = await import('../js/tree/wood-piece.js');

const phone = { w: 375, h: 751 };
const view = { x: 100, y: -50, scale: 0.8 };
const bounds = { x0: -5000, x1: 5000, y0: -5000, y1: 5000 };
const keys = (tiles) => tiles.map(({ key }) => key);

test('the tiles cover the screen, from the middle, and stay the same after a small move or zoom', () => {
  const tiles = tilesFor(view, phone, bounds);
  const side = 192 / levelOf(view.scale);
  const isCovered = (x, y) =>
    tiles.some((tile) => x >= tile.x && x <= tile.x + side && y >= tile.y && y <= tile.y + side);
  for (const [x, y] of [
    [0, 0],
    [phone.w, 0],
    [0, phone.h],
    [phone.w, phone.h],
  ])
    assert.ok(isCovered((x - view.x) / view.scale, (y - view.y) / view.scale));
  assert.ok(tiles.length < 45, String(tiles.length));
  assert.ok(tiles[0].away < 1 && tiles[0].away <= tiles.at(-1).away);
  const known = new Set(keys(tiles));
  const isMostlyKnown = (next) => keys(next).filter((key) => known.has(key)).length > next.length * 0.6;
  assert.ok(isMostlyKnown(tilesFor({ ...view, x: 60 }, phone, bounds)));
  assert.ok(isMostlyKnown(tilesFor({ ...view, scale: 0.78 }, phone, bounds)));
});

test('there are no tiles beyond the edges of the tree', () => {
  assert.deepEqual(tilesFor({ ...view, x: 90_000 }, phone, bounds), []);
});

test('a tile has only what reaches into it, and always the trunk', () => {
  const { wood } = VIEWS.tree.layout(buildIndex(ourTree()), 'jozef');
  const dots = dotsOf(wood);
  const tree = treeIn({ x0: 0, x1: 200, y0: -900, y1: -700 }, wood, { dots, boxes: boxesOf(wood, dots) });
  assert.equal(tree.chains[0], wood.chains[0]);
  assert.ok(tree.chains.length > 1 && tree.chains.length < wood.chains.length / 4);
  assert.ok(tree.leaves.flat().length < wood.leaves.flat().length / 4);
});
