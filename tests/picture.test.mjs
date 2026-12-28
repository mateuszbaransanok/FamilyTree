import test from 'node:test';
import assert from 'node:assert/strict';
import { scaleFor } from '../js/picture/draw-picture.js';
import { linesOfText } from '../js/picture/text-lines.js';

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
