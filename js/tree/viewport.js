import { followGestures } from './gestures.js';

const MAX_SCALE = 2;
/** How much smaller than the window the whole chart can get, for those who like some room around it. */
const SPARE_ZOOM = 0.7;
const READABLE_SCALE = 0.75;
const FAR_SCALE = 0.45;
/** A card would be narrower than 1 mm, so a simple shape stands for each person. A phone has more pixels in a millimetre. */
const TINY_SCALE = { phone: 0.04, computer: 0.025 };
const MARGIN = 48;
const TOOLBAR = 40;
const EDIT_BAR = 24;

/** Panning and scale. `boundsOf` gives the edges of the whole chart, or nothing before it is drawn. `fitted` is true until someone moves the view, and until then the tree fits itself to the window. */
export class Viewport {
  constructor(el, world, { onChange, boundsOf }) {
    Object.assign(this, { el, world, onChange, boundsOf, x: 0, y: 0, scale: 1, fitted: false, frame: 0 });
    this.tinyScale = globalThis.matchMedia?.('(pointer: coarse)').matches
      ? TINY_SCALE.phone
      : TINY_SCALE.computer;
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
    this.world.classList.toggle('smooth', isSmooth);
    this.world.style.transform = `translate(${this.x}px,${this.y}px) scale(${this.scale})`;
    this.el.classList.toggle('far', this.scale < FAR_SCALE);
    this.el.classList.toggle('tiny', this.scale < this.tinyScale);
    this.onChange(this);
  }

  /** The browser scrolls to a card that gets the focus from the keyboard. Left there, the scroll would push aside everyone shown later. */
  takeScroll() {
    const { scrollLeft: dx, scrollTop: dy } = this.el;
    if (!dx && !dy) return;
    this.el.scrollLeft = this.el.scrollTop = 0;
    this.move(-dx, -dy);
  }

  move(dx, dy, isSmooth = false) {
    this.fitted = false;
    this.x += dx;
    this.y += dy;
    this.apply(isSmooth);
  }

  /** The place for the whole chart, between the buttons. `isWhole`: also under the card. */
  room({ isWhole = false } = {}) {
    const { w, h } = isWhole ? { w: this.el.clientWidth, h: this.el.clientHeight } : this.size();
    return { w: Math.max(1, w - MARGIN * 2), h: Math.max(1, h - MARGIN * 2 - TOOLBAR - EDIT_BAR) };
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

  /** The screen point (cx, cy) stays in place. Once the whole chart is on the screen, it stands in the middle and can get only a little smaller. */
  zoom(factor, { x: cx, y: cy } = { x: this.size().w / 2, y: this.size().h / 2 }, isSmooth = true) {
    const bounds = this.boundsOf();
    const whole = bounds ? this.scaleOfWhole(bounds) : 0;
    if (factor < 1 && this.scale * factor <= whole) {
      const smallest = Math.min(whole * SPARE_ZOOM, this.scale);
      this.fit(bounds, { maxScale: Math.max(smallest, this.scale * factor) });
      this.fitted = false;
      return;
    }
    const scale = Math.min(MAX_SCALE, this.scale * factor);
    const ratio = scale / this.scale;
    this.fitted = false;
    this.scale = scale;
    this.x = cx - (cx - this.x) * ratio;
    this.y = cy - (cy - this.y) * ratio;
    this.apply(isSmooth);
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

  /** The whole chart in the middle of the screen, between the buttons. */
  fit(bounds, { maxScale = 1, isSmooth = true } = {}) {
    const { w, h } = this.size();
    const { x0, x1, y0, y1 } = bounds;
    this.fitted = true;
    this.scale = Math.min(this.scaleOfWhole(bounds), maxScale);
    this.x = w / 2 - ((x0 + x1) / 2) * this.scale;
    this.y = (h - TOOLBAR + EDIT_BAR) / 2 - ((y0 + y1) / 2) * this.scale;
    this.apply(isSmooth);
  }
}
