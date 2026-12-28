// Card layout. The tree grows upwards: parents at the bottom, children above them.
// The leftmost person in a rectangle is the child of the couple below, with all partners to the right.
import { groupBy } from '../lib/collections.js';

export const TILE = 128;
export const PAD = 12;
export const H = 208;
export const FACE = 54; // height of the middle of the photo
const TREE_GAP = 96;
const GAP = 28;
const LEVEL_GAP = 84;
const TRUNK = 48;
const STACK_GAP = 44;
const STACK_FROM = 7;
const CORNER = 12;

/** Collapsing key: a person and the partner they have the child with. No partner when the other parent is unknown. */
export const foldKey = (ix, id, child) => `d:${id}|${ix.otherParent(id, child) ?? ''}`;

const cardWidth = (count) => count * TILE + 2 * PAD;

/** The middle of a person on a card, which may also have their partners. */
export const personX = ({ x, rows }, person) =>
  x + (rows.findIndex(({ id }) => id === person) + 0.5 - rows.length / 2) * TILE;

export function boundsOf(nodes) {
  return {
    x0: Math.min(...nodes.map((n) => n.x - n.cw / 2)),
    x1: Math.max(...nodes.map((n) => n.x + n.cw / 2)),
    y0: Math.min(...nodes.map((n) => n.y)),
    y1: Math.max(...nodes.map((n) => n.y + n.h)),
  };
}

// ---- Lines ----
function elbow(x0, y0, x1, y1, rise) {
  const dx = x1 - x0;
  if (Math.abs(dx) < 1) return `M${x0} ${y0}V${y1}`;
  const y = y1 + rise;
  const r = Math.min(CORNER, Math.abs(dx) / 2);
  const s = Math.sign(dx);
  return `M${x0} ${y0}V${y + r}Q${x0} ${y} ${x0 + s * r} ${y}H${x1 - s * r}Q${x1} ${y} ${x1} ${y - r}V${y1}`;
}

const branchFromTrunk = (x, y0, y, side) => {
  const r = 10;
  return `M${x} ${y0}V${y + r}Q${x} ${y} ${x + side * r} ${y}H${x + (side * TRUNK) / 2}`;
};

// ---- Sizes ----
/** A person's couples with their children. The line starts between the couple, or with several partners above the child's other parent. */
function foldsOf(ix, node, partners, children, isOpen) {
  const portOf = (index) => {
    if (index < 0) return node.own;
    return partners.length === 1 ? 0 : PAD + (index + 1.5) * TILE - node.cw / 2;
  };
  return [...groupBy(children, (child) => foldKey(ix, node.id, child))]
    .map(([key, kids]) => {
      const index = partners.findIndex((partner) => key === `d:${node.id}|${partner}`);
      const open = isOpen(key, node.depth);
      const hidden = open ? 0 : new Set(kids.flatMap((kid) => [kid, ...ix.descendants(kid)])).size;
      return { key, kids, open, mate: partners[index], port: portOf(index), hidden };
    })
    .sort((a, b) => a.port - b.port);
}

/** Very large sets of siblings with no open branches stand in two columns on both sides of the trunk. */
function measureStack(node) {
  const widest = (side) => Math.max(...node.kids.filter((_, i) => i % 2 === side).map((kid) => kid.cw));
  node.trunk = node.kids[0].port;
  const left = Math.max(widest(0) + TRUNK / 2, node.cw / 2 + node.trunk);
  const right = Math.max(widest(1) + TRUNK / 2, node.cw / 2 - node.trunk);
  node.w = left + right;
  node.c = left - node.trunk;
}

function measureRow(node) {
  const { kids } = node;
  let right = 0;
  node.at = kids.map((kid) => {
    const left = right;
    right += kid.w + GAP;
    return left;
  });
  const anchor = (i) => node.at[i] + kids[i].c + kids[i].own - kids[i].port;
  const center = (anchor(0) + anchor(kids.length - 1)) / 2;
  const from = Math.min(0, center - node.cw / 2);
  const to = Math.max(right - GAP, center + node.cw / 2);
  node.w = to - from;
  node.c = center - from;
  node.off = -from;
}

/** A person's card with partners and its subtree: `w` is the total width, `c` the middle of the card counted from the left. */
function measure(ix, id, depth, isOpen, uniqueKey, ancestors = new Set()) {
  const partners = ix.partners(id);
  const cw = cardWidth(partners.length + 1);
  const node = {
    key: uniqueKey(depth ? `d:${id}` : `f:${id}`),
    id,
    depth,
    kids: [],
    h: H,
    cw,
    w: cw,
    c: cw / 2,
    own: PAD + TILE / 2 - cw / 2,
    rows: [{ id }, ...partners.map((partner) => ({ id: partner, mate: true }))],
  };
  const children = ix.children(id).filter((child) => !ancestors.has(child));
  node.folds = foldsOf(ix, node, partners, children, isOpen);
  node.open = node.folds.some((fold) => fold.open);
  if (!node.open) return node;

  const trail = new Set(ancestors).add(id);
  node.kids = node.folds.flatMap(({ open, kids, port }, i) => {
    if (!open) return [];
    const rise = 32 + Math.min(3, i) * 9; // a separate line height for each couple
    return kids.map((kid) => ({ ...measure(ix, kid, depth + 1, isOpen, uniqueKey, trail), port, rise }));
  });
  node.stack =
    node.folds.length === 1 && node.kids.length >= STACK_FROM && node.kids.every((kid) => !kid.open);
  if (node.stack) measureStack(node);
  else measureRow(node);
  return node;
}

// ---- Positions ----
function place(node, left, top, tree, out) {
  Object.assign(node, { tree, x: left + node.c, y: top });
  out.nodes.push(node);
  node.kids.forEach((kid, i) => {
    const kidTop = top - LEVEL_GAP - H;
    if (node.stack) {
      const side = i % 2 ? 1 : -1;
      const trunk = node.x + node.trunk;
      const y = kidTop - Math.floor(i / 2) * (H + STACK_GAP);
      Object.assign(kid, { tree, x: trunk + side * (TRUNK / 2 + kid.cw / 2), y });
      out.nodes.push(kid);
      out.links.push({ d: branchFromTrunk(trunk, top, y + FACE, side) });
    } else {
      place(kid, left + node.off + node.at[i], kidTop, tree, out);
      out.links.push({ d: elbow(node.x + kid.port, top, kid.x + kid.own, kidTop + H, kid.rise) });
    }
  });
}

/** Greyed-out parents of the only root, used to go further back. */
function placeParents(root, parents, out) {
  const card = {
    key: `p:${root.id}`,
    id: parents[0],
    ghost: true,
    depth: -1,
    kids: [],
    folds: [],
    h: H,
    cw: cardWidth(parents.length),
    x: root.x + root.own,
    y: H + LEVEL_GAP,
    rows: parents.map((id) => ({ id })),
  };
  out.nodes.push(card);
  out.links.push({ ghost: true, d: `M${card.x} ${card.y}V${H}` });
}

/** `roots`: one root, or several with trees side by side, all standing on the same line. */
export function layout(ix, roots, isOpen) {
  const ids = [roots].flat();
  const used = new Map();
  const uniqueKey = (key) => {
    const count = (used.get(key) || 0) + 1;
    used.set(key, count);
    return count > 1 ? `${key}#${count}` : key;
  };
  const out = { nodes: [], links: [] };
  const trees = ids.map((id) => measure(ix, id, 0, isOpen, uniqueKey));
  let left = trees.length ? -trees[0].c : 0;
  trees.forEach((tree, i) => {
    place(tree, left, 0, i, out);
    left += tree.w + TREE_GAP;
  });
  const parents = ids.length === 1 ? ix.parents(ids[0]) : [];
  if (parents.length) placeParents(trees[0], parents, out);
  return { ...out, bounds: boundsOf(out.nodes) };
}
