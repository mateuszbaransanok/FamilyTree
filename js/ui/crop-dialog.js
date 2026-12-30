import { clamp, sideToSlider, sliderToSide, zoomAt } from './crop-geometry.js';
import { dialog } from './dialog.js';
import { $, html } from './dom.js';
import { icon } from './icons.js';
import { tr } from '../i18n/i18n.js';
import { PHOTO_SIDE, openImage, toJpeg, whiteCanvas } from './images.js';

/**
 * What is cut out: `ratio` of the width to the height, as the photo shows on the card, `view`: the width of the frame
 * on the screen, `width`: how wide the saved photo is, `isExact`: also when the crop is smaller than that.
 */
const SHAPES = {
  photo: {
    ratio: 1,
    view: 288,
    width: PHOTO_SIDE,
    isExact: true,
    hint: tr`Move and zoom the photo until the face is inside the circle.`,
  },
  grave_photo: {
    ratio: 3 / 2,
    view: 432,
    width: 800,
    hint: tr`Move and zoom the photo. The card will show just what is in the frame.`,
  },
};
const KEY_MOVES = { ArrowLeft: [12, 0], ArrowRight: [-12, 0], ArrowUp: [0, 12], ArrowDown: [0, -12] };
const KEY_ZOOMS = { '+': 1.15, '=': 1.15, '-': 1 / 1.15 };

const drawCrop = (context, bitmap, { x, y, side }, { width, height }) =>
  context.drawImage(
    bitmap,
    x - side / 2,
    y - ((side / width) * height) / 2,
    side,
    (side / width) * height,
    0,
    0,
    width,
    height,
  );

/** A large photo is halved step by step, because one big jump gives jagged edges. */
function cutOut(bitmap, crop, { ratio, width, isExact }) {
  const last = isExact ? width : Math.min(width, Math.round(crop.side));
  const height = Math.round(last / ratio);
  let times = 1;
  while (last * times * 2 <= crop.side) times *= 2;
  let { canvas, context } = whiteCanvas(last * times, height * times);
  drawCrop(context, bitmap, crop, canvas);
  while (times > 1) {
    times /= 2;
    const smaller = whiteCanvas(last * times, height * times);
    smaller.context.drawImage(canvas, 0, 0, last * times, height * times);
    ({ canvas, context } = smaller);
  }
  return canvas;
}

const content = (field) =>
  html`<h2>Crop the photo <help-tip>${SHAPES[field].hint}</help-tip></h2>
    <div
      class="crop ${field}"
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
      <button type="button" class="btn primary" data-use>Done</button>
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

/** `field`: which photo it is. Returns the part cut out, or null when the user gave up. */
export async function cropDialog(file, field) {
  const shape = SHAPES[field];
  const bitmap = await openImage(file);
  const image = { w: bitmap.width, h: bitmap.height, ratio: shape.ratio };
  const el = dialog(content(field));
  const frame = $('.crop', el);
  const slider = $('input', el);
  const canvas = $('canvas', el);
  const context = canvas.getContext('2d');
  canvas.width = shape.view * Math.min(2, devicePixelRatio || 1);
  canvas.height = canvas.width / shape.ratio;
  context.fillStyle = '#fff';
  context.imageSmoothingQuality = 'high';

  let crop;
  const show = (next) => {
    crop = clamp(image, next);
    context.fillRect(0, 0, canvas.width, canvas.height);
    drawCrop(context, bitmap, crop, canvas);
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
      result = await toJpeg(cutOut(bitmap, crop, shape));
      el.close();
    };
    el.addEventListener('close', () => {
      bitmap.close();
      resolve(result);
    });
  });
}
