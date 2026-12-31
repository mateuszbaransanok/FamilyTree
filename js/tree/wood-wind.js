// The leaves of the illustrated tree tremble where the mouse passes. Only they move, so the pictures of the tree stay as they are, and
// the piece around the moving leaves is drawn over them until the leaves settle.
import { LEAF, boxAround, partsOf } from './wood-parts.js';
import { densityNow, drawPiece, levelOf } from './wood-piece.js';
import { trembling } from './tremble.js';

/** `el`: where the mouse moves, `box`: the element with the sharp tiles, for the piece too. Returns a function to call after every move, with the view and the layout. */
export function woodWind(el, box) {
  const canvas = document.createElement('canvas');
  canvas.className = 'gust';
  box.append(canvas);
  let view = null;
  let wood = null;
  let dots = null; // only once the mouse moves over this tree

  const hide = () => {
    canvas.hidden = true;
    canvas.width = canvas.height = 0;
  };

  const wind = trembling((moving) => {
    if (!moving.some((dot) => dot.shake)) {
      hide();
      return;
    }
    const { x0, x1, y0, y1 } = boxAround(moving, LEAF * wood.unit);
    const detail = levelOf(view.scale) * densityNow();
    const [left, top] = [x0, y0].map((edge) => Math.floor(edge * detail)); // on the same pixels as the tiles
    const place = {
      x: left / detail,
      y: top / detail,
      width: Math.ceil(x1 * detail) - left,
      height: Math.ceil(y1 * detail) - top,
      detail,
    };
    drawPiece(canvas, { ...partsOf(wood), dots }, place, box);
    canvas.hidden = false;
  });

  el.addEventListener(
    'pointermove',
    (event) => {
      if (!wood || event.pointerType !== 'mouse') return;
      dots ??= wind.plant(partsOf(wood).dots);
      const { left, top } = el.getBoundingClientRect();
      const { x, y, scale } = view;
      const placeOf = (atX, atY) => ({ x: (atX - left - x) / scale, y: (atY - top - y) / scale });
      // From afar as much of the tree moves as up close, not as much of the screen.
      wind.follow(event, { placeOf, size: Math.min(1 / scale, wood.unit) });
    },
    { passive: true },
  );

  hide();
  return (now, layout) => {
    view = now;
    if (wood === (layout?.wood ?? null)) return;
    wood = layout?.wood ?? null;
    dots = null;
    wind.plant([]);
    hide();
  };
}
