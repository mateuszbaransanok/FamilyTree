// Everyone at once in rows by generation, the oldest at the bottom. Partners share a card, and each person stands once.
import { groupBy, sum } from '../lib/collections.js';
import { onlyPeople } from './generations.js';
import { GAP, H, NO_STRETCH, PAD, TILE, boundsOf } from './layout.js';
import { cardsOf, groupsOf, levelsOf } from './lineage-cards.js';
import { TRACK, assignTracks } from './lineage-lines.js';
import { orderRows } from './lineage-order.js';
import { placeRows } from './lineage-places.js';
import { roundedPath } from './timeline-curve.js';
import { couplesOf, familiesOf } from './timeline-families.js';
import { ENTRIES, withHalos } from './timeline-lines.js';
import { orderPeople } from './timeline-order.js';
import { birthYears } from './timeline-years.js';

const FAMILY_GAP = 120;
const ROOM = 34; // between a card and the nearest line going sideways
const PORT = 16; // between the lines of two families that start at the same place
const SNAP = 20; // a line this close to straight becomes straight

const middle = (numbers) => sum(numbers) / numbers.length;

/** A card as an item of a row. `at`: how far a person is from its middle. */
function cardItem(ids, row, place) {
  const at = new Map(ids.map((id, i) => [id, (i + 0.5 - ids.length / 2) * TILE]));
  return { ids, row, place, at, cw: ids.length * TILE + 2 * PAD, down: [], up: [], ports: [] };
}

/**
 * Where the line of a family leaves the card: between the parents, when they stand next to each other. Otherwise that would not
 * tell whose child it is, so the line comes out above the mother, or above the father without her.
 */
function portOf(ix, card, ids) {
  const mother = ids.find((id) => ix.byId.get(id).sex === 'F') ?? ids.at(-1);
  const seats = ids.map((id) => card.ids.indexOf(id));
  const isCouple = ids.length === 2 && !seats.includes(-1) && Math.abs(seats[0] - seats[1]) === 1;
  let port = isCouple ? middle(ids.map((id) => card.at.get(id))) : card.at.get(mother);
  while (card.ports.some((taken) => Math.abs(taken - port) < PORT)) port += PORT;
  card.ports.push(port);
  return port;
}

/** The card from which the line goes to the children: the mother's, when the parents do not share one. */
const cardOfParents = (ix, ids, cardOf) =>
  cardOf.get(ids.find((id) => ix.byId.get(id).sex === 'F') ?? ids.at(-1));

/** Joins the family with its children. In each row a line passes on the way it takes its own place, like a narrow card. */
function tieFamily(ix, family, cardOf, addLine) {
  const low = cardOfParents(ix, family.ids, cardOf);
  const kids = family.kids
    .map(({ id, entry }) => ({ id, entry, card: cardOf.get(id) }))
    .filter(({ card }) => card.row > low.row);
  if (!kids.length) return null;
  const port = portOf(ix, low, family.ids);
  const steps = []; // one for each space between rows: from a place below to the places above
  const last = Math.max(...kids.map(({ card }) => card.row));
  for (let [from, fromAt] = [low, port]; from.row < last;) {
    const row = from.row + 1;
    const tie = (high, highAt) => {
      const made = { low: from, high, lowAt: fromAt, highAt };
      from.up.push(made);
      high.down.push(made);
      return made;
    };
    const step = { row, ties: [], kids: [] };
    for (const kid of kids.filter(({ card }) => card.row === row)) {
      const made = tie(kid.card, kid.card.at.get(kid.id) + (ENTRIES[kid.entry] ?? 0));
      step.ties.push(made);
      step.kids.push({ id: kid.id, tie: made });
    }
    const line = row < last && addLine(row, middle([from.place, ...kids.map(({ card }) => card.place)]));
    if (line) step.ties.push(tie(line, 0));
    steps.push(step);
    [from, fromAt] = [line, 0];
  }
  return { ...family, steps };
}

/** One line from a card to a child is enough: from the closest parents, so a biological father goes before a step-mother or a foster one. */
function neededFamilies(ix, cardOf) {
  const closest = new Map();
  const families = familiesOf(ix).map((family) => ({
    ...family,
    card: cardOfParents(ix, family.ids, cardOf),
  }));
  const all = families.flatMap(({ net, card, kids }) =>
    kids.map(({ id, entry }) => ({ net, card, id, entry })),
  );
  for (const line of all.sort((a, b) => a.entry - b.entry)) {
    if (!closest.has(line.id)) closest.set(line.id, new Map());
    const nets = closest.get(line.id);
    if (!nets.has(line.card)) nets.set(line.card, line.net);
  }
  return families.map((family) => ({
    ...family,
    kids: family.kids.filter(({ id }) => closest.get(id).get(family.card) === family.net),
  }));
}

/** Partners who could not share a card. The line goes from the older one to the younger one, as if to a child. */
const couplesApart = (ix, cardOf) =>
  couplesOf(ix)
    .filter(({ ids: [a, b] }) => cardOf.get(a) !== cardOf.get(b))
    .map(({ net, ids }) => {
      const [low, high] = [...ids].sort((a, b) => cardOf.get(a).row - cardOf.get(b).row);
      const entry = ix.parents(high).length ? 2 : 0; // next to the line from the parents
      return { net: `${net} apart`, ids: [low], look: 'apart', kids: [{ id: high, entry }] };
    });

/** The cards of brothers and sisters with the same parents, from the oldest. Half-siblings stand by their own parents instead. */
function siblingCards(ix, cardOf) {
  const parentsOf = (id) => {
    const biological = ix.biological(id);
    return String([...(biological.length ? biological : ix.parents(id))].sort());
  };
  const families = new Map();
  for (const parent of ix.byId.keys())
    for (const [key, kids] of groupBy(ix.children(parent), parentsOf)) families.set(key, kids);
  return [...families.values()].map((kids) => kids.map((id) => cardOf.get(id)));
}

const lastOrders = new WeakMap(); // family index → { key, orders }: the last orders found for it

/** The orders already found for the same people. Finding them takes the longest, and a chart that is being fitted to the screen is laid out several times with the same ones. */
function ordersFor(everyone, key) {
  if (lastOrders.get(everyone)?.key !== key) lastOrders.set(everyone, { key, orders: new Map() });
  return lastOrders.get(everyone).orders;
}

/** Families with no ties stand one after another. Returns the items and the families, all with their places. */
function placeAll(ix, together, home, rowOf, { gap, stretch, isAgeFirm, orders }) {
  const items = [];
  const families = [];
  let edge = 0;
  const cards = groupsOf(ix, together);
  for (const order of orderPeople(ix, home)) {
    const numbers = new Map(order.map((id, i) => [id, i]));
    const own = cards
      .filter(([id]) => numbers.has(id))
      .map((ids) => cardItem(ids, rowOf(ids[0]), middle(ids.map((id) => numbers.get(id)))));
    const cardOf = new Map(own.flatMap((card) => card.ids.map((id) => [id, card])));
    const lines = [];
    const addLine = (row, place) => {
      const line = { isLine: true, row, place, cw: 0, down: [], up: [] };
      lines.push(line);
      return line;
    };
    const near = onlyPeople(ix, (id) => cardOf.has(id));
    const tied = [...neededFamilies(near, cardOf), ...couplesApart(near, cardOf)]
      .map((family) => tieFamily(near, family, cardOf, addLine))
      .filter(Boolean);
    const all = [...own, ...lines];
    const rows = [...groupBy(all, ({ row }) => row)].sort(([a], [b]) => a - b).map(([, row]) => row);
    const known = orders.get(order[0]);
    if (known) rows.forEach((row, i) => row.splice(0, row.length, ...known[i].map((n) => all[n])));
    else {
      const numberOf = new Map(all.map((item, n) => [item, n]));
      orderRows(rows, siblingCards(near, cardOf), isAgeFirm);
      orders.set(
        order[0],
        rows.map((row) => row.map((item) => numberOf.get(item))),
      );
    }
    placeRows(rows, gap);
    const shift = edge - Math.min(...all.map(({ x, cw }) => x - cw / 2));
    all.forEach((item) => (item.x = (item.x + shift) * stretch.x));
    edge = Math.max(...all.map(({ x, cw }) => x / stretch.x + cw / 2)) + FAMILY_GAP;
    items.push(...own);
    families.push(...tied);
  }
  return { items, families };
}

/** Straight up when the end is almost above the start. */
const endOf = ({ low, high, lowAt, highAt }) => {
  const [from, to] = [low.x + lowAt, high.x + highAt];
  return !high.isLine && Math.abs(to - from) < SNAP ? from : to;
};

/** Without points in the middle of a straight line. */
const cornersOf = (points) =>
  points.filter(([x, y], i) => {
    const [before, after] = [points[i - 1], points[i + 1]];
    if (!before || !after) return true;
    return !((before[0] === x && after[0] === x) || (before[1] === y && after[1] === y));
  });

/** The height of each row, with room for the lines below it. Every step gets the height at which it goes sideways. */
function placeHeights(rowCount, families, stretch, height) {
  const steps = families.flatMap((family) => family.steps);
  const tops = [0];
  for (let row = 1; row < rowCount; row++) {
    const here = steps.filter((step) => step.row === row);
    const turns = here.map(({ ties }) => ({ from: ties[0].low.x + ties[0].lowAt, to: ties.map(endOf) }));
    const count = assignTracks(turns);
    const below = tops[row - 1];
    const room = 2 * ROOM + Math.max(0, count - 1) * TRACK;
    const stretched = (room + height) * stretch - height;
    here.forEach((step, i) => (step.y = below - ((ROOM + turns[i].track * TRACK) * stretched) / room));
    tops.push(below - stretched - height);
  }
  return tops;
}

function linksOf(families, tops, height) {
  return families.flatMap(({ net, ids, isStep, look = isStep ? 'step' : '', steps }) => {
    const [{ low, lowAt }] = steps[0].ties;
    let way = [[low.x + lowAt, tops[low.row]]];
    return steps.flatMap(({ y, ties, kids }) => {
      const to = (tie) => [...way, [way.at(-1)[0], y], [endOf(tie), y]];
      const lines = kids.map(({ id, tie }) => {
        const points = cornersOf([...to(tie), [endOf(tie), tops[tie.high.row] + height]]);
        return { net, people: [...ids, id], look, points, end: points.at(-1), d: roundedPath(points) };
      });
      const onward = ties.find(({ high }) => high.isLine);
      if (onward) way = to(onward);
      return lines;
    });
  });
}

/** The view called “Generations”. The same shape as from timeline(), but with `generations` (their numbers, from 1 for the oldest one of the whole family, and the heights of the middles of their rows) instead of `years`. The links have also their `points` (`end`: the last one, at the child), and `ix` has only the people shown. `height`: of the cards, `isAgeFirm`: brothers and sisters stand from the oldest also when more lines cross. */
export function lineage(everyone, home, options = {}) {
  const { only = null, stretch = NO_STRETCH, gap = GAP, height = H, isAgeFirm = false } = options;
  const together = cardsOf(everyone);
  const numbers = levelsOf(everyone, together, birthYears(everyone), home);
  const oldest = Math.min(...numbers.values());
  const chosen = [...numbers].filter(([id]) => !only || only.has(id));
  const rows = [...new Set(chosen.map(([, number]) => number))].sort((a, b) => a - b);
  const shown = new Set(chosen.map(([id]) => id));
  const ix = onlyPeople(everyone, (id) => shown.has(id));

  const { items, families } = placeAll(ix, together, home, (id) => rows.indexOf(numbers.get(id)), {
    gap,
    stretch,
    isAgeFirm,
    orders: ordersFor(everyone, [home, isAgeFirm, ...shown].join(' ')),
  });
  const tops = placeHeights(rows.length, families, stretch.y, height);
  const nodes = items.map(({ ids, x, cw, row }) => ({
    key: `g:${[...ids].sort()[0]}`,
    id: ids[0],
    x,
    y: tops[row],
    rows: ids.map((id) => ({ id })),
    cw,
    h: height,
  }));
  return {
    ix,
    nodes,
    links: withHalos(linksOf(families, tops, height)),
    generations: rows.map((level, row) => ({ number: level - oldest + 1, middle: tops[row] + height / 2 })),
    bounds: boundsOf(nodes),
  };
}
