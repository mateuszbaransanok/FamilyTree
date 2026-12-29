// Everyone at once, each person in one place, at the height of the year of birth. The oldest are at the bottom.
import { FACE, NO_STRETCH, TILE, boundsOf } from './layout.js';
import { ALL, generations, isWithin, onlyPeople } from './generations.js';
import { couplesOf, familiesOf } from './timeline-families.js';
import { drawLines } from './timeline-lines.js';
import { orderPeople } from './timeline-order.js';
import { placePeople } from './timeline-places.js';
import { birthYears } from './timeline-years.js';

const CARD = { w: TILE + 16, h: 186 };
const YEAR = 13;
const ROW_GAP = 76;
const GAP = { people: 28, partners: 48, families: 180 };

/** `years`: from the layout, because a stretched one has more room for a year. */
export const heightOfYear = (year, { room }) => -year * room;

/** Person → x. Families with no ties stand one after another. */
function placeFamilies(ix, home, couples, families, years) {
  const isClose = (a, b) => Math.abs(years.get(a) - years.get(b)) * YEAR < CARD.h + ROW_GAP;
  const spaceOf = (a, b) => {
    if (ix.partners(a).includes(b)) return CARD.w + GAP.partners;
    return isClose(a, b) ? CARD.w + GAP.people : 0;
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
    });
    const shift = edge - Math.min(...x.values());
    x.forEach((place, id) => places.set(id, place + shift));
    edge = Math.max(...x.values()) + shift + CARD.w + GAP.families;
  }
  return places;
}

/**
 * The `nodes` are the cards, and the `links` the lines between them. `years`: the oldest and the youngest with the `room` for one year, and the `generations` of people with all their `levels`.
 * `range`: which generations to show, `only`: a set of the only people to show, if not everyone.
 */
export function timeline(everyone, home, { range = ALL, only = null, stretch = NO_STRETCH } = {}) {
  const years = birthYears(everyone);
  const numbers = generations(everyone, years, home);
  const chosen = [...numbers].filter(([id]) => !only || only.has(id));
  const levels = [...new Set(chosen.map(([, number]) => number))].sort((a, b) => a - b);
  const hasAnyone = levels.some((level) => isWithin(range, level));
  const shown = new Set(
    chosen.filter(([, number]) => !hasAnyone || isWithin(range, number)).map(([id]) => id),
  );
  const ix = onlyPeople(everyone, (id) => shown.has(id));

  const [couples, families] = [couplesOf(ix), familiesOf(ix)];
  const room = YEAR * stretch.y;
  const nodes = [...placeFamilies(ix, home, couples, families, years)].map(([id, x]) => ({
    key: `t:${id}`,
    id,
    x: x * stretch.x,
    rows: [{ id }],
    cw: CARD.w,
    h: CARD.h,
    y: heightOfYear(years.get(id), { room }) - FACE, // the year is at the middle of the photo
  }));
  const links = drawLines(nodes, couples, families);
  const all = nodes.map(({ id }) => years.get(id));
  return {
    nodes,
    links,
    bounds: boundsOf(nodes),
    years: { from: Math.min(...all), to: Math.max(...all), room },
    generations: numbers,
    levels,
  };
}
