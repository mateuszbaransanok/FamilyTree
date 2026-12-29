// Where the cards of each row stand: in the order they already have, as close as possible to parents and children.
const ROUNDS = 80;
const LINE_GAP = 20;

/** The place where the lines of an item would be the straightest, and how much it matters. */
function wantedOf(item) {
  let [sum, weight] = [0, 0];
  const pull = (place, strength) => {
    sum += place * strength;
    weight += strength;
  };
  for (const { low, lowAt, highAt } of item.down) pull(low.x + lowAt - highAt, low.isLine ? 4 : 1);
  for (const { high, highAt, lowAt } of item.up)
    pull(high.x + highAt - lowAt, high.isLine ? 4 : 1 / item.up.length);
  return weight ? { place: sum / weight, weight } : { place: item.x, weight: 0.01 };
}

/** The places closest to the wanted ones which keep the order and the distances. */
function settle(row, spaceOf) {
  let edge = 0;
  const groups = [];
  row.forEach((item, i) => {
    if (i) edge += spaceOf(row[i - 1], item);
    item.edge = edge;
    const { place, weight } = wantedOf(item);
    let group = { items: [item], weight, place: place - edge };
    // Those who would stand on each other share the difference.
    while (groups.length && groups.at(-1).place > group.place) {
      const before = groups.pop();
      const both = before.weight + group.weight;
      group = {
        items: [...before.items, ...group.items],
        weight: both,
        place: (before.place * before.weight + group.place * group.weight) / both,
      };
    }
    groups.push(group);
  });
  for (const { items, place } of groups) for (const item of items) item.x = place + item.edge;
}

/** Gives an `x` to every item. `gap`: between the cards. */
export function placeRows(rows, gap) {
  const spaceOf = (a, b) => (a.cw + b.cw) / 2 + (a.isLine || b.isLine ? LINE_GAP : gap);
  for (const row of rows) {
    let edge = 0;
    row.forEach((item, i) => {
      if (i) edge += spaceOf(row[i - 1], item);
      item.x = edge;
    });
    row.forEach((item) => (item.x -= edge / 2));
  }
  for (let round = 0; round < ROUNDS; round++) {
    rows.forEach((row) => settle(row, spaceOf));
    [...rows].reverse().forEach((row) => settle(row, spaceOf));
  }
}
