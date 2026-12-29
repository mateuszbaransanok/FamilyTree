// The family drawn as a picture. The sizes are the same as in css/tree.css.
import { fullName, lifespan } from '../family/names.js';
import { FACE, PAD, TILE } from '../tree/layout.js';
import { MOST_ROOM } from '../tree/look.js';
import { layoutInShape, ratioOf } from '../tree/shape.js';
import { heightOfYear } from '../tree/timeline.js';
import { fillWood } from '../tree/wood.js';
import { padded } from './page-shape.js';
import { BODY, HEAD, canvasFor, circle, drawPortrait, linesFor, prepare } from './canvas.js';

const FONTS = {
  first: `700 16px ${HEAD}`,
  last: `500 14px ${HEAD}`,
  years: `400 12px ${BODY}`,
  caption: `600 12px ${BODY}`,
  initials: `500 22px ${HEAD}`,
  axis: `700 18px ${HEAD}`,
};
const RADIUS = 34;
const MARGIN = 48;
const AXIS = 72; // room for the years on the left
const YEARS_STEP = 10;
/** The same as in css/tree.css. */
const WOOD_OPACITY = 0.42;
const WOOD_SIDE = 8000;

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
  const names = ['bg', 'card', 'ink', 'mute', 'line', 'trunk', 'b', 'on-b', 'tint'];
  const colors = Object.fromEntries(names.map((name) => [name, style.getPropertyValue(`--${name}`).trim()]));
  el.remove();
  return colors;
}

function box(context, x, y, width, height, radius) {
  context.beginPath();
  context.roundRect(x, y, width, height, radius);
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

/** The tree of the illustration, as pale as on the screen. */
function drawWood(context, layout, color, sharpness) {
  const { x0, x1, y0, y1 } = layout.bounds;
  const layer = document.createElement('canvas');
  const scale = Math.min(1, WOOD_SIDE / Math.max(x1 - x0, y1 - y0)) * sharpness;
  layer.width = (x1 - x0) * scale;
  layer.height = (y1 - y0) * scale;
  fillWood(layer, layout, color);
  context.save();
  context.globalAlpha = WOOD_OPACITY;
  context.drawImage(layer, x0, y0, x1 - x0, y1 - y0);
  context.restore();
  layer.width = layer.height = 0; // phones have little memory for pictures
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
function textsOf(context, p, { isTimeline, caption }) {
  /** `least`: room taken also when there is less text. */
  const part = (text, { least = 0, maxLines = 2, ...look }) => {
    const lines = linesFor(context, text, { font: look.font, width: TILE - 8, maxLines });
    return { ...look, lines, room: Math.max(least, lines.length * look.height) };
  };
  return [
    part(p.first_name || fullName(p), { font: FONTS.first, color: 'ink', height: 18.4 }),
    part(p.first_name && p.last_name, { font: FONTS.last, color: 'ink', height: 16.1, least: 18 }),
    part(lifespan(p), { font: FONTS.years, color: 'mute', height: 14.4, least: 15, maxLines: 1 }),
    part(isTimeline ? '' : caption, { font: FONTS.caption, color: 'ink', height: 14.4 }),
  ];
}

function drawTexts(context, colors, texts, { x, top }) {
  let y = top;
  texts.forEach(({ lines, font, color, height, room }, i) => {
    if (i === 3) y += 3; // the caption
    context.font = font;
    context.fillStyle = colors[color];
    lines.forEach((line, k) => context.fillText(line, x, y + height * (k + 0.8)));
    y += room;
  });
}

function drawBox(context, colors, node, left) {
  context.save();
  context.shadowColor = '#14403b26';
  context.shadowBlur = 16;
  context.shadowOffsetY = 4;
  box(context, left, node.y, node.cw, node.h, 18);
  context.fillStyle = colors.card;
  context.fill();
  context.restore();
  context.strokeStyle = colors.line; // white cards on white paper need an edge
  context.lineWidth = 1;
  context.stroke();
}

function drawCard(context, colors, node, { ix, photos, selected, captions, isTimeline }) {
  const left = node.x - node.cw / 2;
  drawBox(context, colors, node, left);
  const padding = isTimeline ? (node.cw - TILE) / 2 : PAD;
  node.rows.forEach(({ id }, i) => {
    const p = ix.byId.get(id);
    const x = left + padding + TILE * (i + 0.5);
    const y = node.y + FACE;
    const top = y + RADIUS + (isTimeline ? 10 : 12);
    const texts = textsOf(context, p, { isTimeline, caption: captions.get(id) });
    drawFace(context, colors, p, { x, y, photo: photos.get(id), isSelected: id === selected });
    drawTexts(context, colors, texts, { x, top });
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
 * `layoutWith(stretch, isSketch)`: whom to draw and where, `selected`: the person others are relatives of, `captions`: who they are to them.
 * `ratio`: width to height, when the picture has to have a given shape. Returns a canvas.
 */
export async function drawPicture({ ix, layoutWith, selected, captions }, ratio = null) {
  const layout = ratio ? layoutInShape(layoutWith, edgesOf, ratio, MOST_ROOM.picture) : layoutWith();
  const { nodes, links, years, wood } = layout;
  const isTimeline = !!years;
  const photos = await prepare(
    nodes.flatMap((node) => node.rows.map(({ id }) => ix.byId.get(id))),
    FONTS,
  );
  const edges = ratio ? padded(edgesOf(layout), ratio) : edgesOf(layout);
  const { canvas, context } = canvasFor(edges);
  const colors = { ...lightColors(), bg: '#ffffff' }; // no background, to save ink
  if (isTimeline) drawAxis(context, colors, years, edges);
  if (wood) drawWood(context, layout, colors.b, canvas.width / (edges.x1 - edges.x0));
  links.filter(({ look }) => look !== 'bough').forEach((link) => drawLink(context, colors, link));
  const about = { ix, photos, selected, captions, isTimeline };
  nodes.forEach((node) => drawCard(context, colors, node, about));
  return canvas;
}
