import { groupBy } from '../lib/collections.js';
import { TREE_GAP, boundsOf, foldKey } from './layout.js';

/** As many cards as a browser, also on a phone, can draw and move smoothly. */
export const MAX_CARDS = 400;

// ---- Order of families ----
/** Person → family number. Families are groups with no ties between them. The one with `home` comes first. */
function familiesOf(ix, home) {
  const familyOf = new Map();
  const sizes = [];
  for (const id of [home, ...ix.byId.keys()]) {
    if (!ix.byId.has(id) || familyOf.has(id)) continue;
    const members = new Set([id]);
    for (const x of members)
      for (const y of [...ix.parents(x), ...ix.partners(x), ...ix.children(x)]) members.add(y);
    members.forEach((x) => familyOf.set(x, sizes.length));
    sizes.push(members.size);
  }
  return { familyOf, sizes };
}

function compareRanks(a, b) {
  const i = a.findIndex((value, k) => value !== b[k]);
  return i < 0 ? 0 : a[i] - b[i];
}

/** My family, then from the largest, and within a family my ancestors and people with the most descendants first. */
function startOrder(ix, home) {
  const { familyOf, sizes } = familiesOf(ix, home);
  const mine = new Set(ix.byId.has(home) ? [home, ...ix.ancestors(home)] : []);
  const rankOf = (id) => {
    const family = familyOf.get(id);
    return [
      family ? 1 : 0,
      -sizes[family],
      family,
      ix.parents(id).length ? 1 : 0,
      mine.has(id) ? 0 : 1,
      -ix.descendants(id).size,
    ];
  };
  const ranks = new Map([...ix.byId.keys()].map((id) => [id, rankOf(id)]));
  return [...ranks.keys()].sort((a, b) => compareRanks(ranks.get(a), ranks.get(b)));
}

function oldestAncestor(ix, id) {
  const line = new Set([id]);
  for (const x of line) {
    const [parent] = ix.parents(x);
    if (parent) line.add(parent);
  }
  return [...line].at(-1);
}

/**
 * Whom to start with and what to collapse. `roots`: roots from the left, `shut`: collapsed couples.
 * Children are drawn once: when a marriage joins two families, the couple has a plus in the other one. The card limit hides the youngest generations.
 */
export function plan(ix, focus, home, max = MAX_CARDS) {
  const drawn = new Set();
  const visible = new Set();
  const shut = new Set();
  const depthOf = new Map();
  const cardCounts = [];
  const roots = [];

  const walk = (id, depth) => {
    cardCounts[depth] = (cardCounts[depth] || 0) + 1;
    if (drawn.has(id)) return;
    drawn.add(id);
    [id, ...ix.partners(id)].forEach((x) => visible.add(x));
    for (const [key, kids] of groupBy(ix.children(id), (kid) => foldKey(ix, id, kid))) {
      if (kids.every((kid) => drawn.has(kid))) shut.add(key);
      else {
        depthOf.set(key, depth);
        kids.forEach((kid) => walk(kid, depth + 1));
      }
    }
  };
  const start = (id) => {
    roots.push(id);
    walk(id, 0);
  };

  if (focus) start(focus);
  else
    for (const id of startOrder(ix, home)) {
      if (visible.has(id) || roots.length >= max) continue;
      start(oldestAncestor(ix, id));
      if (!visible.has(id)) start(id);
    }

  let sum = 0;
  const firstHidden = cardCounts.findIndex((count) => {
    sum += count;
    return sum > max;
  });
  if (firstHidden >= 0) for (const [key, depth] of depthOf) if (depth >= firstHidden - 1) shut.add(key);
  return { roots, shut };
}

// ---- Rows ----
function wrap(trees, maxWidth) {
  const cut = new Set();
  let rowWidth = 0;
  let rowHeight = 0;
  let width = 0;
  let height = 0;
  trees.forEach((tree, i) => {
    if (i && rowWidth + tree.width > maxWidth) {
      cut.add(i);
      height += rowHeight + TREE_GAP;
      rowWidth = 0;
      rowHeight = 0;
    }
    rowWidth += tree.width;
    rowHeight = Math.max(rowHeight, tree.height);
    width = Math.max(width, rowWidth);
  });
  return { cut, width: width - TREE_GAP, height: height + rowHeight };
}

/** Which trees should start a new row, so that everything is as large as possible in a window of these proportions. */
export function rows({ nodes }, aspect) {
  const withTree = nodes.filter((n) => n.tree !== undefined);
  const trees = [...groupBy(withTree, (n) => n.tree).values()].map((list) => {
    const { x0, x1, y0, y1 } = boundsOf(list);
    return { width: x1 - x0 + TREE_GAP, height: y1 - y0 };
  });
  let best = new Set();
  let smallest = Infinity;
  let maxWidth = 0;
  for (const { width: treeWidth } of trees) {
    maxWidth += treeWidth;
    const { cut, width, height } = wrap(trees, maxWidth);
    const size = Math.max(width / aspect, height);
    if (size < smallest) {
      smallest = size;
      best = cut;
    }
  }
  return best;
}
