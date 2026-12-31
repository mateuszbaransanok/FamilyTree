import test from 'node:test';
import assert from 'node:assert/strict';
import { Viewport, placesFor } from '../js/tree/viewport.js';

globalThis.addEventListener ??= () => {};
globalThis.getComputedStyle ??= () => ({ paddingRight: '0px' }); // nothing covers the tree
globalThis.requestAnimationFrame ??= () => 1;
globalThis.cancelAnimationFrame ??= () => {};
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

test('zooming out ends a little below the whole chart on the screen', () => {
  const view = viewOf({ x0: 0, x1: 9040, y0: 0, y1: 1000 });
  zoomOut(view);
  assert.ok(Math.abs(view.scale - 0.07) < 1e-9, 'the whole fits at 0.1');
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

test('on a phone the whole chart reaches almost to the edges of the screen', () => {
  const bounds = { x0: 0, x1: 3510, y0: 0, y1: 1000 };
  const view = new Viewport({ ...element(), clientWidth: 375 }, element(), {
    onChange() {},
    boundsOf: () => bounds,
  });
  view.fit(bounds);
  assert.equal(view.scale, 0.1);
  assert.equal(view.x, 12);
});

test('the labels at the left edge have their own room, and the chart is in the middle of the rest', () => {
  const bounds = { x0: 0, x1: 2920, y0: 0, y1: 1000 };
  const options = { onChange() {}, boundsOf: () => bounds, labelRoom: () => 71 };
  const view = new Viewport({ ...element(), clientWidth: 375 }, element(), options);
  view.fit(bounds);
  assert.ok(Math.abs(view.x - 71) < 1e-9);
  assert.ok(Math.abs(view.x + 2920 * view.scale - (375 - 12)) < 1e-9);
});

test('a small chart can go a quarter beyond the edge, and a large one until its edge is at the middle of the screen', () => {
  assert.deepEqual(placesFor(400, 1000), { least: -100, most: 700 });
  assert.deepEqual(placesFor(3000, 1000), { least: -2500, most: 500 });
  const [fitting, longer] = [placesFor(1000, 1000), placesFor(1001, 1000)];
  assert.ok(
    Math.abs(fitting.least - longer.least) < 2 && Math.abs(fitting.most - longer.most) < 2,
    'no jump',
  );
  const view = viewOf({ x0: -500, x1: 2500, y0: 0, y1: 300 });
  view.place(1000, 150, 1);
  view.move(9000, 9000);
  assert.deepEqual([view.x - 500, view.y], [500, 800 - 300 + 75]);
  view.move(-9000, -9000);
  assert.deepEqual([view.x + 2500, view.y], [500, -75]);
});

test('a chart that is too far already does not jump, and can only come back', () => {
  const view = viewOf({ x0: 0, x1: 3000, y0: 0, y1: 2000 });
  view.place(-100, 1000, 1);
  assert.equal(view.x, 600);
  view.move(10, 0);
  assert.equal(view.x, 600);
  view.move(-50, 0);
  assert.equal(view.x, 550);
  view.move(20, 0);
  assert.equal(view.x, 550);
});

test('zooming out keeps the point under the fingers in place, also once the whole chart is on the screen', () => {
  const view = viewOf({ x0: 0, x1: 9040, y0: 0, y1: 1000 });
  view.place(1000, 500, 0.2);
  const fingers = { x: 300, y: 390 };
  const under = () => [(fingers.x - view.x) / view.scale, (fingers.y - view.y) / view.scale];
  const before = under();
  for (let i = 0; i < 200; i++) view.zoom(0.99, fingers, false);
  assert.ok(Math.abs(view.scale - 0.07) < 1e-9);
  under().forEach((place, i) => assert.ok(Math.abs(place - before[i]) < 1e-6));
});

test('zooming with the mouse beside the chart does not push it away', () => {
  const view = viewOf({ x0: 0, x1: 1000, y0: 0, y1: 1000 });
  view.place(-1000, 500, 0.2);
  assert.equal(view.x, 700);
  view.zoom(4, { x: 100, y: 400 }, false);
  assert.ok(Math.abs(view.x - 700) < 1e-9, 'its edge stays where it was');
});
