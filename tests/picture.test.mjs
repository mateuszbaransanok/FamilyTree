import test from 'node:test';
import assert from 'node:assert/strict';
import { AREAS, RADIUS, scaleFor } from '../js/picture/canvas.js';
import { EFFECTS, EXTENTS, FILLS, USUAL_CARDS, cardStyle } from '../js/picture/card-styles.js';
import { QUALITIES, ratioOf as ratioOfFormat, turnOf } from '../js/picture/formats.js';
import { padded } from '../js/picture/page-shape.js';
import { WHOLE, movedBy, zoomedBy } from '../js/picture/zooming.js';
import { linesOfText } from '../js/picture/text-lines.js';
import { buildIndex } from '../js/family/family-index.js';
import { scopeOf } from '../js/person/scope.js';
import { illustration } from '../js/tree/illustration.js';
import { lineage } from '../js/tree/lineage.js';
import { MOST_ROOM } from '../js/tree/look.js';
import { layoutInShape, ratioOf } from '../js/tree/shape.js';
import { timeline } from '../js/tree/timeline.js';
import { bigFamily, ourTree } from './helpers/families.js';

const fits = (text) => text.length <= 10;

test('names on the picture break after a space or a hyphen, and long words anywhere', () => {
  assert.deepEqual(linesOfText('', fits), []);
  assert.deepEqual(linesOfText('Anna Teresa', fits), ['Anna', 'Teresa']);
  assert.deepEqual(linesOfText('Nowak-Kowalska', fits), ['Nowak-', 'Kowalska']);
  assert.deepEqual(linesOfText('Abcdefghijklmno', fits), ['Abcdefghij', 'klmno']);
  assert.deepEqual(linesOfText('Anna Teresa Zofia Barbara', fits), ['Anna', 'Teresa Zo…']);
});

test('a large tree makes a picture the device can still draw', () => {
  assert.equal(scaleFor(500, 500, { photoSide: 4 * RADIUS, maxArea: 16e6 }), 2);
  for (const [w, h] of [
    [30000, 1500],
    [9000, 6000],
  ]) {
    const scale = scaleFor(w, h, { photoSide: 4 * RADIUS, maxArea: 16e6 });
    assert.ok(w * h * scale ** 2 <= 16e6 + 1 && Math.max(w, h) * scale <= 16000);
  }
});

test('photos are as large as the quality says, up to their own size', () => {
  const [maxArea] = AREAS.saved.computer;
  const sides = Object.values(QUALITIES).map(
    ({ photoSide }) => 2 * RADIUS * scaleFor(3000, 2000, { photoSide, maxArea }),
  );
  assert.deepEqual(sides.map(Math.round), [32, 64, 128, 192, 256]);
});

test('in every view the family fills the chosen format, and nobody covers anyone', () => {
  const ours = buildIndex(ourTree());
  const big = bigFamily(150);
  const families = [
    [ours, [...ours.byId.keys()][0], null],
    [big, 'p60', scopeOf(big, ['p60'], 'line')],
  ];
  for (const layoutOf of [illustration, lineage, timeline])
    for (const [ix, home, only] of families)
      for (const ratio of [ratioOfFormat('7:5', 'across'), ratioOfFormat('20:9', 'upright')]) {
        const layoutWith = (stretch, isSketch) => layoutOf(ix, home, { only, stretch, isSketch });
        const { nodes, bounds } = layoutInShape(
          layoutWith,
          (layout) => layout.bounds,
          ratio,
          MOST_ROOM.picture,
        );
        const off = ratioOf(bounds) / ratio;
        assert.ok(off > 0.85 && off < 1.15, `${layoutOf.name} ${ratio}: ${off}`);
        assert.ok(Math.abs(ratioOf(padded(bounds, ratio)) - ratio) < 0.001);
        for (const [i, a] of nodes.entries())
          for (const b of nodes.slice(i + 1))
            assert.ok(Math.abs(a.x - b.x) * 2 >= a.cw + b.cw - 1 || Math.abs(a.y - b.y) >= a.h);
      }
});

test('a format can be turned, and the chart keeps its proportions', () => {
  assert.equal(ratioOfFormat('7:5', 'across') * ratioOfFormat('7:5', 'upright'), 1);
  assert.ok(ratioOfFormat('16:9', 'across') > 1);
  assert.equal(ratioOfFormat('1:1', 'upright'), 1);
  assert.equal(ratioOfFormat('chart', 'across'), null);
});

test('a format is turned like the chart until someone chooses', () => {
  const [high, wide] = [0.8, 1.5];
  assert.equal(turnOf({ format: '7:5', turn: null }, high), 'upright');
  assert.equal(turnOf({ format: '7:5', turn: null }, wide), 'across');
  assert.equal(turnOf({ format: '7:5', turn: 'across' }, high), 'across');
  assert.equal(turnOf({ format: '20:9', turn: null }, wide), 'upright');
  assert.equal(turnOf({ format: 'chart', turn: 'across' }, high), 'upright', 'the chart stands as it is');
});

test('the preview zooms around a point, never leaves its frame, and goes back to the whole picture', () => {
  const size = { w: 400, h: 300 };
  const closer = zoomedBy(WHOLE, 2, { x: 100, y: 100 }, size, 8);
  assert.deepEqual(closer, { x: -100, y: -100, scale: 2 });
  assert.deepEqual(movedBy(closer, 500, -900, size), { x: 0, y: -300, scale: 2 });
  assert.equal(zoomedBy(closer, 100, { x: 0, y: 0 }, size, 8).scale, 8);
  assert.deepEqual(zoomedBy(closer, 0.1, { x: 390, y: 10 }, size, 8), WHOLE);
});

test('the background of the cards can have every colour with every effect and size, or none at all', () => {
  assert.ok(!cardStyle(USUAL_CARDS).isCompact && cardStyle(USUAL_CARDS).opacity === 1);
  for (const fill of Object.keys(FILLS))
    for (const effect of Object.keys(EFFECTS))
      for (const extent of Object.keys(EXTENTS)) {
        const style = cardStyle({ fill, effect, extent });
        assert.equal(!!style.fill, fill !== 'none');
        assert.ok(style.opacity > 0 && style.opacity <= 1);
        if (!style.fill) assert.ok(style.isCompact && !style.isBlurred && !style.isSeeThrough);
      }
});
