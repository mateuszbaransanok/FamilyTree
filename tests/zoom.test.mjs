import test from 'node:test';
import assert from 'node:assert/strict';
import { leafOf } from '../js/tree/card.js';
import { Viewport } from '../js/tree/viewport.js';

globalThis.addEventListener ??= () => {};
globalThis.getComputedStyle ??= () => ({ paddingRight: '0px' }); // nothing covers the tree
const element = () => ({
  clientWidth: 1000,
  clientHeight: 800,
  style: {},
  classList: { toggle() {} },
  addEventListener() {},
});
const viewOf = (bounds) => new Viewport(element(), element(), { onChange() {}, boundsOf: () => bounds });
const zoomOut = (view, times = 40) => {
  for (let i = 0; i < times; i++) view.zoom(0.8, { x: 10, y: 10 });
};

test('zooming out ends a little below the whole chart on the screen, in the middle', () => {
  const view = viewOf({ x0: 0, x1: 9040, y0: 0, y1: 1000 });
  zoomOut(view);
  assert.ok(Math.abs(view.scale - 0.07) < 1e-9, 'the whole fits at 0.1');
  assert.ok(Math.abs(view.x + 4520 * view.scale - 500) < 1e-9);
  view.zoom(2);
  assert.ok(Math.abs(view.scale - 0.14) < 1e-9, 'and back in from there');
});

test('zooming out never enlarges a small chart', () => {
  const view = viewOf({ x0: 0, x1: 100, y0: 0, y1: 100 });
  view.place(50, 50, 0.6);
  zoomOut(view, 3);
  assert.equal(view.scale, 0.6);
});

test('when the browser scrolls to a card with the focus, the view moves instead, so later people are not pushed aside', () => {
  const el = element();
  const listeners = {};
  el.addEventListener = (name, run) => (listeners[name] = run);
  const view = new Viewport(el, element(), { onChange() {}, boundsOf: () => null });
  view.place(0, 0, 1);
  const { x, y } = view;
  Object.assign(el, { scrollLeft: 300, scrollTop: 120 });
  listeners.scroll();
  assert.deepEqual([el.scrollLeft, el.scrollTop, view.x, view.y], [0, 0, x - 300, y - 120]);
});

test('many moves of the fingers in one frame are drawn once, and a move by code at once', () => {
  const frames = [];
  globalThis.requestAnimationFrame = (run) => frames.push(run);
  globalThis.cancelAnimationFrame = () => (frames.length = 0);
  let drawn = 0;
  const view = new Viewport(element(), element(), { onChange: () => drawn++, boundsOf: () => null });
  for (let i = 0; i < 3; i++) view.inFrame(() => view.move(10, 0));
  assert.deepEqual([view.x, drawn, frames.length], [30, 0, 1]);
  frames.shift()();
  assert.equal(drawn, 1);
  view.inFrame(() => view.move(10, 0));
  view.move(5, 0);
  assert.deepEqual([view.x, drawn, frames.length], [45, 2, 0], 'nothing left for the next frame');
});

test('people become simple shapes only where their cards are too small to see', () => {
  const el = element();
  const classes = {};
  el.classList = { toggle: (name, isOn) => (classes[name] = isOn) };
  const view = new Viewport(el, element(), { onChange() {}, boundsOf: () => null });
  view.place(0, 0, 0.03);
  assert.deepEqual(classes, { far: true, tiny: false });
  view.place(0, 0, 0.02);
  assert.deepEqual(classes, { far: true, tiny: true });
});

test('everyone has the same leaf each time, and all the shapes are used', () => {
  const ids = Array.from({ length: 60 }, (_, i) => `p${i}`);
  assert.deepEqual(ids.map(leafOf), ids.map(leafOf));
  assert.deepEqual([...new Set(ids.map(leafOf))].sort(), [0, 1, 2, 3, 4, 5]);
});
