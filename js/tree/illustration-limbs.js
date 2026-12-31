// The limbs and roots of the illustrated tree that connect people.
import { groupBy, sum } from '../lib/collections.js';
import { bough, clamp, middleOf, mix, narrowed, outlineOf } from './bough.js';
import { BELOW_CARD, limbStarts, rootStarts, sideBySide } from './illustration-trunk.js';
import { FACE, H } from './layout.js';

const LABEL_END = H - FACE - 4; // a branch comes to a person from below, so that it is clear whose it is
const BEHIND_PHOTO = 26; // half of the width at which a branch ends there, so that nothing sticks out
const HIDDEN = 0.5; // how much of its width a branch has where it starts inside the trunk
const EXTRA = 4; // half of the width of a branch from a step-parent
const LEAST = 7; // the same for a branch that holds someone, unless it grows out of a finer one
const SPREAD = 1.2; // how much wider than their branch those that grow out of it may be together
const TIP = 2; // the same for the end of a root
const LOOSE_ROOT = 18; // half of the width of a root to someone who is not on the way to the trunk, where it leaves it
const AT_FORK = 0.85; // how much of its width a main limb has where it divides
const LOWEST = 2.2; // how many times thicker the branches of the lowest generation in the crown are than those of the highest one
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

/** Row => how many times thicker its branches are than at the top: the lower the generation, the more, like on a real tree. */
function lowerIsThicker({ nodes, isOne }) {
  const lowest = isOne ? 1 : 0;
  const highest = Math.max(...nodes.map(({ row }) => row));
  return (row) => (row < lowest ? 1 : mix(LOWEST, 1, (row - lowest) / Math.max(1, highest - lowest)));
}

/** Half of the width of a branch or root that holds this many people, for its row. */
function thicknessFor(ix, { nodes, spans }, { unit, count, descendants, timesIn }) {
  const full = (weight) => Math.min(40, 7 + 4 * Math.sqrt(weight)) * clamp(unit / 1.4, 1, 1.4);
  /** In a crowded generation the limbs are thinner, so that they do not merge into one. */
  const roomIn = new Map();
  return (weight, row) => {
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
    return full(weight) * roomIn.get(row) * timesIn(row);
  };
}

/** The lines from parents to children, as `branches` above the trunk and `roots` below it, and the `links` with their people. */
function familyLines(
  ix,
  places,
  { trunk, random, starts, count, descendants, thickness, timesIn, footRoots },
) {
  const { lines, nodes, placeOf, nodeOf, isOne, ground } = places;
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
  const born = new Set(lines.filter(({ look }) => !look).map(({ people }) => people.at(-1)));
  /** From a step-parent, next to the branch from the parents. Without that one it holds the person itself. */
  const isExtra = ({ look, people }) =>
    look === 'step' && (born.has(people.at(-1)) || placeOf(people.at(-1)).row <= 0);
  for (const line of lines) {
    const { id, row } = placeOf(line.people.at(-1));
    if (line.look === 'apart' || isExtra(line)) continue;
    const half = row < 0 ? rootsTo(id, row) : thickness(descendants(id), row);
    held.set(id, Math.min(half, starts.get(id)?.half ?? Infinity));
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
    if (id) return { key: id, at: { x: placeOf(id).x, y: low }, half: held.get(id) };
    if (row < 0) return { at: { x, y: low }, half: Infinity, first: TIP };
    return { key: node, at: { x: node.x, y: low }, half: starts.ends.get(node) };
  };

  // Branches that grow out of the same one are never thicker than it, and together only a little. The lowest go first, so
  // that the limit goes on up to their children.
  const onBranch = lines.filter(
    (line) =>
      line.look !== 'apart' &&
      !isExtra(line) &&
      line.ways[0].row >= (isOne ? 1 : 0) &&
      placeOf(line.people.at(-1)).row > 0,
  );
  const stemOfLine = ({ ways, people }) => stemOf(ways, people.slice(0, -1));
  for (const [, together] of [...groupBy(onBranch, ({ ways }) => ways[0].row)].sort(([a], [b]) => a - b))
    for (const [, fork] of groupBy(together, (line) => stemOfLine(line).key)) {
      const { half } = stemOfLine(fork[0]);
      const ids = [...new Set(fork.map(({ people }) => people.at(-1)))];
      const share = Math.min(1, (half * SPREAD) / Math.hypot(...ids.map((id) => held.get(id))));
      for (const id of ids) {
        const own = held.get(id); // already limited, when the parents are on two cards
        held.set(id, Math.min(half, own, Math.max(LEAST * timesIn(placeOf(id).row), own * share)));
      }
    }

  for (const line of lines) {
    const { people, look, ways } = line;
    const id = people.at(-1);
    const end = placeOf(id);
    if (look === 'apart') {
      add(null, bough([...ways, ...endAt(end)], 1, 1, random), people, look);
      continue;
    }
    const isStep = isExtra(line);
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
    const to = isStep ? EXTRA : held.get(id);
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
  return { branches, roots, links, feet };
}

/** Nodes next to each other share a main limb: node → { x, y } where it divides, and `towards` the middle of the nodes. */
function hubsFor(loose, { neck }, weightOf) {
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
    const x = sum(group.map((node) => node.x * weightOf(node))) / sum(group.map(weightOf));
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
function startsFor(loose, places, { trunk, hubs, descendants, weightOf, thickness }) {
  const { lines, placeOf, isOne } = places;
  const limbs = new Map();
  const add = (key, x, weight) => limbs.set(key, { x, weight: (limbs.get(key)?.weight ?? 0) + weight });
  for (const node of loose) {
    const hub = hubs.get(node);
    add(hub ?? node, hub ? hub.towards.x : node.x, weightOf(node));
  }
  for (const { people, look, ways } of lines)
    if (look !== 'apart' && (ways[0].row < 0 || (isOne && !ways[0].row)) && placeOf(people.at(-1)).row > 0)
      limbs.set(people.at(-1), { x: placeOf(people.at(-1)).x, weight: descendants(people.at(-1)) });
  const starts = limbStarts([...limbs], trunk);
  const forks = new Map(); // node → its part of the main limb, where that divides
  for (const hub of new Set(hubs.values())) {
    const group = loose.filter((node) => hubs.get(node) === hub);
    const parts = group.map((node) => [node, { x: node.x, weight: weightOf(node) }]);
    const wood = { x: hub.x, half: starts.get(hub).half * AT_FORK };
    for (const [node, part] of sideBySide(parts, wood)) forks.set(node, part);
  }
  // A limb only gets thinner on the way up.
  const ends = new Map(
    loose.map((node) => [
      node,
      Math.min(thickness(weightOf(node), node.row), (forks.get(node) ?? starts.get(node)).half),
    ]),
  );
  return Object.assign(starts, { hubs, forks, ends });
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

/** What grows `above` the trunk and the `roots`, as lines from bough(), and the `links` for the view, which light them up. */
/** `footRoots`: [key, { x, weight }] of the roots that leave the trunk besides those to people. */
export function limbsOfFamily(ix, places, { trunk, unit, random, footRoots = [] }) {
  const loose = looseAbove(places);
  const count = (ids) => 1 + [...ids].filter(places.nodeOf).length;
  const descendants = (id) => count(ix.descendants(id));
  const timesIn = lowerIsThicker(places);
  const weightOf = ({ rows }) => Math.max(...rows.map(({ id }) => descendants(id)));
  const hubs = hubsFor(loose, trunk, weightOf);
  const thickness = thicknessFor(ix, places, { unit, count, descendants, timesIn });
  const starts = startsFor(loose, places, { trunk, hubs, descendants, weightOf, thickness });
  const { branches, roots, links, feet } = familyLines(ix, places, {
    ...{ trunk, random, starts, count, descendants, thickness, timesIn, footRoots },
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
