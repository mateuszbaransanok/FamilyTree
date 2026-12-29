// What a picture may be for: a sheet of paper, a printed photo or a screen. Only the proportions matter, because the printer
// fits the picture to the paper that is in it.
import { tr } from '../i18n/i18n.js';

/** The proportions of the chart itself. */
export const CHART = 'chart';
export const TURNS = {
  across: { name: tr`Landscape`, about: tr`Wider than high` },
  upright: { name: tr`Portrait`, about: tr`Higher than wide` },
};

/** `ratio`: the longer side to the shorter one. `turn`: how such a thing usually stands, if there is one way. */
export const FORMATS = {
  a4: { group: 'paper', name: 'A4, A3, A5', ratio: 297 / 210 },
  poster: { group: 'paper', name: '50 × 70 cm', ratio: 70 / 50 },
  photo: { group: 'photo', name: '10 × 15 cm, 20 × 30 cm', ratio: 3 / 2 },
  photo13: { group: 'photo', name: '13 × 18 cm', ratio: 18 / 13 },
  photo30: { group: 'photo', name: '30 × 40 cm', ratio: 4 / 3 },
  computer: { group: 'screen', name: tr`Computer or TV (16:9)`, ratio: 16 / 9, turn: 'across' },
  phone: { group: 'screen', name: tr`Phone (9:20)`, ratio: 20 / 9, turn: 'upright' },
  tablet: { group: 'screen', name: tr`Tablet (4:3)`, ratio: 4 / 3 },
  square: { group: 'screen', name: tr`Square (1:1)`, ratio: 1 },
  p53: { group: 'proportions', name: '5:3', ratio: 5 / 3 },
  p21: { group: 'proportions', name: '2:1', ratio: 2 },
  p83: { group: 'proportions', name: '8:3', ratio: 8 / 3 },
  p31: { group: 'proportions', name: '3:1', ratio: 3 },
};
export const GROUPS = {
  paper: tr`Paper`,
  photo: tr`Photos and frames`,
  screen: tr`Screens`,
  proportions: tr`Other proportions`,
};

/** A square looks the same both ways. */
export const hasTurn = (format) => FORMATS[format]?.ratio !== 1;

/** The chart stands as it is. Another format: the chosen turn, or its usual one, or else the one of the chart. `chartRatio`: width to height. */
export function turnOf({ format, turn }, chartRatio) {
  const own = chartRatio < 1 ? 'upright' : 'across';
  return format === CHART ? own : (turn ?? FORMATS[format].turn ?? own);
}

/** Width to height, or null for the chart as it is. */
export function ratioOf(format, turn) {
  const { ratio } = FORMATS[format] ?? {};
  if (!ratio) return null;
  return turn === 'upright' ? 1 / ratio : ratio;
}
