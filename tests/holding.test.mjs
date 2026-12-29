import test from 'node:test';
import assert from 'node:assert/strict';
import { HOLD, followHolding } from '../js/tree/holding.js';

test('a finger or a mouse held still marks, and a tap, a move, two fingers or the other button do not', ({
  mock,
}) => {
  mock.timers.enable({ apis: ['setTimeout'] });
  const released = new EventTarget();
  globalThis.addEventListener = released.addEventListener.bind(released);
  const el = new EventTarget();
  const held = [];
  let isMoved = false;
  const wasHeld = followHolding(el, { isMoved: () => isMoved, onHold: (target) => held.push(target) });
  const press = ({ button = 0, isPrimary = true } = {}) =>
    el.dispatchEvent(Object.assign(new Event('pointerdown'), { button, isPrimary }));

  press();
  mock.timers.tick(HOLD);
  assert.deepEqual([held, wasHeld()], [[el], true]);

  press();
  assert.equal(wasHeld(), false);
  released.dispatchEvent(new Event('pointerup'));
  mock.timers.tick(HOLD);

  press();
  press({ isPrimary: false });
  mock.timers.tick(HOLD);

  press({ button: 2 });
  mock.timers.tick(HOLD);

  isMoved = true;
  press();
  mock.timers.tick(HOLD);
  assert.deepEqual([held.length, wasHeld()], [1, false]);
  delete globalThis.addEventListener;
});
