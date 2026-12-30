// The family drawn as a picture. The sizes are the same as in css/tree.css.
import { fullName, lifespan } from '../family/names.js';
import { FACE, H, NO_STRETCH, PAD, TILE } from '../tree/layout.js';
import { MOST_ROOM } from '../tree/look.js';
import { layoutInShape, ratioOf } from '../tree/shape.js';
import { heightOfYear } from '../tree/timeline.js';
import { fillWood } from '../tree/wood.js';
import { padded } from './page-shape.js';
import { blurredCopy, drawBackground } from './card-background.js';
import { USUAL_CARDS, cardStyle } from './card-styles.js';
import { BODY, HEAD, RADIUS, canvasFor, circle, drawPortrait, linesFor, prepare } from './canvas.js';

const FONTS = {
  first: `700 16px ${HEAD}`,
  last: `500 14px ${HEAD}`,
  years: `400 12px ${BODY}`,
  caption: `600 12px ${BODY}`,
  initials: `500 22px ${HEAD}`,
  axis: `700 18px ${HEAD}`,
};
const MARGIN = 48;
const AXIS = 72; // room for the years on the left
const YEARS_STEP = 10;
const CAPTION_GAP = 3;
const UNDER_TEXTS = 12; // to the edge of a compact card
const LEAST_UNDER_TEXTS = 4; // to the edge of any other card
/** The same as in css/tree.css. */
const WOOD_OPACITY = 0.42;

const LOOKS = {
  halo: { color: 'bg', width: 11, cap: 'butt' },
  step: { width: 3, alpha: 0.5 },
  knot: { width: 12 },
  apart: { width: 3, dash: [5, 9] },
};

/** The light palette from css/base.css, also in dark mode, because the picture may be printed. */
function lightColors() {
  const el = document.createElement('i');
  el.className = 'light-palette';
  document.body.append(el);
  const style = getComputedStyle(el);
  const names = [
    'bg',
    'card',
    'ink',
    'mute',
    'line',
    'trunk',
    'b',
    'on-b',
    'tint',
    'green',
    'green-edge',
    'marked',
    'grave',
  ];
  const colors = Object.fromEntries(names.map((name) => [name, style.getPropertyValue(`--${name}`).trim()]));
  el.remove();
  return colors;
}

function drawLink(context, colors, { d, look }) {
  const { color = 'trunk', width = 3, cap = 'round', dash = [], alpha = 1 } = LOOKS[look] || {};
  context.save();
  context.strokeStyle = colors[color];
  context.lineWidth = width;
  context.lineCap = cap;
  context.globalAlpha = alpha;
  context.setLineDash(dash);
  context.stroke(new Path2D(d));
  context.restore();
}

/** The tree of the illustration, as pale as on the screen. It is drawn first and made pale on the canvas itself, because another one would take as much memory again. */
function drawWood(context, { wood }, color, edges) {
  fillWood(context.canvas, { wood, bounds: edges }, color);
  const { x0, x1, y0, y1 } = edges;
  const cover = (how, fill, alpha) => {
    context.globalCompositeOperation = how;
    context.globalAlpha = alpha;
    context.fillStyle = fill;
    context.fillRect(x0, y0, x1 - x0, y1 - y0);
  };
  context.save();
  cover('destination-in', '#000', WOOD_OPACITY);
  cover('destination-over', '#fff', 1);
  context.restore();
}

function drawFace(context, colors, p, { x, y, photo, isSelected }) {
  if (isSelected) {
    circle(context, x, y, RADIUS + 11);
    context.fillStyle = `${colors.b}73`;
    context.fill();
    circle(context, x, y, RADIUS + 5);
    context.fillStyle = colors.card;
    context.fill();
  }
  const [back, front] = isSelected ? ['b', 'on-b'] : ['tint', 'ink'];
  const font = FONTS.initials;
  drawPortrait(context, p, { x, y, radius: RADIUS, photo, font, back: colors[back], front: colors[front] });
  circle(context, x, y, RADIUS + 3.75);
  context.save();
  context.strokeStyle = colors.b;
  context.lineWidth = 2.5;
  context.stroke();
  context.restore();
}

/** What is written under a photo, with the height of each part. */
function textsOf(context, id, { ix, captions, isTimeline }) {
  const p = ix.byId.get(id);
  /** `least`: room taken also when there is less text. */
  const part = (text, { least = 0, maxLines = 2, ...look }) => {
    const lines = linesFor(context, text, { font: look.font, width: TILE - 8, maxLines });
    return { ...look, lines, room: Math.max(least, lines.length * look.height) };
  };
  return [
    part(p.first_name || fullName(p), { font: FONTS.first, color: 'ink', height: 18.4 }),
    part(p.first_name && p.last_name, { font: FONTS.last, color: 'ink', height: 16.1, least: 18 }),
    part(lifespan(p), { font: FONTS.years, color: 'mute', height: 14.4, least: 15, maxLines: 1 }),
    part(isTimeline ? '' : captions.get(id), { font: FONTS.caption, color: 'ink', height: 14.4 }),
  ];
}

const TEXTS_TOP = FACE + RADIUS + 10; // from the top of the card
const roomOf = (texts) =>
  texts.reduce((sum, { lines, room }, i) => sum + room + (i === 3 && lines.length ? CAPTION_GAP : 0), 0);

/** `hasEdge`: white around the letters, so that they can be read on leaves and lines, `isDark`: the card is darker, so no text is pale. */
function drawTexts(context, colors, texts, { x, top, hasEdge, isDark }) {
  let y = top;
  context.strokeStyle = colors.card;
  context.lineWidth = 5;
  context.lineJoin = 'round';
  texts.forEach(({ lines, font, color, height, room }, i) => {
    if (i === 3) y += CAPTION_GAP;
    context.font = font;
    context.fillStyle = colors[isDark ? 'ink' : color];
    const each = (write) => lines.forEach((line, k) => write(line, x, y + height * (k + 0.8)));
    if (hasEdge) each((...text) => context.strokeText(...text));
    each((...text) => context.fillText(...text));
    y += room;
  });
}

const idsOf = ({ rows }) => rows.map(({ id }) => id);

/** From the top of a card with these people to the end of their longest texts. */
const textsEnd = (context, ids, about) =>
  TEXTS_TOP + Math.max(...ids.map((id) => roomOf(textsOf(context, id, about))));

/** All the cards are equally high. Below long names there may be no room for a caption, so then they are all higher. */
const heightOf = (ids, about) => {
  const context = document.createElement('canvas').getContext('2d');
  return Math.max(H, textsEnd(context, ids, about) + LEAST_UNDER_TEXTS);
};

/** How far down a card reaches: a compact one, or one without a background, only to the end of its texts. */
function bottomOf(context, node, about) {
  const { height, style } = about;
  if (!style.isCompact) return node.y + height;
  return node.y + Math.min(height, textsEnd(context, idsOf(node), about) + UNDER_TEXTS);
}

/** Where the cards do not reach, the lines go on: down to the photos of the parents, and up to the texts of the child. */
function drawJoins(context, colors, { nodes, links }, about) {
  const bottoms = new Map(
    nodes.flatMap((node) => {
      const bottom = bottomOf(context, node, about);
      return node.rows.map(({ id }) => [id, bottom]);
    }),
  );
  for (const { points, end, people, look } of links.filter((link) => link.end)) {
    if (points) drawLink(context, colors, { d: `M${points[0].join(' ')}v${FACE}`, look });
    const [x, y] = end;
    const bottom = bottoms.get(people.at(-1));
    if (bottom < y) drawLink(context, colors, { d: `M${x} ${y}V${bottom}`, look });
  }
}

function drawCard(context, colors, node, about) {
  const { ix, photos, selected, style } = about;
  const left = node.x - node.cw / 2;
  if (style.fill) {
    const y = node.y + (style.isCompact ? FACE : 0);
    const place = { x: left, y, width: node.cw, height: bottomOf(context, node, about) - y };
    drawBackground(context, colors, place, about);
  }
  const look = { hasEdge: style.isSeeThrough || !style.fill, isDark: style.isDark };
  node.rows.forEach(({ id }, i) => {
    const p = ix.byId.get(id);
    const x = left + PAD + TILE * (i + 0.5);
    const y = node.y + FACE;
    const texts = textsOf(context, id, about);
    drawFace(context, colors, p, { x, y, photo: photos.get(id), isSelected: id === selected });
    drawTexts(context, colors, texts, { x, top: node.y + TEXTS_TOP, ...look });
  });
}

function drawAxis(context, colors, years, { x0, x1, y0, y1 }) {
  const { from, to } = years;
  context.save();
  context.font = FONTS.axis;
  context.textAlign = 'left';
  context.textBaseline = 'middle';
  for (let year = Math.floor(from / YEARS_STEP) * YEARS_STEP; year <= to + YEARS_STEP; year += YEARS_STEP) {
    const y = heightOfYear(year, years);
    if (y < y0 || y > y1) continue;
    context.fillStyle = colors.line;
    context.fillRect(x0 + AXIS, y - 0.5, x1 - x0 - AXIS, 1);
    context.fillStyle = colors.mute;
    context.fillText(String(year), x0 + 16, y);
  }
  context.restore();
}

const edgesOf = ({ bounds, years }) => ({
  x0: bounds.x0 - MARGIN - (years ? AXIS : 0),
  x1: bounds.x1 + MARGIN,
  y0: bounds.y0 - MARGIN,
  y1: bounds.y1 + MARGIN,
});

/** Width to height of the picture that is as large as the chart. */
export const chartRatioOf = (layout) => ratioOf(edgesOf(layout));

/**
 * `layoutWith(stretch, isSketch, height)`: whom to draw and where, `selected`: the person others are relatives of, `captions`: who they are to them.
 * `cards`: the background, see card-styles.js. `ratio`: width to height, when the picture has to have a given shape. `photoSide` and `use`: see canvasFor. Returns { canvas, photoSide }.
 */
export async function drawPicture(
  { ix, layoutWith, selected, captions, cards = USUAL_CARDS },
  { ratio, ...size },
) {
  const sketch = layoutWith(NO_STRETCH, true); // only to know who is in the picture
  const ids = sketch.nodes.flatMap(idsOf);
  const isTimeline = !!sketch.years;
  const photos = await prepare(
    ids.map((id) => ix.byId.get(id)),
    FONTS,
  );
  const style = cardStyle(cards);
  const about = { ix, photos, selected, captions, isTimeline, style };
  about.height = heightOf(ids, about);
  const layoutOf = (stretch, isSketch) => layoutWith(stretch, isSketch, about.height);
  const layout = ratio ? layoutInShape(layoutOf, edgesOf, ratio, MOST_ROOM.picture) : layoutOf();
  const { nodes, links, years, wood } = layout;
  const edges = ratio ? padded(edgesOf(layout), ratio) : edgesOf(layout);
  const { canvas, context, photoSide } = canvasFor(edges, size);
  const colors = { ...lightColors(), bg: '#ffffff' }; // no background, to save ink
  if (wood) drawWood(context, layout, colors.b, edges);
  if (isTimeline) drawAxis(context, colors, years, edges);
  links.filter(({ look }) => look !== 'bough').forEach((link) => drawLink(context, colors, link));
  about.edges = edges;
  if (style.isCompact) drawJoins(context, colors, layout, about);
  if (style.isBlurred) about.behind = blurredCopy(canvas, edges);
  nodes.forEach((node) => drawCard(context, colors, node, about));
  return { canvas, photoSide };
}
