// The picture of the whole tree has too few pixels to look sharp up close. So the part around the screen is drawn
// again over it in sharp tiles, like on a map:
// 1. Every tile has about the same size on the screen, so for another zoom there are other tiles. While the zoom changes, the tiles only
//    grow or shrink with the tree, and the new ones come once it stops, so that nothing flickers under the fingers.
// 2. In every frame a few of the missing tiles are drawn, the closest to the middle of the screen first.
// 3. Tiles stay after they leave the screen, until there are too many of them. Then the ones not used for the longest go away.
import { partsOf } from './wood-parts.js';
import { woodWind } from './wood-wind.js';
import { densityNow, drawPiece, levelOf } from './wood-piece.js';

const SIDE = 192; // of a tile, in points of the screen
/** How many times larger or smaller than drawn the tiles may get before new ones come also on the way: too small ones would be too many. */
const FITTING = [0.8, 2];
/** The ones drawn on the way are a little larger than they should be, so there are fewer of them and they last longer. */
const ON_THE_WAY = 0.75;
const STILL_AFTER = 150;
/** How far beyond every edge of the screen the tiles reach, for its size. */
const AROUND = 0.2;
/** Tiles kept besides the needed ones. */
const SPARE = 4;
/** For drawing in one frame, in milliseconds, so that the tree moves smoothly. */
const FRAME_TIME = 5;
const MOST_IN_FRAME = 3;
const SEAM = 1; // how many pixels a tile reaches under the next ones, so that no line is seen between them

/** The tiles around the screen that have some of the tree in them, the closest to its middle first. `level`: the zoom they are drawn for. */
export function tilesFor({ x, y, scale }, { w, h }, bounds, level = levelOf(scale)) {
  const side = SIDE / level; // in points of the tree
  const edges = (offset, length, from, to) => [
    Math.floor(Math.max((-length * AROUND - offset) / scale, from) / side),
    Math.ceil(Math.min((length * (1 + AROUND) - offset) / scale, to) / side),
  ];
  const [left, right] = edges(x, w, bounds.x0, bounds.x1);
  const [top, bottom] = edges(y, h, bounds.y0, bounds.y1);
  const [middleX, middleY] = [(w / 2 - x) / scale / side - 0.5, (h / 2 - y) / scale / side - 0.5];
  const tiles = [];
  for (let row = top; row < bottom; row++)
    for (let column = left; column < right; column++)
      tiles.push({
        key: `${level} ${column} ${row}`,
        level,
        x: column * side,
        y: row * side,
        away: Math.hypot(column - middleX, row - middleY),
      });
  return tiles.sort((a, b) => a.away - b.away);
}

/** `whole`: the canvas with the whole tree, `box`: the element for the tiles over it. Returns a function to call after every move, with the view and the layout. */
export function sharpWood(whole, box) {
  const tiles = new Map(); // key → { canvas, level }, the ones not used for the longest first
  const blow = woodWind(box.closest('.tree'), box);
  let last = null;
  let frame = 0;
  let level = 0; // the zoom of the present tiles
  let stillTimer = 0;

  const remove = (key) => {
    const { canvas } = tiles.get(key);
    canvas.remove();
    canvas.width = canvas.height = 0; // Safari would keep its memory
    tiles.delete(key);
  };
  const clear = () => [...tiles.keys()].forEach(remove);

  const drawTile = ({ key, level: own, x, y }) => {
    const canvas = document.createElement('canvas');
    const width = Math.ceil(SIDE * densityNow()) + SEAM;
    drawPiece(canvas, partsOf(last[1].wood), { x, y, width, height: width, detail: densityNow() * own }, box);
    box.append(canvas);
    tiles.set(key, { canvas, level: own });
  };

  const work = () => {
    frame = 0;
    const [view, { bounds }] = last;
    const size = { w: view.el.clientWidth, h: view.el.clientHeight };
    const [least, most] = FITTING;
    if (view.scale < level * least || view.scale > level * most)
      level = levelOf(view.scale * (level ? ON_THE_WAY : 1));
    if (!size.w || whole.width / (bounds.x1 - bounds.x0) >= level * densityNow()) {
      clear(); // the whole picture is as sharp
      return;
    }
    const wanted = tilesFor(view, size, bounds, level);
    const missing = wanted.filter(({ key }) => !tiles.has(key));
    const start = performance.now();
    let drawn = 0;
    while (drawn < Math.min(missing.length, MOST_IN_FRAME) && performance.now() - start < FRAME_TIME)
      drawTile(missing[drawn++]);
    for (const { key } of wanted) {
      const tile = tiles.get(key);
      if (tile) tiles.delete(key) && tiles.set(key, tile); // used now, so it goes to the end
    }
    for (const key of [...tiles.keys()].slice(0, Math.max(0, tiles.size - wanted.length - SPARE)))
      remove(key);
    for (const { canvas, level: own } of tiles.values()) canvas.style.zIndex = own === level ? 1 : 0;
    if (drawn < missing.length) workSoon();
  };

  const workSoon = () => {
    frame ||= requestAnimationFrame(work);
  };
  const settle = () => {
    level = levelOf(last[0].scale);
    workSoon();
  };

  const follow = (view, layout) => {
    if (last?.[1]?.wood !== layout?.wood) clear();
    last = [view, layout];
    blow(view, layout);
    clearTimeout(stillTimer);
    if (!layout?.wood) {
      cancelAnimationFrame(frame);
      frame = 0;
      return;
    }
    workSoon();
    if (levelOf(view.scale) !== level) stillTimer = setTimeout(settle, STILL_AFTER);
  };
  new MutationObserver(() => {
    clear();
    if (last) follow(...last);
  }).observe(document.documentElement, { attributeFilter: ['data-theme'] });
  return follow;
}
