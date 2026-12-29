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
  const bent = turns.filter(({ low, high }) => high - low > 0.5).sort((a, b) => a.low - b.low);
  for (let round = 0, isBetter = true; isBetter && round < bent.length; round++) {
    isBetter = false;
    for (let i = 0; i + 1 < bent.length; i++) {
      const [a, b] = [bent[i], bent[i + 1]];
      if (costOf(b, a) >= costOf(a, b)) continue;
      [bent[i], bent[i + 1]] = [b, a];
      isBetter = true;
    }
  }
  bent.forEach((turn, i) => {
    const below = bent.slice(0, i).filter((other) => isTouching(turn, other));
    turn.track = Math.max(-1, ...below.map(({ track }) => track)) + 1;
  });
  return Math.max(0, ...bent.map(({ track }) => track + 1));
}
