import test from 'node:test';
import assert from 'node:assert/strict';
import { scaleFor } from '../js/picture/canvas.js';
import { ratioOf as ratioOfFormat } from '../js/picture/formats.js';
import { layoutInShape, padded } from '../js/picture/page-shape.js';
import { linesOfText } from '../js/picture/text-lines.js';
import { buildIndex } from '../js/family/family-index.js';
import { scopeOf } from '../js/person/scope.js';
import { illustration } from '../js/tree/illustration.js';
import { lineage } from '../js/tree/lineage.js';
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
  assert.equal(scaleFor(500, 500, 16e6), 2);
  for (const [w, h] of [
    [30000, 1500],
    [9000, 6000],
  ]) {
    const scale = scaleFor(w, h, 16e6);
    assert.ok(w * h * scale ** 2 <= 16e6 + 1 && Math.max(w, h) * scale <= 16000);
  }
});

test('in every view the family fills the chosen format, and nobody covers anyone', () => {
  const ours = buildIndex(ourTree());
  const big = bigFamily(150);
  const families = [
    [ours, [...ours.byId.keys()][0], null],
    [big, 'p60', scopeOf(big, ['p60'], 'line')],
  ];
  const ratioOf = ({ x0, x1, y0, y1 }) => (x1 - x0) / (y1 - y0);
  for (const layoutOf of [illustration, lineage, timeline])
    for (const [ix, home, only] of families)
      for (const ratio of [ratioOfFormat('a4', 'across'), ratioOfFormat('phone', 'upright')]) {
        const layoutWith = (stretch) => layoutOf(ix, home, { only, stretch });
        const { nodes, bounds } = layoutInShape(layoutWith, (layout) => layout.bounds, ratio);
        const off = ratioOf(bounds) / ratio;
        assert.ok(off > 0.85 && off < 1.15, `${layoutOf.name} ${ratio}: ${off}`);
        assert.ok(Math.abs(ratioOf(padded(bounds, ratio)) - ratio) < 0.001);
        for (const [i, a] of nodes.entries())
          for (const b of nodes.slice(i + 1))
            assert.ok(Math.abs(a.x - b.x) * 2 >= a.cw + b.cw - 1 || Math.abs(a.y - b.y) >= a.h);
      }
});

test('a format can be turned, and the chart alone keeps its own shape', () => {
  assert.equal(ratioOfFormat('a4', 'across') * ratioOfFormat('a4', 'upright'), 1);
  assert.ok(ratioOfFormat('computer', 'across') > 1);
  assert.equal(ratioOfFormat('square', 'upright'), 1);
  assert.equal(ratioOfFormat('chart', 'across'), null);
});
