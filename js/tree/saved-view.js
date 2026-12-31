// What the tree looks like, so that it can be drawn the same way after the page is refreshed.

/** The place of the chart in the middle of the screen. */
function middleOf(view) {
  const { w, h } = view.size();
  return { x: (w / 2 - view.x) / view.scale, y: (h / 2 - view.y) / view.scale };
}

/** The cards from the one nearest to the middle of the screen. */
export function nearestCards({ layout, view }) {
  const { x, y } = middleOf(view);
  const distance = (node) => Math.hypot(node.x - x, node.y - y);
  return [...layout.nodes].sort((a, b) => distance(a) - distance(b));
}

/** The card nearest to the middle of the screen holds the position, because the others may move when the data change. */
function anchorOf(tree) {
  const { x, y } = middleOf(tree.view);
  const [nearest] = nearestCards(tree);
  return { key: nearest.key, dx: x - nearest.x, dy: y - nearest.y };
}

export const viewOf = (tree) => ({
  mode: tree.mode,
  scope: tree.scope,
  range: tree.range,
  group: tree.group,
  scale: tree.view.scale,
  anchor: tree.view.fitted ? null : anchorOf(tree),
});

/** The view fits itself to the window when it did so before, or when the card holding the position is gone. */
export function drawSavedView(tree, { mode, scope, range, group, scale, anchor }) {
  const isKnown = (id) => tree.ix.byId.has(id);
  tree.showMode(mode);
  tree.drawnFilter = null; // what follows draws everything
  Object.assign(tree, {
    scope: scope || null,
    range: { from: range.from ?? -Infinity, to: range.to ?? Infinity }, // JSON has no infinity
  });
  tree.setGroup(group.filter(isKnown));
  tree.render();
  const node = anchor && tree.layout.nodes.find(({ key }) => key === anchor.key);
  if (node) tree.view.place(node.x + anchor.dx, node.y + anchor.dy, scale);
  else tree.fit();
}
