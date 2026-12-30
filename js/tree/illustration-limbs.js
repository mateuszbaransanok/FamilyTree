// The limbs and roots of the illustrated tree that connect people.
import { sum } from '../lib/collections.js';
import { bough, clamp, middleOf, mix, narrowed, outlineOf } from './bough.js';
import { BELOW_CARD, limbStarts, rootStarts, sideBySide } from './illustration-trunk.js';
import { FACE, H } from './layout.js';

const LABEL_END = H - FACE - 4; // a branch comes to a person from below, so that it is clear whose it is
const BEHIND_PHOTO = 26; // half of the width at which a branch ends there, so that nothing sticks out
const HIDDEN = 0.5; // how much of its width a branch has where it starts inside the trunk
const TIP = 2; // the same for the end of a root
const LOOSE_ROOT = 18; // half of the width of a root to someone who is not on the way to the trunk, where it leaves it
const AT_FORK = 0.85; // how much of its width a main limb has where it divides
const LIMBS_SHARE = 0.17; // how much of the width of a generation its limbs may take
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

/** The lines from parents to children, as `branches` above the trunk and `roots` below it, and the `links` with their people. */
function familyLines(ix, places, { trunk, unit, random, starts, count, descendants, footRoots }) {
  const { lines, nodes, placeOf, nodeOf, isOne, ground, spans } = places;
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
  const add = (list, line, people, look = '', lit = line) => {
    list?.push(line);
    links.push({ people, look, line: lit });
  };
  const leadsUp = new Set(nodes.filter(({ row }) => row >= 0).flatMap(({ rows }) => rows.map((p) => p.id)));
  for (const id of [...leadsUp]) ix.ancestors(id).forEach((x) => leadsUp.add(x));
  const rootsTo = (id, row) => thickness(count(ix.ancestors(id)) * 2, row);
  const held = new Map(); // people with their own branch or root: ID → half of its width
  for (const { people, look } of lines) {
    const end = placeOf(people.at(-1));
    if (!look)
      held.set(end.id, end.row < 0 ? rootsTo(end.id, end.row) : thickness(descendants(end.id), end.row));
  }

  // Every root that reaches the trunk has its part of the foot of the trunk, as the limbs have at the top, so that the outline of
  // the trunk goes on into the outer ones and none of them sticks out of another.
  const reachesTrunk = ({ look, ways, people }) =>
    look !== 'apart' && ways[0].row < 0 && placeOf(people.at(-1)).row >= 0;
  const rootHalf = ({ look, people }) => {
    const id = people.at(-1);
    const to = look === 'step' || !leadsUp.has(id) ? 5 : rootsTo(id, placeOf(id).row);
    return Math.min(to * 1.5, width * 0.17);
  };
  const loose = looseBelow(places);
  const feet = rootStarts(
    [
      ...footRoots,
      ...lines.filter(reachesTrunk).map((line) => [line, { x: line.ways[0].x, weight: rootHalf(line) }]),
      ...loose.map((node) => [node, { x: node.x, weight: LOOSE_ROOT }]),
    ],
    trunk,
  );
  /** Where the root leaves the trunk, and a little higher inside it, where its end is hidden. */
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
  /** The light goes on inside the trunk, up to the person, so that a lit root leads all the way to them. */
  const throughTrunk = (line, end) => {
    const { places: foot } = atFoot(line);
    if (end.row) return foot;
    if (isOne) return [...foot, { x: clamp(end.x, -width * 0.2, width * 0.2), y: 90 }];
    // The limb of the person starts lower inside the trunk than the root reaches, so only its higher points go on, or the light would fold back.
    const way = [...foot, ...waysTo(nodeOf(end.id), starts), ...endAt(end)];
    return way.filter(({ y }, i) => way.slice(0, i).every((before) => y < before.y));
  };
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

  // A branch is never thicker than the one it grows out of. Parents go first, so that the limit goes on up to their children.
  const rowOf = ({ people }) => placeOf(people.at(-1)).row;
  const growsOnBranch = ({ look, ways }) => !look && ways[0].row >= 0 && !(isOne && ways[0].row === 0);
  for (const line of lines
    .filter((l) => rowOf(l) > 0 && growsOnBranch(l))
    .sort((a, b) => rowOf(a) - rowOf(b))) {
    const id = line.people.at(-1);
    held.set(id, Math.min(held.get(id), stemOf(line.ways, line.people.slice(0, -1)).half));
  }

  for (const line of lines) {
    const { people, look, ways } = line;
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
      if (end.row < 0)
        add(
          roots,
          toPerson(narrowed(bough([stem.at, ...below, ...endAt(end)], from, to, random), stem)),
          people,
        );
      else {
        // The wood ends in the foot of the trunk, as wide as its part there. The light goes on to the person.
        const foot = atFoot(line);
        const wood = narrowed(bough([stem.at, ...below, ...foot.places], from, foot.half, random), stem);
        const lit = bough([stem.at, ...below, ...throughTrunk(line, end)], from, rootHalf(line), random);
        add(roots, wood, people, '', toPerson(narrowed(lit, stem)));
      }
      if (end.row <= 0) continue;
    }
    // From the trunk itself, a branch starts as thick as its part of the family.
    const to = isStep ? 4 : (held.get(id) ?? thickness(descendants(id), end.row));
    const from = startsAtTrunk ? to * 1.5 : clamp(stem.half, to, to * 1.5);
    const limb = startsAtTrunk && starts.get(id);
    const start = limb ? limb.places : [stem.at, ways[0]];
    const above = ways.slice(1).filter(({ row }) => row > 0);
    const half = limb && !isStep ? limb.half : from;
    const shape = startsAtTrunk ? { taper: 1.1, straight: 1 } : {};
    const branch = toPerson(bough([...start, ...above, ...endAt(end)], half, to, random, shape));
    if (!startsAtTrunk) {
      add(branches, branch, people);
      continue;
    }
    // Its wood starts inside the trunk, but the light starts behind the card, or its cut end would show below it.
    const wood = narrowed(branch, { first: half * HIDDEN });
    const behind = wood.filter(({ y }) => y <= ways[0].y + LABEL_END);
    add(branches, wood, people, '', behind.length > 1 ? behind : wood);
  }
  for (const node of loose) {
    const foot = atFoot(node);
    roots.push(narrowed(bough([...endAt(node), ...foot.places], 9, foot.half, random), { first: TIP }));
  }
  return { branches, roots, links, thickness, feet };
}

/** Nodes next to each other share a main limb: node → { x, y } where it divides, and `towards` the middle of the nodes. */
function hubsFor(loose, { neck }) {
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
function startsFor(loose, places, { trunk, hubs, descendants }) {
  const { lines, placeOf, isOne } = places;
  const limbs = new Map();
  const add = (key, x, weight) => limbs.set(key, { x, weight: (limbs.get(key)?.weight ?? 0) + weight });
  for (const node of loose) {
    const hub = hubs.get(node);
    add(hub ?? node, hub ? hub.towards.x : node.x, weightOf(node, descendants));
  }
  for (const { people, look, ways } of lines)
    if (look !== 'apart' && (ways[0].row < 0 || (isOne && !ways[0].row)) && placeOf(people.at(-1)).row > 0)
      limbs.set(people.at(-1), { x: placeOf(people.at(-1)).x, weight: descendants(people.at(-1)) });
  const starts = limbStarts([...limbs], trunk);
  const forks = new Map(); // node → its part of the main limb, where that divides
  for (const hub of new Set(hubs.values())) {
    const group = loose.filter((node) => hubs.get(node) === hub);
    const parts = group.map((node) => [node, { x: node.x, weight: weightOf(node, descendants) }]);
    const wood = { x: hub.x, half: starts.get(hub).half * AT_FORK };
    for (const [node, part] of sideBySide(parts, wood)) forks.set(node, part);
  }
  return Object.assign(starts, { hubs, forks });
}

/** Everyone above the trunk who has no parents here. */
function looseAbove({ nodes, lines, nodeOf, isOne }) {
  const held = new Set(
    lines.filter(({ look }) => look !== 'apart').map(({ people }) => nodeOf(people.at(-1))),
  );
  return nodes.filter((node) => (node.row ? node.row > 0 && !held.has(node) : !isOne));
}

/** The end of a limb between those that it divides into. */
const wedgeAt = ({ x, y }, half) =>
  [0.2, 0.4, 0.6, 0.8, 1].map((part) => ({ x, y: y - half * part, half: half * (1 - part ** 1.6) }));

const weightOf = ({ rows }, descendants) => Math.max(...rows.map(({ id }) => descendants(id)));

/** Limbs from the trunk to these nodes. */
function limbsTo(loose, places, { random, starts, descendants, thickness }) {
  const { hubs } = starts;
  const thick = (node) => thickness(weightOf(node, descendants), node.row);
  const fromTrunk = (key) => ({ first: starts.get(key).half * HIDDEN });
  const mains = [...new Set(hubs.values())].map((hub) => {
    const { places: start, half } = starts.get(hub);
    const line = bough([...start, hub], half, half * AT_FORK, random, { straight: 1 });
    return narrowed([...line, ...wedgeAt(hub, half * AT_FORK)], fromTrunk(hub));
  });
  // A limb only gets thinner on the way up, so it ends at most as thick as it starts.
  const own = loose.map((node) => {
    const way = [...places.upTo(node), ...endAt(node)];
    const hub = hubs.get(node);
    if (!hub) {
      const { places: start, half } = starts.get(node);
      const line = bough([...start, ...way], half, Math.min(half, thick(node)), random, { straight: 1 });
      return narrowed(line, fromTrunk(node));
    }
    const { x, half } = starts.forks.get(node);
    return bough([{ x, y: hub.y }, ...way], half, Math.min(half, thick(node)), random);
  });
  return [...mains, ...own];
}

/** What grows `above` the trunk and the `roots`, as lines from bough(), and the `links` for the view, which light them up. */
/** `footRoots`: [key, { x, weight }] of the roots that leave the trunk besides those to people. */
export function limbsOfFamily(ix, places, { trunk, unit, random, footRoots = [] }) {
  const loose = looseAbove(places);
  const hubs = hubsFor(loose, trunk);
  const count = (ids) => 1 + [...ids].filter(places.nodeOf).length;
  const descendants = (id) => count(ix.descendants(id));
  const starts = startsFor(loose, places, { trunk, hubs, descendants });
  const { branches, roots, links, thickness, feet } = familyLines(ix, places, {
    ...{ trunk, unit, random, starts, count, descendants, footRoots },
  });
  return {
    above: [...limbsTo(loose, places, { random, starts, descendants, thickness }), ...branches],
    roots,
    feet,
    links: links.map(({ people, look, line }) => ({
      people,
      look: look || 'bough',
      d: (look ? middleOf : outlineOf)(line),
    })),
  };
}
