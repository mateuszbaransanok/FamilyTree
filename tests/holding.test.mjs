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

test('while one finger stays still, short taps of another one mark, and a slide, a long touch or a moved view do not', () => {
  // Plain objects stand for the events, because a real event takes its target from where it is sent.
  const listeners = (handlers = {}) => ({
    handlers,
    addEventListener: (type, fn) => (handlers[type] = fn),
    send: (type, event) =>
      handlers[type]?.({ type, button: 0, clientX: 0, clientY: 0, timeStamp: 0, ...event }),
  });
  const el = listeners();
  const window = listeners();
  globalThis.addEventListener = window.addEventListener;
  const tapped = [];
  let isMoved = false;
  followHolding(el, { isMoved: () => isMoved, onHold() {}, onTap: (target) => tapped.push(target) });
  const finger = (pointerId, { upX = 0, upTime = 100, card = pointerId } = {}) => {
    el.send('pointerdown', { pointerId, isPrimary: false, target: card });
    window.send('pointerup', { pointerId, clientX: upX, timeStamp: upTime });
  };

  finger(2); // no finger is held
  el.send('pointerdown', { pointerId: 1, isPrimary: true, target: 'background' });
  finger(3, { card: 'Ola' });
  finger(4, { card: 'Jan' });
  finger(5, { upX: 40 }); // it slid, which zooms
  finger(6, { upTime: 900 }); // held too long
  isMoved = true;
  finger(7);
  isMoved = false;
  window.send('pointerup', { pointerId: 1 });
  finger(8); // the first finger is gone
  assert.deepEqual(tapped, ['Ola', 'Jan']);
  delete globalThis.addEventListener;
});
