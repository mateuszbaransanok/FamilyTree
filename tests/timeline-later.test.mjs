import test from 'node:test';
import assert from 'node:assert/strict';
import { bigFamily } from './helpers/families.js';
import { timeline } from '../js/tree/timeline.js';

test('the lines can come after the cards, and the same chart again has them at once', () => {
  const ix = bigFamily(40);
  const home = [...ix.byId.keys()][0];
  const later = timeline(ix, home, { stretch: { x: 1.13, y: 1.07 }, isLinesLater: true });
  assert.deepEqual(later.links, []);
  const found = later.lines();
  assert.ok(found.length > 0);
  const again = timeline(ix, home, { stretch: { x: 1.13, y: 1.07 }, isLinesLater: true });
  assert.equal(again.lines, undefined, 'known already');
  assert.equal(again.links, found);
  assert.deepEqual(timeline(ix, home, { stretch: { x: 1.13, y: 1.07 } }).links, found);
});
