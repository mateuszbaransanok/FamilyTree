import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.matchMedia = () => ({ matches: false }); // asked for as soon as the module opens
const { trembling } = await import('../js/tree/tremble.js');

const placeOf = (x, y) => ({ x, y });
const move = (clientX, timeStamp) => ({ pointerType: 'mouse', clientX, clientY: 0, buttons: 0, timeStamp });

test('only the leaves on the way of the mouse move, first the way it goes, and then they settle', () => {
  const frames = [];
  globalThis.requestAnimationFrame = (run) => frames.push(run);
  globalThis.cancelAnimationFrame = () => {};
  const wind = trembling(() => {});
  const [passed, behind, aside] = wind.plant([
    { x: 60, y: 5 },
    { x: 200, y: 0 },
    { x: 60, y: 90 },
  ]);
  wind.follow(move(100, 0), { placeOf });
  wind.follow(move(20, 16), { placeOf });
  let time = 16;
  const draw = () => frames.shift()((time += 16));
  draw();
  draw();
  assert.ok(passed.bent > 0 && passed.way.x === -1, 'to the left, like the mouse');
  assert.deepEqual([behind.shake, aside.shake], [0, 0]);
  for (let i = 0; i < 200 && frames.length; i++) draw();
  assert.deepEqual([frames.length, passed.shake, Math.abs(passed.bent)], [0, 0, 0]);
  wind.follow(move(300, 9000), { placeOf });
  assert.equal(behind.shake, 0, 'the mouse came back from outside, not through the leaves');
});
