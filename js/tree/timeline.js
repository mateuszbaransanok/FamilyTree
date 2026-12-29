// Everyone at once, each person in one place, at the height of the year of birth. The oldest are at the bottom.
import { FACE, NO_STRETCH, TILE, boundsOf } from './layout.js';
import { ALL, generations, isWithin, onlyPeople } from './generations.js';
import { couplesOf, familiesOf } from './timeline-families.js';
import { drawLines } from './timeline-lines.js';
import { orderPeople } from './timeline-order.js';
import { placePeople } from './timeline-places.js';
import { birthYears } from './timeline-years.js';

const SIDES = 16;
const H = 186;
const YEAR = 13;
const ROW_GAP = 76;
const GAP = 28; // between people of a similar age
const MORE = { partners: 20, families: 152 }; // room than between other people
const WIDTH = TILE + SIDES;

/** `years`: from the layout, because a stretched one has more room for a year. */
export const heightOfYear = (year, { room }) => -year * room;

const lastPlaces = new WeakMap(); // family index → { key, places }: the last ones found for it

/** Finding the places takes long, and they do not depend on the stretch. A chart that is being fitted to the screen is laid out several times with the same ones. */
function placesFor(everyone, key, find) {
  if (lastPlaces.get(everyone)?.key !== key) lastPlaces.set(everyone, { key, places: find() });
  return lastPlaces.get(everyone).places;
}

/** Person → x. Families with no ties stand one after another. */
function placeFamilies({ ix, home, couples, families, years, gap }) {
  const isClose = (a, b) => Math.abs(years.get(a) - years.get(b)) * YEAR < H + ROW_GAP;
  const spaceOf = (a, b) => {
    if (ix.partners(a).includes(b)) return WIDTH + gap + MORE.partners;
    return isClose(a, b) ? WIDTH + gap : 0;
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
    edge = Math.max(...x.values()) + shift + WIDTH + gap + MORE.families;
  }
  return places;
}

/**
 * The `nodes` are the cards, and the `links` the lines between them. `years`: the oldest and the youngest with the `room` for one year, and the `generations` of people with all their `levels`.
 * `range`: which generations to show, `only`: a set of the only people to show, if not everyone. `isSketch`: without the lines, which take the longest, when only the bounds are needed.
 */
export function timeline(everyone, home, options = {}) {
  const { range = ALL, only = null, stretch = NO_STRETCH, gap = GAP, isSketch = false } = options;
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
  const places = placesFor(everyone, String([home, gap, ...shown]), () =>
    placeFamilies({ ix, home, couples, families, years, gap }),
  );
  const nodes = [...places].map(([id, x]) => ({
    key: `t:${id}`,
    id,
    x: x * stretch.x,
    rows: [{ id }],
    cw: WIDTH,
    h: H,
    y: heightOfYear(years.get(id), { room }) - FACE, // the year is at the middle of the photo
  }));
  const links = isSketch ? [] : drawLines(nodes, couples, families);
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
