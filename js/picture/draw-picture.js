// The whole tree or timeline as it is arranged now, drawn as a picture. The sizes are the same as in css/tree.css.
import { fullName, lifespan } from '../family/names.js';
import { FACE, PAD, TILE } from '../tree/layout.js';
import { heightOfYear } from '../tree/timeline.js';
import { initials } from '../ui/avatar.js';
import { iconPath } from '../ui/icons.js';
import { photoUrl, whiteCanvas } from '../ui/images.js';
import { linesOfText } from './text-lines.js';

const HEAD = "'Bricolage Grotesque', system-ui, sans-serif";
const BODY = 'Figtree, system-ui, sans-serif';
const FONTS = {
  first: `700 16px ${HEAD}`,
  last: `500 14px ${HEAD}`,
  years: `400 12px ${BODY}`,
  caption: `600 12px ${BODY}`,
  initials: `500 22px ${HEAD}`,
  fold: `700 13px ${HEAD}`,
  axis: `700 18px ${HEAD}`,
};
const RADIUS = 34;
const MARGIN = 48;
const AXIS = 72; // room for the years on the left
const YEARS_STEP = 10;
const SHARPNESS = 2;
const MAX_SIDE = 16000;
/** Phones refuse to draw larger pictures. */
const MAX_AREA = { phone: 16e6, computer: 60e6 };

const TIMELINE_LINES = {
  halo: { color: 'bg', width: 11, cap: 'butt' },
  mate: { color: 'ink', width: 4, dash: [5, 9], offset: 2.5, alpha: 0.75 },
  step: { width: 3, alpha: 0.5 },
  knot: { width: 12 },
};

/** How many pixels a point of the tree takes. */
export function scaleFor(width, height, maxArea) {
  return Math.min(SHARPNESS, MAX_SIDE / Math.max(width, height), Math.sqrt(maxArea / (width * height)));
}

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
    'ghost',
    'on-ghost',
    'ghost-line',
  ];
  const colors = Object.fromEntries(names.map((name) => [name, style.getPropertyValue(`--${name}`).trim()]));
  el.remove();
  return colors;
}

/** A photo that does not open is replaced with initials, as if there was none. */
async function openPhoto(p) {
  const image = new Image();
  image.src = photoUrl(p.photo);
  try {
    await image.decode();
    return [p.id, image];
  } catch {
    return [p.id, null];
  }
}

function circle(context, x, y, radius) {
  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
}

function box(context, x, y, width, height, radius) {
  context.beginPath();
  context.roundRect(x, y, width, height, radius);
}

function drawLink(context, colors, { d, ghost, look, length }, isTimeline) {
  const usual = { width: isTimeline ? 3 : 2 };
  const {
    color = 'trunk',
    width,
    cap = 'round',
    dash = [],
    offset = 0,
    alpha = 1,
  } = ghost ? { width: 2, dash: [5, 6], alpha: 0.7 } : TIMELINE_LINES[look] || usual;
  let unit = 1;
  if (length) {
    // The dashes are counted in parts of the line, as `pathLength` does.
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', d);
    unit = path.getTotalLength() / length;
  }
  context.save();
  context.strokeStyle = colors[color];
  context.lineWidth = width;
  context.lineCap = cap;
  context.globalAlpha = alpha;
  context.setLineDash(dash.map((x) => x * unit));
  context.lineDashOffset = offset * unit;
  context.stroke(new Path2D(d));
  context.restore();
}

function drawFace(context, colors, p, { x, y, photo, isPartner, isGhost, isSelected }) {
  if (isSelected) {
    circle(context, x, y, RADIUS + 11);
    context.fillStyle = `${colors.b}33`;
    context.fill();
    circle(context, x, y, RADIUS + 5);
    context.fillStyle = colors.card;
    context.fill();
  }
  const [back, front] = isSelected ? ['b', 'on-b'] : ['tint', 'ink'];
  circle(context, x, y, RADIUS);
  context.fillStyle = colors[isGhost ? 'ghost' : back];
  context.fill();
  context.save();
  if (photo) {
    context.clip();
    context.globalAlpha = isGhost ? 0.5 : 1;
    context.drawImage(photo, x - RADIUS, y - RADIUS, RADIUS * 2, RADIUS * 2);
  } else {
    const letters = initials(p);
    context.fillStyle = context.strokeStyle = colors[isGhost ? 'on-ghost' : front];
    context.font = FONTS.initials;
    context.textBaseline = 'middle';
    if (letters) context.fillText(letters, x, y + 1);
    else {
      const size = RADIUS * 2 * 0.56;
      context.translate(x - size / 2, y - size / 2);
      context.scale(size / 24, size / 24);
      context.lineWidth = 2;
      context.lineCap = context.lineJoin = 'round';
      context.stroke(new Path2D(iconPath('person')));
    }
  }
  context.restore();
  circle(context, x, y, RADIUS + 3.75);
  context.save();
  context.strokeStyle = colors[isGhost ? 'ghost-line' : 'b'];
  context.lineWidth = 2.5;
  if (isPartner) context.setLineDash([6, 4.5]);
  context.stroke();
  context.restore();
}

function drawTexts(context, colors, p, { x, top, isGhost, isTimeline, caption }) {
  let y = top;
  /** `height` of a line, `least`: room taken also when there is less text. */
  const write = (text, { font, color, height, least = 0, maxLines = 2 }) => {
    context.font = font;
    context.fillStyle = colors[isGhost ? 'mute' : color];
    const lines = linesOfText(text || '', (line) => context.measureText(line).width <= TILE - 8, maxLines);
    lines.forEach((line, i) => context.fillText(line, x, y + height * (i + 0.8)));
    y += Math.max(least, lines.length * height);
  };
  y += isTimeline ? 10 : 12;
  write(p.first_name || fullName(p), { font: FONTS.first, color: 'ink', height: 18.4 });
  write(p.first_name && p.last_name, { font: FONTS.last, color: 'ink', height: 16.1, least: 18 });
  write(lifespan(p), { font: FONTS.years, color: 'mute', height: 14.4, least: 15, maxLines: 1 });
  y += 3;
  if (!isTimeline) write(caption, { font: FONTS.caption, color: 'ink', height: 14.4 });
}

function drawCard(context, colors, node, { ix, photos, selected, captions, isTimeline }) {
  const left = node.x - node.cw / 2;
  context.save();
  if (node.ghost) context.globalAlpha = 0.45;
  else {
    context.shadowColor = '#14403b26';
    context.shadowBlur = 16;
    context.shadowOffsetY = 4;
  }
  box(context, left, node.y, node.cw, node.h, 18);
  context.fillStyle = colors.card;
  context.fill();
  context.restore();
  context.strokeStyle = colors.line; // white cards on white paper need an edge
  context.lineWidth = 1;
  context.stroke();
  const padding = isTimeline ? (node.cw - TILE) / 2 : PAD;
  node.rows.forEach(({ id, mate }, i) => {
    const p = ix.byId.get(id);
    const place = { x: left + padding + TILE * (i + 0.5), isGhost: node.ghost, isTimeline };
    const isSelected = id === selected;
    drawFace(context, colors, p, {
      ...place,
      y: node.y + FACE,
      photo: photos.get(id),
      isPartner: mate,
      isSelected,
    });
    drawTexts(context, colors, p, { ...place, top: node.y + FACE + RADIUS, caption: captions.get(id) });
  });
}

/** Only the pluses, which tell how many people are hidden. A minus means nothing on paper. */
function drawFolds(context, colors, node) {
  for (const { port, hidden } of node.folds.filter((fold) => !fold.open)) {
    context.font = FONTS.fold;
    const text = `+${hidden}`;
    const width = Math.max(28, context.measureText(text).width + 20);
    box(context, node.x + port - width / 2, node.y - 18, width, 28, 14);
    context.fillStyle = colors.b;
    context.fill();
    context.fillStyle = colors['on-b'];
    context.fillText(text, node.x + port, node.y - 3.5);
  }
}

function drawAxis(context, colors, { from, to }, { x0, x1, y0, y1 }) {
  context.save();
  context.font = FONTS.axis;
  context.textAlign = 'left';
  context.textBaseline = 'middle';
  for (let year = Math.floor(from / YEARS_STEP) * YEARS_STEP; year <= to + YEARS_STEP; year += YEARS_STEP) {
    const y = heightOfYear(year);
    if (y < y0 || y > y1) continue;
    context.fillStyle = colors.line;
    context.fillRect(x0 + AXIS, y - 0.5, x1 - x0 - AXIS, 1);
    context.fillStyle = colors.mute;
    context.fillText(String(year), x0 + 16, y);
  }
  context.restore();
}

/** Letters of these people, so that the right part of each font is there. Without the internet the font of the device is used. */
function loadFonts(people) {
  const letters = [...new Set(people.flatMap((p) => [...fullName(p), ...lifespan(p)]))].join('');
  return Promise.all(Object.values(FONTS).map((font) => document.fonts.load(font, letters))).catch(() => {});
}

/** Everything the `tree` shows now, also what is beyond the edges of the screen. Returns a canvas. */
export async function drawPicture(tree) {
  const { ix, layout, isTimeline, selected, captions } = tree;
  const { nodes, links, bounds, years } = layout;
  const people = nodes.flatMap((node) => node.rows.map(({ id }) => ix.byId.get(id)));
  const [opened] = await Promise.all([
    Promise.all([...new Set(people)].filter((p) => p.photo).map(openPhoto)),
    loadFonts(people),
  ]);
  const edges = {
    x0: bounds.x0 - MARGIN - (isTimeline ? AXIS : 0),
    x1: bounds.x1 + MARGIN,
    y0: bounds.y0 - MARGIN,
    y1: bounds.y1 + MARGIN,
  };
  const [width, height] = [edges.x1 - edges.x0, edges.y1 - edges.y0];
  const isPhone = matchMedia('(pointer: coarse)').matches;
  const scale = scaleFor(width, height, isPhone ? MAX_AREA.phone : MAX_AREA.computer);
  const { canvas, context } = whiteCanvas(Math.floor(width * scale), Math.floor(height * scale));
  const colors = { ...lightColors(), bg: '#ffffff' }; // no background, to save ink
  context.scale(scale, scale);
  context.translate(-edges.x0, -edges.y0);
  context.textAlign = 'center';
  if (years) drawAxis(context, colors, years, edges);
  links.forEach((link) => drawLink(context, colors, link, isTimeline));
  const about = { ix, photos: new Map(opened), selected, captions, isTimeline };
  nodes.forEach((node) => drawCard(context, colors, node, about));
  context.textBaseline = 'middle';
  nodes.forEach((node) => drawFolds(context, colors, node));
  return canvas;
}
