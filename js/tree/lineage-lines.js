// The space between two rows. Each family has its own height at which its line goes sideways.
export const TRACK = 14;
const APART = 12;
const OVERLAP = 20; // running along another line is worse than crossing it

const isInside = (x, { low, high }) => x > low + 0.5 && x < high - 0.5;
const isTouching = (a, b) => a.low < b.high + APART && b.low < a.high + APART;

/** What is wrong when `a` goes sideways below `b`. */
function costOf(a, b) {
  let cost = isInside(b.from, a) ? 1 : 0;
  for (const x of a.to) {
    if (isInside(x, b)) cost++;
    if (Math.abs(x - b.from) < APART / 2) cost += OVERLAP;
  }
  return cost;
}

/** Each line in turn goes to the height with the least wrong against all the others, not only its neighbours, until none can do better. */
function fromBottom(turns) {
  const costs = new Map(turns.map((a) => [a, new Map(turns.map((b) => [b, costOf(a, b)]))]));
  const order = [...turns];
  for (let round = 0, isBetter = true; isBetter && round < turns.length; round++) {
    isBetter = false;
    for (const turn of turns) {
      const at = order.indexOf(turn);
      order.splice(at, 1);
      // How the cost changes on the way up from the bottom: the line goes from below each of the others to above it.
      const changes = order.map((other) => costs.get(other).get(turn) - costs.get(turn).get(other));
      const sums = [0];
      for (const change of changes) sums.push(sums.at(-1) + change);
      const least = Math.min(...sums);
      const isMoving = least < sums[at];
      order.splice(isMoving ? sums.indexOf(least) : at, 0, turn);
      isBetter ||= isMoving;
    }
  }
  return order;
}

/**
 * `turns`: [{ from, to }], the place where a line comes from below and the places it goes up to.
 * Gives each a `track` counted from the bottom, and returns how many there are.
 */
export function assignTracks(turns) {
  for (const turn of turns) {
    turn.low = Math.min(turn.from, ...turn.to);
    turn.high = Math.max(turn.from, ...turn.to);
    turn.track = 0;
  }
  const bent = fromBottom(turns.filter(({ low, high }) => high - low > 0.5).sort((a, b) => a.low - b.low));
  bent.forEach((turn, i) => {
    const below = bent.slice(0, i).filter((other) => isTouching(turn, other));
    turn.track = Math.max(-1, ...below.map(({ track }) => track)) + 1;
  });
  return Math.max(0, ...bent.map(({ track }) => track + 1));
}
