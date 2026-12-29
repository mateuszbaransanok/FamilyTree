// Who stands next to whom in each row, so that as few lines as possible cross.
// A `tie` joins two items of neighbouring rows: { low, high, lowAt, highAt }, with places counted from the middle of each.
const SWEEPS = 24;
const GAP = 30;

const byPlace = (a, b) => a.place - b.place;

/**
 * Item → those that have to stand to the left of it. `groups`: lists of items, each from the left. A pair is left out when
 * it contradicts the earlier ones, as when two brothers married two sisters and the older one took the younger.
 */
function fixedOrder(groups) {
  const leftOf = new Map();
  const isBefore = (a, b, seen = new Set()) =>
    [...(leftOf.get(b) ?? [])].some((x) => {
      if (x === a) return true;
      if (seen.has(x)) return false;
      seen.add(x);
      return isBefore(a, x, seen);
    });
  for (const group of groups)
    group.forEach((b, i) => {
      for (const a of group.slice(0, i)) {
        if (a === b || isBefore(b, a)) continue;
        if (!leftOf.has(b)) leftOf.set(b, new Set());
        leftOf.get(b).add(a);
      }
    });
  return leftOf;
}

/** Moves to the right those who stand before someone who has to be to the left of them. The others keep their order. */
function keepOrder(row, leftOf) {
  const waiting = [...row];
  for (let i = 0; i < row.length; i++) {
    const next = waiting.findIndex((item) => !waiting.some((other) => leftOf.get(item)?.has(other)));
    [row[i]] = waiting.splice(next, 1);
  }
}

/** Rough places, enough to compare what is to the left of what. */
function spread(row) {
  let edge = 0;
  for (const item of row) {
    item.place = edge + item.cw / 2;
    edge += item.cw + GAP;
  }
  const middle = edge / 2;
  row.forEach((item) => (item.place -= middle));
}

const endsOf = (item, side) =>
  item[side].map((tie) =>
    side === 'down' ? [tie.low.place + tie.lowAt, tie.highAt] : [tie.high.place + tie.highAt, tie.lowAt],
  );

/** How many lines of two neighbours cross when `a` is to the left of `b`. */
function crossingsOf(a, b) {
  let count = 0;
  for (const side of ['down', 'up']) {
    const right = endsOf(b, side);
    for (const [x] of endsOf(a, side)) for (const [y] of right) if (x > y + 0.5) count++;
  }
  return count;
}

function countAll(rows) {
  let count = 0;
  for (const row of rows) {
    const ties = row.flatMap((item) => item.up);
    const ends = ties.map((tie) => [tie.low.place + tie.lowAt, tie.high.place + tie.highAt]);
    for (let i = 0; i < ends.length; i++)
      for (let j = i + 1; j < ends.length; j++)
        if ((ends[i][0] - ends[j][0]) * (ends[i][1] - ends[j][1]) < -0.5) count++;
  }
  return count;
}

/** Everyone goes to the middle of those they are tied to on one side. Without any they stay. */
function sweep(row, side, leftOf) {
  const wanted = new Map(
    row.map((item) => {
      const ends = endsOf(item, side);
      const sum = ends.reduce((total, [there, here]) => total + there - here, 0);
      return [item, ends.length ? sum / ends.length : item.place];
    }),
  );
  row.sort((a, b) => wanted.get(a) - wanted.get(b));
  keepOrder(row, leftOf);
  spread(row);
}

function swapNeighbours(rows, leftOf) {
  for (let round = 0, isBetter = true; isBetter && round < SWEEPS; round++) {
    isBetter = false;
    for (const row of rows)
      for (let i = 0; i + 1 < row.length; i++) {
        const [a, b] = [row[i], row[i + 1]];
        if (leftOf.get(b)?.has(a) || crossingsOf(b, a) >= crossingsOf(a, b)) continue;
        [row[i], row[i + 1]] = [b, a];
        spread(row);
        isBetter = true;
      }
  }
}

/** The best order found with the items of `leftOf` in their places: { count, rows }. It starts from `start`, and among equally good orders the first one wins. */
function arrange(start, leftOf) {
  const rows = start.map((row) => [...row]);
  rows.forEach((row) => {
    keepOrder(row, leftOf);
    spread(row);
  });
  let best = null;
  const compare = () => {
    const count = countAll(rows);
    if (!best || count < best.count) best = { count, rows: rows.map((row) => [...row]) };
  };
  const restore = () =>
    rows.forEach((row, i) => {
      row.splice(0, row.length, ...best.rows[i]);
      spread(row);
    });
  swapNeighbours(rows, leftOf);
  compare();
  for (let i = 0; i < SWEEPS && best.count; i++) {
    if (i % 2) rows.forEach((row) => sweep(row, 'down', leftOf));
    else [...rows].reverse().forEach((row) => sweep(row, 'up', leftOf));
    compare();
  }
  restore();
  swapNeighbours(rows, leftOf);
  compare();
  return best;
}

/** Gives up the order of only those pairs that would bring a crossing back. */
function loosen(start, groups, firm) {
  let best = arrange(start, new Map());
  if (best.count >= firm.count) return firm;
  const pairs = groups.flatMap((group) => group.flatMap((b, i) => group.slice(0, i).map((a) => [a, b])));
  const isKept = ([a, b]) =>
    a.row !== b.row || best.rows.some((row) => row.includes(a) && row.indexOf(a) < row.indexOf(b));
  const kept = [];
  for (const pair of pairs) {
    if (!isKept(pair)) {
      const next = arrange(start, fixedOrder([...kept, pair]));
      if (next.count > best.count) continue;
      best = next;
    }
    kept.push(pair);
  }
  return best;
}

/**
 * Sorts the items in each of the `rows`, so that few lines cross. At the start every item has a `place`. `groups`: lists of items
 * that keep their order. With `isFirm` they always do, and otherwise unless fewer lines cross without it.
 */
export function orderRows(rows, groups = [], isFirm = true) {
  const start = rows.map((row) => row.sort(byPlace));
  const firm = arrange(start, fixedOrder(groups));
  const best = isFirm || !firm.count ? firm : loosen(start, groups, firm);
  rows.forEach((row, i) => {
    row.splice(0, row.length, ...best.rows[i]);
    spread(row);
  });
}
