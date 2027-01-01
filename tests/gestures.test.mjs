import assert from 'node:assert/strict';
import { test } from 'node:test';
import { followGestures } from '../js/tree/gestures.js';

/** The tree with fingers on it. `moves` and `zooms`: what the gestures did to the view. */
function touchedTree(t) {
  const page = new EventTarget(); // the window
  const add = globalThis.addEventListener;
  globalThis.addEventListener = page.addEventListener.bind(page);
  t.after(() => (globalThis.addEventListener = add));
  const el = Object.assign(new EventTarget(), { getBoundingClientRect: () => ({ left: 0, top: 0 }) });
  const done = { moves: 0, zooms: 0 };
  const view = { move: () => (done.moves += 1), zoom: () => (done.zooms += 1) };
  const state = followGestures(el, view, new AbortController().signal);
  const send = (target, type, details) =>
    target.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), details));
  const finger = (pointerId, isPrimary) => ({
    down: (clientX) => send(el, 'pointerdown', { pointerId, isPrimary, button: 0, clientX, clientY: 0 }),
    move: (clientX) => send(page, 'pointermove', { pointerId, clientX, clientY: 0 }),
    up: () => send(page, 'pointerup', { pointerId }),
  });
  return {
    done,
    state,
    finger,
    back: () => send(page, 'popstate'),
    touch: (n) => send(el, 'touchstart', { touches: Array(n) }),
  };
}

/** Two fingers zoom, and the phone takes one of them over, without a word that it has left the screen. */
function zoomWithLostFinger({ finger, done }) {
  const [lost, other] = [finger(1, true), finger(2, false)];
  lost.down(10);
  other.down(200);
  lost.move(50);
  assert.equal(done.zooms, 1);
  other.up();
  done.zooms = done.moves = 0;
}

test('after a finger lost by the phone, one finger moves the tree and taps again', (t) => {
  const tree = touchedTree(t);
  zoomWithLostFinger(tree);
  const next = tree.finger(3, true);
  next.down(100);
  assert.equal(tree.state.wasDragged, false); // so a tap counts as a click
  next.move(150);
  assert.deepEqual(tree.done, { moves: 1, zooms: 0 });
});

test('going back lets go of every finger', (t) => {
  const tree = touchedTree(t);
  zoomWithLostFinger(tree);
  tree.back();
  const next = tree.finger(3, false); // the phone still counts the lost one as the first
  next.down(100);
  next.move(150);
  assert.deepEqual(tree.done, { moves: 1, zooms: 0 });
});

test('a second finger still zooms, and only then the phone may not go back', (t) => {
  const { finger, done, touch } = touchedTree(t);
  finger(1, true).down(10);
  assert.equal(touch(1), true);
  finger(2, false).down(200);
  assert.equal(touch(2), false); // taken from the browser
  finger(2, false).move(300);
  assert.equal(done.zooms, 1);
});
