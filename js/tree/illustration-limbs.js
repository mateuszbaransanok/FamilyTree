// The limbs and roots of the illustrated tree that connect people.
import { bough, clamp, middleOf, mix, narrowed, outlineOf } from './bough.js';
import { FORK } from './illustration-places.js';

export const BELOW_CARD = 170;
const LABEL_END = 150; // a branch comes to a person from below, so that it is clear whose it is
const BEHIND_PHOTO = 26; // half of the width at which a branch ends there, so that nothing sticks out
const HIDDEN = 0.5; // how much of its width a branch has where it starts inside the trunk
const TIP = 2; // the same for the end of a root
const LIMBS_SHARE = 0.17; // how much of the width of a generation its limbs may take
/** When more people stand above the trunk, a few main limbs hold them, and divide further up. */
const FEW = 4;

const sum = (numbers) => numbers.reduce((total, x) => total + x, 0);
const endAt = ({ x, y }) => [
  { x, y: y + LABEL_END },
  { x, y },
];

/** A line that ends at a person. */
const toPerson = (line) => narrowed(line, { last: BEHIND_PHOTO });

/** The youngest of each family below the trunk that no line connects with it. */
function looseBelow({ nodes, lines, nodeOf }) {
  const next = new Map(nodes.map((node) => [node, []]));
  for (const { people } of lines) {
    const ends = people.map(nodeOf);
    ends.forEach((a) => ends.forEach((b) => a !== b && next.get(a).push(b)));
  }
  const seen = new Set();
  const visit = (start) => {
    const queue = [start];
    for (const node of queue)
      if (!seen.has(node)) {
        seen.add(node);
        queue.push(...next.get(node));
      }
  };
  nodes.filter(({ row }) => row >= 0).forEach(visit);
  return nodes
    .filter(({ row }) => row < 0)
    .sort((a, b) => b.row - a.row)
    .filter((node) => {
      if (seen.has(node)) return false;
      visit(node);
      return true;
    });
}

/** The lines from parents to children, as `branches` above the trunk and `roots` below it, and the `links` with their people. */
function familyLines(ix, places, { trunk, unit, random, hubs }) {
  const { lines, nodes, placeOf, nodeOf, isOne, ground, spans } = places;
  const count = (ids) => 1 + [...ids].filter(nodeOf).length;
  const descendants = (id) => count(ix.descendants(id));
  const full = (weight) => Math.min(40, 7 + 4 * Math.sqrt(weight)) * clamp(unit / 1.4, 1, 1.4);
  /** In a crowded generation the limbs are thinner, so that they do not merge into one. */
  const roomIn = new Map();
  const thickness = (weight, row) => {
    if (!roomIn.has(row)) {
      const people = nodes.filter((node) => node.row === row).flatMap(({ rows }) => rows);
      const isAbove = row >= 0;
      const taken = sum(
        people
          .filter(({ id }) => (isAbove ? ix.parents(id) : ix.children(id)).length)
          .map(({ id }) => full(isAbove ? descendants(id) : count(ix.ancestors(id)) * 2) * 2),
      );
      const span = (isAbove ? spans.crown.half : spans.roots.half) * 2;
      roomIn.set(row, clamp((span * LIMBS_SHARE) / Math.max(1, taken), 0.4, 1));
    }
    return full(weight) * roomIn.get(row);
  };
  const [branches, roots, links] = [[], [], []];
  const { width } = trunk;
  const add = (list, line, people, look = '') => {
    list?.push(line);
    links.push({ people, look, line });
  };
  const leadsUp = new Set(nodes.filter(({ row }) => row >= 0).flatMap(({ rows }) => rows.map((p) => p.id)));
  for (const id of [...leadsUp]) ix.ancestors(id).forEach((x) => leadsUp.add(x));
  const sideOf = (x, span) => clamp(x / Math.max(1, span.half), -1, 1) * width;
  const intoTrunk = ({ x }) => [
    { x: sideOf(x, spans.roots) * 0.4, y: ground + 26 },
    { x: sideOf(x, spans.roots) * 0.26, y: ground - 70 },
  ];
  /** Inside the trunk, up to the person, so that a lit root leads all the way to them. */
  const throughTrunk = (from, end) => {
    if (end.row) return intoTrunk(from);
    if (isOne) {
      const x = clamp(end.x, -width * 0.2, width * 0.2);
      return [
        { x: x * 1.3, y: ground + 26 },
        { x: x * 1.1, y: ground - 70 },
        { x, y: 90 },
      ];
    }
    const node = nodeOf(end.id);
    return [...intoTrunk(from), ...limbStart(node, places, trunk, hubs, width * 0.2), ...endAt(end)];
  };

  const rootsTo = (id, row) => thickness(count(ix.ancestors(id)) * 2, row);
  const held = new Map(); // people with their own branch or root: ID → half of its width
  for (const { people, look } of lines) {
    const end = placeOf(people.at(-1));
    if (!look)
      held.set(end.id, end.row < 0 ? rootsTo(end.id, end.row) : thickness(descendants(end.id), end.row));
  }
  /**
   * What the line from these parents grows out of, still below their names: the branch that holds one of them, or the whole
   * card. That is why it forks like a real one, also in a picture without cards. Nothing holds the oldest people, so
   * their root has a tip there.
   */
  const stemOf = ([{ x, y, row }], parents) => {
    const node = parents.map(nodeOf).find((card) => card?.row === row && card.y === y);
    const low = y + LABEL_END;
    const known = node.rows.map(({ id }) => id).filter((id) => row && held.has(id));
    const own = known.filter((id) => parents.includes(id));
    const [id] = (own.length ? own : known).sort(
      (a, b) => Math.abs(placeOf(a).x - x) - Math.abs(placeOf(b).x - x) || held.get(b) - held.get(a),
    );
    if (id) return { at: { x: placeOf(id).x, y: low }, half: held.get(id) };
    if (row < 0) return { at: { x, y: low }, half: Infinity, first: TIP };
    return {
      at: { x: node.x, y: low },
      half: thickness(Math.max(...node.rows.map((p) => descendants(p.id))), row),
    };
  };

  const starting = lines.filter(({ look, ways }) => !look && ways[0].row <= 0);
  const inTrunk = sum(starting.map(({ people }) => descendants(people.at(-1))));

  for (const { people, look, ways } of lines) {
    const id = people.at(-1);
    const end = placeOf(id);
    if (look === 'apart') {
      add(null, bough([...ways, ...endAt(end)], 1, 1, random), people, look);
      continue;
    }
    const isStep = look === 'step';
    const isRoot = ways[0].row < 0;
    const startsAtTrunk = isRoot || (isOne && ways[0].row === 0);
    const stem = isRoot || !startsAtTrunk ? stemOf(ways, people.slice(0, -1)) : null;
    if (isRoot) {
      const to = isStep || !leadsUp.has(id) ? 5 : rootsTo(id, end.row);
      const from = Math.min(isStep ? 3 : to * 0.72, stem.half);
      const below = ways.filter(({ row }) => row < 0);
      const goal = end.row < 0 ? endAt(end) : throughTrunk(ways[0], end);
      add(
        roots,
        toPerson(
          narrowed(
            bough(
              [stem.at, ...below, ...goal],
              from,
              end.row < 0 ? to : Math.min(to * 1.5, width * 0.17),
              random,
            ),
            stem,
          ),
        ),
        people,
      );
      if (end.row <= 0) continue;
    }
    // From the trunk itself, a branch starts as thick as its part of the family.
    const to = isStep ? 4 : thickness(descendants(id), end.row);
    const from = startsAtTrunk ? to * 1.5 : clamp(stem.half, to, to * 1.5);
    const share = startsAtTrunk ? descendants(id) / inTrunk : 0;
    const side = sideOf(end.x, spans.crown) * 0.34 * (1 - share);
    const start = startsAtTrunk ? [{ x: side, y: isOne ? 20 : trunk.top }] : [stem.at, ways[0]];
    const neck = startsAtTrunk && isOne ? [{ x: side * 1.3, y: FORK + 20 }] : [];
    const above = ways.slice(1).filter(({ row }) => row > 0);
    const half =
      startsAtTrunk && !isStep ? Math.max(from, width * (isOne ? 0.46 : 0.38) * Math.sqrt(share)) : from;
    const taper = startsAtTrunk ? 1.5 : 0.8;
    const line = toPerson(bough([...start, ...neck, ...above, ...endAt(end)], half, to, random, taper));
    add(branches, startsAtTrunk ? narrowed(line, { first: half * HIDDEN }) : line, people);
  }
  for (const node of looseBelow(places))
    roots.push(narrowed(bough([...endAt(node), ...intoTrunk(node)], 9, 18, random), { first: TIP }));
  return { branches, roots, links, descendants, thickness };
}

/** Nodes next to each other share a main limb: node → { x, y } where it divides, and `towards` the middle of the nodes. */
function hubsFor(loose, { fork }) {
  const hubs = new Map();
  if (loose.length <= FEW) return hubs;
  const sorted = [...loose].sort((a, b) => a.x - b.x);
  const count = Math.max(3, Math.round(Math.sqrt(loose.length)));
  for (let i = 0; i < count; i++) {
    const group = sorted.slice(
      Math.round((i * sorted.length) / count),
      Math.round(((i + 1) * sorted.length) / count),
    );
    const x = sum(group.map((node) => node.x)) / group.length;
    const low = Math.max(...group.map(({ y }) => y)) + BELOW_CARD;
    const hub = { x: x * 0.68, y: mix(fork, low, 0.58), towards: { x, y: low } };
    group.forEach((node) => hubs.set(node, hub));
  }
  return hubs;
}

/** Where the limb of a node leaves the trunk, and where it leaves the main limb. */
function limbStart(node, places, trunk, hubs, thick) {
  const hub = hubs.get(node);
  const start = trunkSide(hub ? { x: hub.towards.x, row: 0 } : node, places, trunk, thick);
  return hub ? [start, hub] : [start];
}

function trunkSide(node, { half, spans, isOne }, { width, fork }, thick) {
  const side = clamp(node.x / Math.max(1, node.row ? half : spans.trunk.half), -1, 1);
  if (isOne) return { x: side * width * 0.3, y: FORK + 50 };
  return { x: side * Math.max(0, width * 0.4 - thick), y: fork + Math.abs(side) * width * 0.3 };
}

/** Everyone above the trunk who has no parents here. */
function looseAbove({ nodes, lines, nodeOf, isOne }) {
  const held = new Set(
    lines.filter(({ look }) => look !== 'apart').map(({ people }) => nodeOf(people.at(-1))),
  );
  return nodes.filter((node) => (node.row ? node.row > 0 && !held.has(node) : !isOne));
}

/** Limbs from the trunk to these nodes. */
function limbsTo(loose, places, { trunk, random, hubs, descendants, thickness }) {
  const weightOf = ({ rows }) => Math.max(...rows.map(({ id }) => descendants(id)));
  const total = sum(loose.map(weightOf));
  const partOf = (nodes) => trunk.width * 0.4 * Math.sqrt(sum(nodes.map(weightOf)) / total);
  const mains = [...new Set(hubs.values())].map((hub) => {
    const group = loose.filter((node) => hubs.get(node) === hub);
    const thick = Math.max(...group.map((node) => thickness(weightOf(node), node.row) * 1.15));
    const from = Math.max(thick, partOf(group));
    const [start] = limbStart(group[0], places, trunk, hubs, from);
    const tip = { x: mix(hub.x, hub.towards.x, 0.6), y: mix(hub.y, hub.towards.y, 0.6) }; // it ends among the limbs that grow out of it
    return bough([start, hub, tip], from, 3, random, 2.2);
  });
  const own = loose.map((node) => {
    const end = thickness(weightOf(node), node.row);
    const hub = hubs.get(node);
    const from = hub ? end * 1.15 : Math.max(end * 1.1, partOf([node]));
    const start = hub ? [hub] : limbStart(node, places, trunk, hubs, from);
    return bough([...start, ...places.upTo(node), ...endAt(node)], from, end, random);
  });
  return [...mains, ...own];
}

/** What grows `above` the trunk and the `roots`, as lines from bough(), and the `links` for the view, which light them up. */
export function limbsOfFamily(ix, places, { trunk, unit, random }) {
  const loose = looseAbove(places);
  const hubs = hubsFor(loose, trunk);
  const { branches, roots, links, ...sizes } = familyLines(ix, places, { trunk, unit, random, hubs });
  return {
    above: [...limbsTo(loose, places, { trunk, random, hubs, ...sizes }), ...branches],
    roots,
    links: links.map(({ people, look, line }) => ({
      people,
      look: look || 'bough',
      d: (look ? middleOf : outlineOf)(line),
    })),
  };
}
