import { followGestures } from './gestures.js';

export const EDGE = 16;
const MAX_SCALE = 2;
/** How much smaller than the window the whole chart can get, for those who like some room around it. */
const SPARE_ZOOM = 0.7;
const READABLE_SCALE = 0.75;
const FAR_SCALE = 0.45;
const MARGIN = 48;
const TOOLBAR = 40;
const EDIT_BAR = 24;

/** The smallest shift that fits a segment in the window. */
export function shiftInto(from, to, size) {
  if (to > size - EDGE) return size - EDGE - to;
  return from < EDGE ? EDGE - from : 0;
}

/** Panning and scale. `boundsOf` gives the edges of the whole chart, or nothing before it is drawn. `fitted` is true until someone moves the view, and until then the tree fits itself to the window. */
export class Viewport {
  constructor(el, world, { onChange, boundsOf }) {
    Object.assign(this, { el, world, onChange, boundsOf, x: 0, y: 0, scale: 1, fitted: false });
    this.gestures = followGestures(el, this);
  }

  get wasDragged() {
    return this.gestures.wasDragged;
  }

  size() {
    return { w: this.el.clientWidth, h: this.el.clientHeight };
  }

  apply(isSmooth) {
    this.world.classList.toggle('smooth', isSmooth);
    this.world.style.transform = `translate(${this.x}px,${this.y}px) scale(${this.scale})`;
    this.el.classList.toggle('far', this.scale < FAR_SCALE);
    this.onChange(this);
  }

  move(dx, dy, isSmooth = false) {
    this.fitted = false;
    this.x += dx;
    this.y += dy;
    this.apply(isSmooth);
  }

  /** At this scale the whole chart is on the screen. */
  scaleOfWhole({ x0, x1, y0, y1 }) {
    const { w, h } = this.size();
    return Math.min((w - MARGIN * 2) / (x1 - x0), (h - MARGIN * 2 - TOOLBAR - EDIT_BAR) / (y1 - y0), 1);
  }

  /** The screen point (cx, cy) stays in place. Once the whole chart is on the screen, it stands in the middle and can get only a little smaller. */
  zoom(factor, { x: cx, y: cy } = { x: this.size().w / 2, y: this.size().h / 2 }, isSmooth = true) {
    const bounds = this.boundsOf();
    const whole = bounds ? this.scaleOfWhole(bounds) : 0;
    if (factor < 1 && this.scale * factor <= whole) {
      const smallest = Math.min(whole * SPARE_ZOOM, this.scale);
      this.fit(bounds, null, 0, Math.max(smallest, this.scale * factor));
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

  center(node) {
    const { w, h } = this.size();
    this.fitted = false;
    this.scale = Math.max(this.scale, READABLE_SCALE);
    this.x = w / 2 - node.x * this.scale;
    this.y = h / 2 - (node.y + node.h / 2) * this.scale;
    this.apply(true);
  }

  /** When the whole does not fit at the smallest scale, the `anchor` card goes in the middle, and the oldest generation stays visible at the bottom. */
  fit({ x0, x1, y0, y1 }, anchor, minScale, maxScale = 1) {
    const { w, h } = this.size();
    const full = Math.min(this.scaleOfWhole({ x0, x1, y0, y1 }), maxScale);
    const scale = Math.max(full, minScale);
    const isTooWide = full < scale && (x1 - x0) * scale > w;
    const isTooHigh = (y1 - y0) * scale > h - MARGIN * 2 - TOOLBAR - EDIT_BAR;
    this.fitted = true;
    this.scale = scale;
    this.x = w / 2 - (isTooWide ? anchor.x : (x0 + x1) / 2) * scale;
    this.y = isTooHigh
      ? h - MARGIN - TOOLBAR - y1 * scale
      : (h - TOOLBAR + EDIT_BAR) / 2 - ((y0 + y1) / 2) * scale;
    this.apply(true);
  }
}
