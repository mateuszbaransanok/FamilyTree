// How thick the branches and roots of the illustrated tree are. The rules, from the first one:
// 1. The more people a branch holds, the thicker it is.
// 2. In a crowded generation all of them are thinner, so that they do not merge into one.
// 3. The lower the generation, the thicker its branches, like on a real tree.
// 4. A branch is never thicker than the one it grows out of, and those that grow out of the same one are together only a little wider.
import { groupBy, sum } from '../lib/collections.js';
import { mix } from './bough.js';
import { clamp } from '../lib/numbers.js';
import { FACE, H } from './layout.js';

export const LABEL_END = H - FACE - 4; // a branch comes to a person from below, so that it is clear whose it is
export const TIP = 2; // half of the width of the end of a root
/** Half of the width: from the finest branch, by the people on it, up to the thickest. */
const HALF = { least: 7, byPeople: 4, most: 40 };
const LARGE_TREE = { unit: 1.4, most: 1.4 }; // from this unit on everything is thicker, up to so many times
const LIMBS_SHARE = 0.17; // how much of the width of a generation its limbs may take
const LEAST_SHARE = 0.4; // of its thickness is left to a branch in the most crowded one
const LOWEST = 2.2; // how many times thicker the branches of the lowest generation in the crown are than those of the highest one
const SPREAD = 1.2; // how much wider than their branch those that grow out of it may be together

/** Row => how many times thicker its branches are than at the top. */
function lowerIsThicker({ nodes, isOne }) {
  const lowest = isOne ? 1 : 0;
  const highest = Math.max(...nodes.map(({ row }) => row));
  return (row) => (row < lowest ? 1 : mix(LOWEST, 1, (row - lowest) / Math.max(1, highest - lowest)));
}

/**
 * The first three rules. `weightOf(id)`: how many people the branch to someone holds, `rootWeightOf(id)`: the same for the root,
 * `thickness(weight, row)`: half of its width, `least(row)`: the same for the finest one that holds someone.
 */
export function sizesFor(ix, { nodes, spans, nodeOf, isOne }, unit) {
  const count = (ids) => 1 + [...ids].filter(nodeOf).length;
  const weightOf = (id) => count(ix.descendants(id));
  const rootWeightOf = (id) => count(ix.ancestors(id)) * 2;
  const larger = clamp(unit / LARGE_TREE.unit, 1, LARGE_TREE.most);
  const full = (weight) => Math.min(HALF.most, HALF.least + HALF.byPeople * Math.sqrt(weight)) * larger;
  const timesIn = lowerIsThicker({ nodes, isOne });

  const roomFor = (row) => {
    const [isHeld, weight, { half }] =
      row >= 0
        ? [(id) => ix.parents(id).length, weightOf, spans.crown]
        : [(id) => ix.children(id).length, rootWeightOf, spans.roots];
    const ids = nodes.filter((node) => node.row === row).flatMap(({ rows }) => rows.map(({ id }) => id));
    const taken = sum(ids.filter(isHeld).map((id) => full(weight(id)) * 2));
    return clamp((half * 2 * LIMBS_SHARE) / Math.max(1, taken), LEAST_SHARE, 1);
  };
  const rooms = new Map();
  const roomIn = (row) => {
    if (!rooms.has(row)) rooms.set(row, roomFor(row));
    return rooms.get(row);
  };
  return {
    weightOf,
    rootWeightOf,
    thickness: (weight, row) => full(weight) * roomIn(row) * timesIn(row),
    least: (row) => HALF.least * timesIn(row),
  };
}

/** Whether a line only joins people of two generations on the chart, and is no branch. */
export const isApart = ({ look }) => look === 'apart';
export const childOf = ({ people }) => people.at(-1);

/**
 * The fourth rule, for the lines from parents to children. `starts`: the limbs that leave the trunk, see startsFor().
 * `isExtra(line)`: it comes from a step-parent, next to the branch from the parents. Without that one it holds the person itself.
 * `held`: ID → half of the width of the own branch or root of this person.
 * `stemOf(line)`: what the line grows out of, { key, at, half }, or with `first` for a root that begins there.
 */
export function widthsFor(
  { lines, placeOf, nodeOf, isOne },
  starts,
  { weightOf, rootWeightOf, thickness, least },
) {
  const held = new Map();
  const born = new Set(lines.filter(({ look }) => !look).map(childOf));
  const isExtra = (line) =>
    line.look === 'step' && (born.has(childOf(line)) || placeOf(childOf(line)).row <= 0);
  const holding = lines.filter((line) => !isApart(line) && !isExtra(line));
  for (const line of holding) {
    const { id, row } = placeOf(childOf(line));
    const half = thickness(row < 0 ? rootWeightOf(id) : weightOf(id), row);
    held.set(id, Math.min(half, starts.get(id)?.half ?? Infinity));
  }

  /**
   * Still below the names of the parents: the branch that holds one of them, or the whole card. That is why it forks like a real one,
   * also in a picture without cards. Nothing holds the oldest people, so their root has a tip there.
   */
  const stemOf = ({ ways: [{ x, y, row }], people }) => {
    const parents = people.slice(0, -1);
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

  const onBranch = holding.filter(
    (line) => line.ways[0].row >= (isOne ? 1 : 0) && placeOf(childOf(line)).row > 0,
  );
  // The lowest go first, so that the limit goes on up to their children.
  const generations = [...groupBy(onBranch, ({ ways }) => ways[0].row)].sort(([a], [b]) => a - b);
  for (const [, generation] of generations)
    for (const fork of groupBy(generation, (line) => stemOf(line).key).values()) {
      const { half } = stemOf(fork[0]);
      const ids = [...new Set(fork.map(childOf))];
      const share = Math.min(1, (half * SPREAD) / Math.hypot(...ids.map((id) => held.get(id))));
      for (const id of ids) {
        const own = held.get(id); // already limited, when the parents are on two cards
        held.set(id, Math.min(half, own, Math.max(least(placeOf(id).row), own * share)));
      }
    }
  return { held, isExtra, stemOf };
}
