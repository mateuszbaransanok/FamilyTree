import { keepInside, sideToSlider, sliderToSide, zoomAt } from './crop-geometry.js';
import { dialog } from './dialog.js';
import { $, html } from './dom.js';
import { icon } from './icons.js';
import { tr } from '../i18n/i18n.js';
import { followGestures } from '../tree/gestures.js';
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
const KEY_STEP = 12;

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
    crop = keepInside(image, next);
    context.fillRect(0, 0, canvas.width, canvas.height);
    drawCrop(context, bitmap, crop, canvas);
    slider.value = sideToSlider(image, crop.side);
  };
  const move = (dx, dy) => {
    const scale = crop.side / frame.clientWidth;
    show({ ...crop, x: crop.x - dx * scale, y: crop.y - dy * scale });
  };
  const zoom = (factor, point) => {
    const at = point ? [point.x / frame.clientWidth, point.y / frame.clientHeight] : [];
    show(zoomAt(image, crop, crop.side / factor, ...at));
  };

  const closed = new AbortController();
  followGestures(frame, { move, zoom }, closed.signal, { keyStep: KEY_STEP });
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
      closed.abort();
      bitmap.close();
      resolve(result);
    });
  });
}
