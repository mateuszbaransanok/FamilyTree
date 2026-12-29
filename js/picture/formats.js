// The proportions a picture may have. Its size does not matter, because the printer fits it to the paper that is in it.
import { tr } from '../i18n/i18n.js';

/** The proportions of the chart itself. */
export const CHART = 'chart';
export const TURNS = {
  across: { name: tr`Landscape`, about: tr`Wider than high` },
  upright: { name: tr`Portrait`, about: tr`Higher than wide` },
};

/** `ratio`: the longer side to the shorter one, `note`: what has such proportions, `turn`: how it usually stands, if there is one way. */
export const FORMATS = {
  '1:1': { ratio: 1 },
  '4:3': { ratio: 4 / 3, note: tr`tablet` },
  '7:5': { ratio: 7 / 5, note: tr`A4 sheet` }, // and every other A and B sheet, which are 1% longer
  '3:2': { ratio: 3 / 2, note: tr`10 × 15 cm photo` },
  '5:3': { ratio: 5 / 3 },
  '16:9': { ratio: 16 / 9, note: tr`computer, TV`, turn: 'across' },
  '2:1': { ratio: 2 },
  '20:9': { ratio: 20 / 9, note: tr`phone`, turn: 'upright' },
  '8:3': { ratio: 8 / 3 },
  '3:1': { ratio: 3 },
};

/** A square looks the same both ways. */
export const hasTurn = (format) => FORMATS[format]?.ratio !== 1;

/** The chart stands as it is. Other proportions: the chosen turn, or its usual one, or else the one of the chart. `chartRatio`: width to height. */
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
