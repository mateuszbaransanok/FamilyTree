import test from 'node:test';
import assert from 'node:assert/strict';
import { glider } from '../js/tree/glide.js';

const START = { x: 0, y: 0, scale: 1 };
const END = { x: 100, y: -200, scale: 0.5 };

function start() {
  const frames = new Map();
  let last = 0;
  globalThis.requestAnimationFrame = (run) => frames.set(++last, run) && last;
  globalThis.cancelAnimationFrame = (id) => frames.delete(id);
  const drawn = [];
  const goTo = glider((place) => drawn.push(place));
  const play = (now) => {
    const waiting = [...frames.values()];
    frames.clear();
    waiting.forEach((run) => run(now));
  };
  return { drawn, goTo, play, frames };
}

test('the chart glides to its new place and stops exactly there', () => {
  const { drawn, goTo, play, frames } = start();
  goTo(START, true);
  assert.deepEqual(drawn, [START], 'the first place needs no way to it');
  goTo(END, true);
  for (const now of [1000, 1100, 1200, 1400]) play(now);
  const xs = drawn.map(({ x }) => x);
  assert.deepEqual(
    xs,
    [...xs].sort((a, b) => a - b),
  );
  assert.ok(xs[2] > 0 && xs[3] < 100);
  assert.deepEqual(drawn.at(-1), END);
  assert.equal(frames.size, 0);
});

test('a move by hand ends the glide at once', () => {
  const { drawn, goTo, play, frames } = start();
  goTo(START, false);
  goTo(END, true);
  play(1000);
  goTo({ ...END, x: 7 }, false);
  assert.equal(drawn.at(-1).x, 7);
  assert.equal(frames.size, 0);
});
