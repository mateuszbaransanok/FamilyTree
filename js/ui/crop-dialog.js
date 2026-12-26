import { clamp, sideToSlider, sliderToSide, zoomAt } from './crop-geometry.js';
import { dialog } from './dialog.js';
import { $, html } from './dom.js';
import { icon } from './icons.js';
import { openImage, toJpeg, whiteCanvas } from './images.js';

const OUTPUT_SIZE = 256;
const VIEW_SIZE = 288;
const KEY_MOVES = { ArrowLeft: [12, 0], ArrowRight: [-12, 0], ArrowUp: [0, 12], ArrowDown: [0, -12] };
const KEY_ZOOMS = { '+': 1.15, '=': 1.15, '-': 1 / 1.15 };

const drawCrop = (context, bitmap, { x, y, side }, size) =>
  context.drawImage(bitmap, x - side / 2, y - side / 2, side, side, 0, 0, size, size);

/** A large photo is halved step by step, because one big jump gives jagged edges. */
function cutOut(bitmap, crop) {
  let size = OUTPUT_SIZE;
  while (size * 2 <= crop.side) size *= 2;
  let { canvas, context } = whiteCanvas(size, size);
  drawCrop(context, bitmap, crop, size);
  while (size > OUTPUT_SIZE) {
    size /= 2;
    const smaller = whiteCanvas(size, size);
    smaller.context.drawImage(canvas, 0, 0, size, size);
    ({ canvas, context } = smaller);
  }
  return canvas;
}

const content = html`<h2>Crop the photo</h2>
  <p class="muted">Move and zoom the photo until the face is inside the circle.</p>
  <div
    class="crop"
    tabindex="0"
    role="group"
    aria-label="Photo crop. Arrow keys move it, plus and minus zoom."
  >
    <canvas></canvas><i></i>
  </div>
  <div class="zoomer">
    ${icon('minus')}<input type="range" min="0" max="100" value="0" aria-label="Zoom" />${icon('plus')}
  </div>
  <div class="actions">
    <button type="button" class="btn" data-close>Cancel</button>
    <button type="button" class="btn primary" data-use>Choose</button>
  </div>`;

/** Panning and zooming with one or two fingers. */
function followPointers(frame, { move, zoom }) {
  const pointers = new Map();
  const middle = () => {
    const [a, b = a] = [...pointers.values()];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, gap: Math.hypot(a.x - b.x, a.y - b.y) };
  };
  frame.onpointerdown = (event) => {
    if (pointers.size > 1) return;
    frame.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  };
  frame.onpointermove = (event) => {
    if (!pointers.has(event.pointerId)) return;
    const before = middle();
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const now = middle();
    move(now.x - before.x, now.y - before.y);
    if (before.gap && now.gap) zoom(now.gap / before.gap, now);
  };
  frame.onpointerup = frame.onpointercancel = (event) => pointers.delete(event.pointerId);
}

/** Returns the cropped square, or null when the user gave up. */
export async function cropDialog(file) {
  const bitmap = await openImage(file);
  const image = { w: bitmap.width, h: bitmap.height };
  const el = dialog(content);
  const frame = $('.crop', el);
  const slider = $('input', el);
  const canvas = $('canvas', el);
  const context = canvas.getContext('2d');
  const viewSize = VIEW_SIZE * Math.min(2, devicePixelRatio || 1);
  canvas.width = canvas.height = viewSize;
  context.fillStyle = '#fff';
  context.imageSmoothingQuality = 'high';

  let crop;
  const show = (next) => {
    crop = clamp(image, next);
    context.fillRect(0, 0, viewSize, viewSize);
    drawCrop(context, bitmap, crop, viewSize);
    slider.value = sideToSlider(image, crop.side);
  };
  const move = (dx, dy) => {
    const scale = crop.side / frame.clientWidth;
    show({ ...crop, x: crop.x - dx * scale, y: crop.y - dy * scale });
  };
  const zoom = (factor, point) => {
    const box = frame.getBoundingClientRect();
    const at = point ? [(point.x - box.left) / box.width, (point.y - box.top) / box.height] : [];
    show(zoomAt(image, crop, crop.side / factor, ...at));
  };

  followPointers(frame, { move, zoom });
  frame.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      const speed = event.ctrlKey ? 0.01 : 0.002;
      zoom(Math.exp(-event.deltaY * speed), { x: event.clientX, y: event.clientY });
    },
    { passive: false },
  );
  frame.onkeydown = (event) => {
    if (!KEY_MOVES[event.key] && !KEY_ZOOMS[event.key]) return;
    event.preventDefault();
    if (KEY_MOVES[event.key]) move(...KEY_MOVES[event.key]);
    else zoom(KEY_ZOOMS[event.key]);
  };
  slider.oninput = () => show(zoomAt(image, crop, sliderToSide(image, slider.value)));

  show({ x: image.w / 2, y: image.h / 2, side: Infinity });
  frame.focus({ focusVisible: false });
  return new Promise((resolve) => {
    let result = null;
    $('[data-use]', el).onclick = async () => {
      result = await toJpeg(cutOut(bitmap, crop));
      el.close();
    };
    el.addEventListener('close', () => {
      bitmap.close();
      resolve(result);
    });
  });
}
