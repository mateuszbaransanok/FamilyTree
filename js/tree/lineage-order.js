// Who stands next to whom in each row, so that as few lines as possible cross.
// A `tie` joins two items of neighbouring rows: { low, high, lowAt, highAt }, with places counted from the middle of each.
const SWEEPS = 24;
const GAP = 30;

const byPlace = (a, b) => a.place - b.place;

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
function sweep(row, side) {
  const wanted = new Map(
    row.map((item) => {
      const ends = endsOf(item, side);
      const sum = ends.reduce((total, [there, here]) => total + there - here, 0);
      return [item, ends.length ? sum / ends.length : item.place];
    }),
  );
  row.sort((a, b) => wanted.get(a) - wanted.get(b));
  spread(row);
}

function swapNeighbours(rows) {
  for (let round = 0, isBetter = true; isBetter && round < SWEEPS; round++) {
    isBetter = false;
    for (const row of rows)
      for (let i = 0; i + 1 < row.length; i++) {
        const [a, b] = [row[i], row[i + 1]];
        if (crossingsOf(b, a) >= crossingsOf(a, b)) continue;
        [row[i], row[i + 1]] = [b, a];
        spread(row);
        isBetter = true;
      }
  }
}

/** Sorts the items in each of the `rows`. At the start every item has a `place`, and among equally good orders the first one wins. */
export function orderRows(rows) {
  rows.forEach((row) => spread(row.sort(byPlace)));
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
  swapNeighbours(rows);
  compare();
  for (let i = 0; i < SWEEPS && best.count; i++) {
    if (i % 2) rows.forEach((row) => sweep(row, 'down'));
    else [...rows].reverse().forEach((row) => sweep(row, 'up'));
    compare();
  }
  restore();
  swapNeighbours(rows);
  compare();
  restore();
}
