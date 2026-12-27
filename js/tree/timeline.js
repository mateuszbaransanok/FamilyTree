// Everyone at once, each person in one place, at the height of the year of birth. The oldest are at the bottom.
import { FACE, TILE, boundsOf } from './layout.js';
import { ALL, generations, isWithin, linesOf, onlyPeople } from './generations.js';
import { couplesOf, familiesOf } from './timeline-families.js';
import { drawLines } from './timeline-lines.js';
import { orderPeople } from './timeline-order.js';
import { placePeople } from './timeline-places.js';
import { birthYears } from './timeline-years.js';

const CARD = { w: TILE + 16, h: 172 };
const YEAR = 13;
const ROW_GAP = 76;
const GAP = { people: 28, partners: 48, families: 180 };
const WIDER = [1, 1.6, 2.4]; // when the lines do not fit between the cards
const MANY = 150; // people for whom trying again would take too long

export const heightOfYear = (year) => -year * YEAR;

/** Person → x. Families with no ties stand one after another. */
function placeFamilies(ix, home, couples, families, years, wider) {
  const isClose = (a, b) => Math.abs(years.get(a) - years.get(b)) * YEAR < CARD.h + ROW_GAP;
  const spaceOf = (a, b) => {
    if (ix.partners(a).includes(b)) return CARD.w + GAP.partners * wider;
    return isClose(a, b) ? CARD.w + GAP.people * wider : 0;
  };
  const places = new Map();
  let edge = 0;
  for (const order of orderPeople(ix, home)) {
    const isHere = new Set(order);
    const ofFamily = (list) => list.filter(({ ids }) => isHere.has(ids[0]));
    const x = placePeople({
      order,
      couples: ofFamily(couples),
      families: ofFamily(families),
      spaceOf,
      room: (CARD.w + GAP.partners * wider) / 2,
    });
    const shift = edge - Math.min(...x.values());
    x.forEach((place, id) => places.set(id, place + shift));
    edge = Math.max(...x.values()) + shift + CARD.w + GAP.families;
  }
  return places;
}

/**
 * The same shape as from layout(), plus `years`: the oldest and the youngest, and the `generations` of people with all their `levels`.
 * `range`: which generations to show, `only`: show only the lines of these people, if there are any.
 */
export function timeline(everyone, home, { range = ALL, only = [] } = {}) {
  const years = birthYears(everyone);
  const line = only.length > 0 && linesOf(everyone, only);
  const numbers = generations(everyone, years, home);
  const inLine = [...numbers].filter(([id]) => !line || line.has(id));
  const levels = [...new Set(inLine.map(([, number]) => number))].sort((a, b) => a - b);
  const hasAnyone = levels.some((level) => isWithin(range, level));
  const shown = new Set(
    inLine.filter(([, number]) => !hasAnyone || isWithin(range, number)).map(([id]) => id),
  );
  const ix = onlyPeople(everyone, (id) => shown.has(id));

  const [couples, families] = [couplesOf(ix), familiesOf(ix)];
  const draw = (wider) => {
    const nodes = [...placeFamilies(ix, home, couples, families, years, wider)].map(([id, x]) => ({
      key: `t:${id}`,
      id,
      x,
      depth: 0,
      kids: [],
      folds: [],
      rows: [{ id }],
      cw: CARD.w,
      h: CARD.h,
      y: heightOfYear(years.get(id)) - FACE, // the year is at the middle of the photo
    }));
    return { nodes, ...drawLines(nodes, couples, families) };
  };
  let best = null;
  for (const wider of WIDER) {
    const next = draw(wider);
    if (!best || next.clashes < best.clashes) best = next;
    if (!best.clashes || ix.byId.size > MANY) break;
  }
  const { nodes, links } = best;
  const all = nodes.map(({ id }) => years.get(id));
  return {
    nodes,
    links,
    bounds: boundsOf(nodes),
    years: { from: Math.min(...all), to: Math.max(...all) },
    generations: numbers,
    levels,
  };
}
