// The limbs and roots of the illustrated tree that connect people.
// 1. A child's branch grows out of the branch of the parents, and those from the trunk start inside it.
// 2. Someone in the crown without parents here has a limb straight from the trunk. When there are many, neighbours share a main limb.
// 3. The oldest people have roots down from the trunk in the same way, and all of them meet in its foot.
import { sum } from '../lib/collections.js';
import { bough, middleOf, mix, narrowed, outlineOf } from './bough.js';
import { clamp } from '../lib/numbers.js';
import { LABEL_END, TIP, childOf, isApart, sizesFor, widthsFor } from './illustration-thickness.js';
import { BELOW_CARD, limbStarts, rootStarts, sideBySide } from './illustration-trunk.js';

const BEHIND_PHOTO = 26; // half of the width at which a branch ends there, so that nothing sticks out
const HIDDEN = 0.5; // how much of its width a branch has where it starts inside the trunk
const EXTRA = 4; // half of the width of a branch from a step-parent
const EXTRA_ROOT = 5; // the same for a root from a step-parent, or to someone who leads to nobody above the ground
const LOOSE_ROOT = 18; // half of the width of a root to someone who is not on the way to the trunk, where it leaves it
const AT_FORK = 0.85; // how much of its width a main limb has where it divides
/** When more people stand above the trunk, a few main limbs hold them, and divide further up. */
const FEW = 4;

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

/**
 * The foot of the trunk, where every root that reaches it has its own part, as the limbs have at the top. So the outline of the trunk goes on
 * into the outer ones, and none of them sticks out of another. `rootHalf(line)`: half of the width of a root there.
 * `atFoot(key)`: where it leaves the trunk, and a little higher inside it, where its end is hidden.
 */
function footOf({ lines, placeOf, ground }, loose, { trunk, footRoots, rootHalf }) {
  const reachesTrunk = (line) => !isApart(line) && line.ways[0].row < 0 && placeOf(childOf(line)).row >= 0;
  const feet = rootStarts(
    [
      ...footRoots,
      ...lines.filter(reachesTrunk).map((line) => [line, { x: line.ways[0].x, weight: rootHalf(line) }]),
      ...loose.map((node) => [node, { x: node.x, weight: LOOSE_ROOT }]),
    ],
    trunk,
  );
  const atFoot = (key) => {
    const { x, half } = feet.get(key);
    return {
      half,
      places: [
        { x, y: ground + 24 },
        { x: x * 0.6, y: ground - 70 },
      ],
    };
  };
  return { feet, atFoot };
}

/** The lines from parents to children, as `branches` above the trunk and `roots` below it, and the `links` with their people. */
function familyLines(ix, places, { trunk, random, starts, sizes, footRoots }) {
  const { lines, nodes, placeOf, nodeOf, isOne } = places;
  const [branches, roots, links] = [[], [], []];
  const { width } = trunk;
  /** `lit`: what lights up, when that is not the same as the wood. */
  const addLink = (people, line, look = '') => links.push({ people, look, line });
  const add = (list, wood, people, lit = wood) => {
    list.push(wood);
    addLink(people, lit);
  };
  const { held, isExtra, stemOf } = widthsFor(places, starts, sizes);

  const leadsUp = new Set(nodes.filter(({ row }) => row >= 0).flatMap(({ rows }) => rows.map((p) => p.id)));
  for (const id of [...leadsUp]) ix.ancestors(id).forEach((x) => leadsUp.add(x));
  /** Half of the width of a root at the younger person. */
  const rootTo = (id, isThin) =>
    isThin || !leadsUp.has(id) ? EXTRA_ROOT : sizes.thickness(sizes.rootWeightOf(id), placeOf(id).row);
  const rootHalf = (line) => Math.min(rootTo(childOf(line), line.look === 'step') * 1.5, width * 0.17);
  const loose = looseBelow(places);
  const { feet, atFoot } = footOf(places, loose, { trunk, footRoots, rootHalf });

  /** The light goes on inside the trunk, up to the person, so that a lit root leads all the way to them. */
  const throughTrunk = (line, end) => {
    const { places: foot } = atFoot(line);
    if (end.row) return foot;
    if (isOne) return [...foot, { x: clamp(end.x, -width * 0.2, width * 0.2), y: 90 }];
    // The limb of the person starts lower inside the trunk than the root reaches, so only its higher points go on, or the light would fold back.
    const way = [...foot, ...waysTo(nodeOf(end.id), starts), ...endAt(end)];
    return way.filter(({ y }, i) => way.slice(0, i).every((before) => y < before.y));
  };

  const addRoot = (line, end) => {
    const { people, ways } = line;
    const isStep = isExtra(line);
    const stem = stemOf(line);
    const to = rootTo(end.id, isStep);
    const from = Math.min(isStep ? 3 : to * 0.72, stem.half);
    const start = [stem.at, ...ways.filter(({ row }) => row < 0)];
    if (end.row < 0) {
      const root = bough([...start, ...endAt(end)], from, to, random);
      add(roots, toPerson(narrowed(root, stem)), people);
      return;
    }
    // The wood ends in the foot of the trunk, as wide as its part there. The light goes on to the person.
    const foot = atFoot(line);
    const wood = narrowed(bough([...start, ...foot.places], from, foot.half, random), stem);
    const lit = bough([...start, ...throughTrunk(line, end)], from, rootHalf(line), random);
    add(roots, wood, people, toPerson(narrowed(lit, stem)));
  };

  const wayUp = ({ ways }, end) => [...ways.slice(1).filter(({ row }) => row > 0), ...endAt(end)];
  const widthTo = (line) => (isExtra(line) ? EXTRA : held.get(childOf(line)));

  /** A branch that grows out of another one. */
  const addBranch = (line, end) => {
    const stem = stemOf(line);
    const to = widthTo(line);
    const from = clamp(stem.half, to, to * 1.5);
    const branch = bough([stem.at, line.ways[0], ...wayUp(line, end)], from, to, random);
    add(branches, toPerson(branch), line.people);
  };

  /** A branch that leaves the trunk itself, where it is as thick as its part of the family. */
  const addLimb = (line, end) => {
    const limb = starts.get(end.id);
    const to = widthTo(line);
    const half = isExtra(line) ? to * 1.5 : limb.half;
    const way = [...limb.places, ...wayUp(line, end)];
    const branch = toPerson(bough(way, half, to, random, { taper: 1.1, straight: 1 }));
    // Its wood starts inside the trunk, but the light starts behind the card, or its cut end would show below it.
    const wood = narrowed(branch, { first: half * HIDDEN });
    const behind = wood.filter(({ y }) => y <= line.ways[0].y + LABEL_END);
    add(branches, wood, line.people, behind.length > 1 ? behind : wood);
  };

  for (const line of lines) {
    const end = placeOf(childOf(line));
    const { row } = line.ways[0]; // of the parents
    if (isApart(line)) {
      addLink(line.people, bough([...line.ways, ...endAt(end)], 1, 1, random), line.look);
      continue;
    }
    if (row < 0) addRoot(line, end);
    if (row < 0 && end.row <= 0) continue;
    if (row < 0 || (isOne && row === 0)) addLimb(line, end);
    else addBranch(line, end);
  }
  for (const node of loose) {
    const foot = atFoot(node);
    roots.push(narrowed(bough([...endAt(node), ...foot.places], 9, foot.half, random), { first: TIP }));
  }
  return { branches, roots, links, feet };
}

/** Nodes next to each other share a main limb: node → { x, y } where it divides, and `towards` the middle of the nodes. */
function hubsFor(loose, { neck }, weightOn) {
  const hubs = new Map();
  if (loose.length <= FEW) return hubs;
  const sorted = [...loose].sort((a, b) => a.x - b.x);
  const count = Math.max(3, Math.round(Math.sqrt(loose.length)));
  for (let i = 0; i < count; i++) {
    const group = sorted.slice(
      Math.round((i * sorted.length) / count),
      Math.round(((i + 1) * sorted.length) / count),
    );
    // Nearer to the larger families, as a limb leads the thickest wood the shortest way.
    const x = sum(group.map((node) => node.x * weightOn(node))) / sum(group.map(weightOn));
    const low = Math.max(...group.map(({ y }) => y)) + BELOW_CARD;
    const hub = { x: x * 0.68, y: mix(neck, low, 0.5), towards: { x, y: low } };
    group.forEach((node) => hubs.set(node, hub));
  }
  return hubs;
}

/** From the trunk to a node above it that no branch holds: through the start of its limb, and the place where a main limb divides. */
function waysTo(node, starts) {
  const hub = starts.hubs.get(node);
  if (!hub) return starts.get(node).places;
  return [...starts.get(hub).places, { x: starts.forks.get(node).x, y: hub.y }];
}

/** Everything that leaves the trunk: main limbs, limbs of single nodes, and the branches to the children of the only person or couple there. */
function startsFor(loose, places, { trunk, hubs, weightOn, sizes }) {
  const { lines, placeOf, isOne } = places;
  const limbs = new Map();
  const add = (key, x, weight) => limbs.set(key, { x, weight: (limbs.get(key)?.weight ?? 0) + weight });
  for (const node of loose) {
    const hub = hubs.get(node);
    add(hub ?? node, hub ? hub.towards.x : node.x, weightOn(node));
  }
  for (const line of lines) {
    const { id, x, row } = placeOf(childOf(line));
    const isFromTrunk = line.ways[0].row < 0 || (isOne && !line.ways[0].row);
    if (!isApart(line) && isFromTrunk && row > 0) limbs.set(id, { x, weight: sizes.weightOf(id) });
  }
  const starts = limbStarts([...limbs], trunk);
  const forks = new Map(); // node → its part of the main limb, where that divides
  for (const hub of new Set(hubs.values())) {
    const group = loose.filter((node) => hubs.get(node) === hub);
    const parts = group.map((node) => [node, { x: node.x, weight: weightOn(node) }]);
    const wood = { x: hub.x, half: starts.get(hub).half * AT_FORK };
    for (const [node, part] of sideBySide(parts, wood)) forks.set(node, part);
  }
  // A limb only gets thinner on the way up.
  const ends = new Map(
    loose.map((node) => [
      node,
      Math.min(sizes.thickness(weightOn(node), node.row), (forks.get(node) ?? starts.get(node)).half),
    ]),
  );
  return Object.assign(starts, { hubs, forks, ends });
}

/** Everyone above the trunk who has no parents here. */
function looseAbove({ nodes, lines, nodeOf, isOne }) {
  const held = new Set(lines.filter((line) => !isApart(line)).map((line) => nodeOf(childOf(line))));
  return nodes.filter((node) => (node.row ? node.row > 0 && !held.has(node) : !isOne));
}

/** The end of a limb between those that it divides into. */
const wedgeAt = ({ x, y }, half) =>
  [0.2, 0.4, 0.6, 0.8, 1].map((part) => ({ x, y: y - half * part, half: half * (1 - part ** 1.6) }));

/** Limbs from the trunk to these nodes. */
function limbsTo(loose, places, { random, starts }) {
  const { hubs, ends } = starts;
  const fromTrunk = (key) => ({ first: starts.get(key).half * HIDDEN });
  const mains = [...new Set(hubs.values())].map((hub) => {
    const { places: start, half } = starts.get(hub);
    const line = bough([...start, hub], half, half * AT_FORK, random, { straight: 1 });
    return narrowed([...line, ...wedgeAt(hub, half * AT_FORK)], fromTrunk(hub));
  });
  const own = loose.map((node) => {
    const hub = hubs.get(node);
    const way = [...places.upTo(node, hub), ...endAt(node)];
    if (!hub) {
      const { places: start, half } = starts.get(node);
      const line = bough([...start, ...way], half, ends.get(node), random, { straight: 1 });
      return narrowed(line, fromTrunk(node));
    }
    const { x, half } = starts.forks.get(node);
    return bough([{ x, y: hub.y }, ...way], half, ends.get(node), random);
  });
  return [...mains, ...own];
}

/**
 * What grows `above` the trunk and the `roots`, as lines from bough(), and the `links` for the view, which light them up.
 * `footRoots`: [key, { x, weight }] of the roots that leave the trunk besides those to people.
 */
export function limbsOfFamily(ix, places, { trunk, unit, random, footRoots = [] }) {
  const sizes = sizesFor(ix, places, unit);
  const weightOn = ({ rows }) => Math.max(...rows.map(({ id }) => sizes.weightOf(id)));
  const loose = looseAbove(places);
  const hubs = hubsFor(loose, trunk, weightOn);
  const starts = startsFor(loose, places, { trunk, hubs, weightOn, sizes });
  const { branches, roots, links, feet } = familyLines(ix, places, {
    trunk,
    random,
    starts,
    sizes,
    footRoots,
  });
  return {
    above: [...limbsTo(loose, places, { random, starts }), ...branches],
    roots,
    feet,
    links: links.map(({ people, look, line }) => ({
      people,
      look: look || 'bough',
      d: (look ? middleOf : outlineOf)(line),
    })),
  };
}
