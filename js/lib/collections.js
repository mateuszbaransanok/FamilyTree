export function groupBy(list, keyOf) {
  const groups = new Map();
  for (const item of list) {
    const key = keyOf(item);
    if (groups.has(key)) groups.get(key).push(item);
    else groups.set(key, [item]);
  }
  return groups;
}

export const unique = (list) => [...new Set(list)];

export const sum = (numbers) => numbers.reduce((total, x) => total + x, 0);
