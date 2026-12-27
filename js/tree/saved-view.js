// What the tree looks like, so that it can be drawn the same way after the page is refreshed.

/** The card nearest to the middle of the screen holds the position, because the others may move when the data change. */
function anchorOf({ layout, view }) {
  const { w, h } = view.size();
  const x = (w / 2 - view.x) / view.scale;
  const y = (h / 2 - view.y) / view.scale;
  const distance = (node) => Math.hypot(node.x - x, node.y - y);
  const nearest = layout.nodes.reduce((a, b) => (distance(b) < distance(a) ? b : a));
  return { key: nearest.key, dx: x - nearest.x, dy: y - nearest.y };
}

export const viewOf = (tree) => ({
  mode: tree.mode,
  focus: tree.focus,
  single: tree.single,
  open: [...tree.open],
  range: tree.range,
  lines: tree.lines,
  group: tree.group,
  scale: tree.view.scale,
  anchor: tree.view.fitted ? null : anchorOf(tree),
});

/** The view fits itself to the window when it did so before, or when the card holding the position is gone. */
export function drawSavedView(tree, { mode, focus, single, open, range, lines, group, scale, anchor }) {
  const isKnown = (id) => tree.ix.byId.has(id);
  Object.assign(tree, {
    mode,
    single,
    focus: isKnown(focus) ? focus : null,
    open: new Map(open),
    range: { from: range.from ?? -Infinity, to: range.to ?? Infinity }, // JSON has no infinity
    lines: lines.filter(isKnown),
    group: group.filter(isKnown),
  });
  tree.el.classList.toggle('timeline', tree.isTimeline);
  tree.arrange();
  if (!tree.isTimeline && tree.hasTooManyCards()) tree.open.clear();
  tree.render();
  const node = anchor && tree.layout.nodes.find(({ key }) => key === anchor.key);
  if (node) tree.view.place(node.x + anchor.dx, node.y + anchor.dy, scale);
  else tree.fit(tree.minFit());
}
