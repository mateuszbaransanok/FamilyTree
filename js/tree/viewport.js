import { clamp } from '../lib/numbers.js';
import { followGestures } from './gestures.js';
import { glider } from './glide.js';

const MAX_SCALE = 2;
/** How much smaller than the window the whole chart can get, for those who like some room around it. */
const SPARE_ZOOM = 0.7;
const READABLE_SCALE = 0.75;
const FAR_SCALE = 0.45;
const MARGIN = 48;
/** On a phone every pixel makes the chart larger, and there are no buttons at the sides of it. */
const SIDE_MARGIN = { phone: 12, computer: MARGIN };
const PHONE = 680; // narrower than that, like in css/base.css
const TOOLBAR = 40;
const EDIT_BAR = 24;

/**
 * Between which places on a screen of this `size` a chart of this `length` may start, across or down:
 * 1. One that fits on the screen can stand anywhere on it, and a quarter of it can go beyond the edge.
 * 2. A longer one can be moved until its edge is at the middle of the screen. When it is not even twice as long, a little less, so that
 *    both rules meet.
 */
export function placesFor(length, size) {
  const spare = Math.min(length / 4, size / 2);
  return { least: Math.min(0, size - length) - spare, most: Math.max(0, size - length) + spare };
}

/** Panning and scale. `onChange` gets what is on the screen, in every frame of a smooth move, and `onTarget` once the place it ends at. `boundsOf` gives the edges of the whole chart, or nothing before it is drawn. `fitted` is true until someone moves the view, and until then the tree fits itself to the window. */
export class Viewport {
  constructor(el, world, { onChange, onTarget = () => {}, boundsOf, labelRoom = () => 0 }) {
    Object.assign(this, {
      el,
      world,
      onChange,
      onTarget,
      boundsOf,
      labelRoom,
      x: 0,
      y: 0,
      scale: 1,
      fitted: false,
      frame: 0,
    });
    this.goTo = glider((place) => this.draw(place));
    this.gestures = followGestures(el, this);
    el.addEventListener('scroll', () => this.takeScroll());
  }

  get wasDragged() {
    return this.gestures.wasDragged;
  }

  /** The part of the screen that is seen: the card may cover the right side of the tree. */
  size() {
    const covered = parseFloat(getComputedStyle(this.el).paddingRight) || 0;
    return { w: this.el.clientWidth - covered, h: this.el.clientHeight };
  }

  /** Fingers report many moves for one frame, so what `change` does to the view is drawn once, with the next frame. */
  inFrame(change) {
    this.isWaiting = true;
    try {
      change();
    } finally {
      this.isWaiting = false;
    }
  }

  apply(isSmooth) {
    if (this.isWaiting) {
      this.frame ||= requestAnimationFrame(() => this.apply(false));
      return;
    }
    if (this.frame) cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.world.classList.toggle('smooth', isSmooth); // for the cards that get new places
    this.goTo({ x: this.x, y: this.y, scale: this.scale }, isSmooth);
    this.onTarget(this);
  }

  /** What is on the screen now. On the way to another place it is not there yet, while `x`, `y` and `scale` of the view already are. */
  draw({ x, y, scale }) {
    this.world.style.transform = `translate(${x}px,${y}px) scale(${scale})`;
    this.el.classList.toggle('far', scale < FAR_SCALE);
    this.onChange({ el: this.el, x, y, scale });
  }

  /** The browser scrolls to a card that gets the focus from the keyboard. Left there, the scroll would push aside everyone shown later. */
  takeScroll() {
    const { scrollLeft: dx, scrollTop: dy } = this.el;
    if (!dx && !dy) return;
    this.el.scrollLeft = this.el.scrollTop = 0;
    this.shift(-dx, -dy);
  }

  /** Someone moves the chart, which never leaves the screen, see placesFor(). When it is already too far, e.g. after zooming or after the card at the side was closed, it does not jump back under the finger, it only cannot go farther. */
  move(dx, dy, isSmooth = false) {
    const bounds = this.boundsOf();
    if (!bounds) {
      this.shift(dx, dy, isSmooth);
      return;
    }
    const { w, h } = this.size();
    const allowed = (by, offset, from, to, size) => {
      const start = offset + from * this.scale;
      const { least, most } = placesFor((to - from) * this.scale, size);
      return clamp(start + by, Math.min(least, start), Math.max(most, start)) - start;
    };
    const { x0, x1, y0, y1 } = bounds;
    this.shift(allowed(dx, this.x, x0, x1, w), allowed(dy, this.y, y0, y1, h), isSmooth);
  }

  /** Moves the chart by exactly that much, e.g. so that a person stays in place in another layout. */
  shift(dx, dy, isSmooth = false) {
    this.fitted = false;
    this.x += dx;
    this.y += dy;
    this.apply(isSmooth);
  }

  /** The place for the whole chart, between the buttons and beside the labels, which start at the left edge. `isWhole`: also under the card. */
  room({ isWhole = false } = {}) {
    const { w, h } = isWhole ? { w: this.el.clientWidth, h: this.el.clientHeight } : this.size();
    const side = this.el.clientWidth < PHONE ? SIDE_MARGIN.phone : SIDE_MARGIN.computer;
    const left = Math.max(side, this.labelRoom());
    return { left, w: Math.max(1, w - left - side), h: Math.max(1, h - MARGIN * 2 - TOOLBAR - EDIT_BAR) };
  }

  /** Width to height of the whole screen, for the shape of the chart, which stays the same with the card open or closed. */
  get ratio() {
    const { w, h } = this.room({ isWhole: true });
    return w / h;
  }

  /** At this scale the whole chart is on the screen. */
  scaleOfWhole({ x0, x1, y0, y1 }) {
    const { w, h } = this.room();
    return Math.min(w / (x1 - x0), h / (y1 - y0), 1);
  }

  /** The screen point (cx, cy) stays in place, or the closest one of the chart, so that it never runs away. Once the whole chart is on the screen, it can get only a little smaller. */
  zoom(factor, { x: cx, y: cy } = { x: this.size().w / 2, y: this.size().h / 2 }, isSmooth = true) {
    const bounds = this.boundsOf();
    const smallest = bounds ? Math.min(this.scaleOfWhole(bounds) * SPARE_ZOOM, this.scale) : 0;
    const scale = clamp(this.scale * factor, smallest, MAX_SCALE);
    const ratio = scale / this.scale;
    const { x0, x1, y0, y1 } = bounds ?? { x0: -Infinity, x1: Infinity, y0: -Infinity, y1: Infinity };
    const x = clamp(cx, this.x + x0 * this.scale, this.x + x1 * this.scale);
    const y = clamp(cy, this.y + y0 * this.scale, this.y + y1 * this.scale);
    this.scale = scale;
    this.shift((x - this.x) * (1 - ratio), (y - this.y) * (1 - ratio), isSmooth);
  }

  /** A point of the tree in the middle of the screen. */
  place(x, y, scale) {
    const { w, h } = this.size();
    Object.assign(this, { fitted: false, scale, x: w / 2 - x * scale, y: h / 2 - y * scale });
    this.apply(false);
  }

  /** Names can be read without zooming in. */
  get isReadable() {
    return this.scale >= READABLE_SCALE;
  }

  center(node) {
    const { w, h } = this.size();
    this.fitted = false;
    this.scale = Math.max(this.scale, READABLE_SCALE);
    this.x = w / 2 - node.x * this.scale;
    this.y = h / 2 - (node.y + node.h / 2) * this.scale;
    this.apply(true);
  }

  /** The whole chart in the middle of its room(). */
  fit(bounds, { isSmooth = true } = {}) {
    const { h } = this.size();
    const { left, w } = this.room();
    const { x0, x1, y0, y1 } = bounds;
    this.fitted = true;
    this.scale = this.scaleOfWhole(bounds);
    this.x = left + w / 2 - ((x0 + x1) / 2) * this.scale;
    this.y = (h - TOOLBAR + EDIT_BAR) / 2 - ((y0 + y1) / 2) * this.scale;
    this.apply(isSmooth);
  }
}
