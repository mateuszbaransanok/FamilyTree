// Looking closer at the picture before it is saved: with the wheel, two fingers, a double click, the keyboard or the buttons.
import { clamp } from '../lib/numbers.js';
import { followGestures } from '../tree/gestures.js';
import { $, html, onButtons } from '../ui/dom.js';
import { zoomControls } from '../ui/icon-button.js';

const LEAST_MOST = 4;
const STEP = 1.5;
export const WHOLE = { x: 0, y: 0, scale: 1 };

/** The place after a move. The picture never leaves its frame, and at scale 1 it fills it. */
export const movedBy = ({ x, y, scale }, dx, dy, { w, h }) => ({
  x: clamp(x + dx, w - w * scale, 0),
  y: clamp(y + dy, h - h * scale, 0),
  scale,
});

/** The place after zooming, in which `point` stays where it was. */
export function zoomedBy(place, factor, point, size, most) {
  const scale = clamp(place.scale * factor, 1, most);
  const ratio = scale / place.scale;
  const x = point.x - (point.x - place.x) * ratio;
  const y = point.y - (point.y - place.y) * ratio;
  return movedBy({ x, y, scale }, 0, 0, size);
}

export const zoomButtons = () =>
  html`<div class="floating toolbar" role="toolbar" aria-label="Zoom of the preview">${zoomControls()}</div>`;

/** `surface`: the place of the picture, `signal`: ends it all. Returns a function that shows the whole picture again. */
export function followZooming(surface, buttons, signal) {
  const image = $('img', surface);
  let place = WHOLE;
  const size = () => ({ w: surface.clientWidth, h: surface.clientHeight });
  /** Up to twice the size in which every pixel is seen. */
  const most = () => {
    const { w, h } = size();
    const fitted = Math.min(w / image.naturalWidth, h / image.naturalHeight);
    return Math.max(LEAST_MOST, fitted ? 2 / fitted : 0);
  };
  const go = (next) => {
    place = next;
    const { x, y, scale } = place;
    image.style.transform = scale === 1 ? '' : `translate(${x}px,${y}px) scale(${scale})`;
    surface.classList.toggle('closer', scale > 1);
    $('output', buttons).textContent = `${Math.round(scale * 100)}%`;
    $('[data-zoom-in]', buttons).disabled = scale >= most();
    $('[data-zoom-out]', buttons).disabled = $('[data-fit]', buttons).disabled = scale === 1;
  };
  const view = {
    move: (dx, dy) => go(movedBy(place, dx, dy, size())),
    zoom: (factor, point = { x: size().w / 2, y: size().h / 2 }) =>
      go(zoomedBy(place, factor, point, size(), most())),
  };
  followGestures(surface, view, signal);
  onButtons(buttons, {
    zoomOut: () => view.zoom(1 / STEP),
    zoomIn: () => view.zoom(STEP),
    fit: () => go(WHOLE),
  });
  const resized = new ResizeObserver(() => view.move(0, 0));
  resized.observe(surface);
  signal.addEventListener('abort', () => resized.disconnect());
  return () => go(WHOLE);
}
