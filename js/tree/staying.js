// When the chart is drawn again, everyone may get a new place, e.g. on the timeline with more room for a year. Someone has to stay in the
// same place on screen, or else the whole chart jumps away.
import { hasPerson, personX } from './layout.js';
import { nearestCards } from './saved-view.js';

function placeIn({ nodes }, id) {
  const node = nodes.find(hasPerson(id));
  return node && { x: personX(node, id), y: node.y };
}

/**
 * Call it before the change. Returns a function that tells how far the chart has to move after it, or null when nobody is left.
 * The `anchor` stays when they are in both layouts, and otherwise whoever is the nearest to the middle of the screen. A chart fitted to
 * the window needs only the anchor.
 */
export function holdPlace(tree, anchor) {
  const { layout: before, view } = tree;
  if (!before) return () => null;
  const near = view.fitted ? [] : nearestCards(tree).map(({ rows: [{ id }] }) => id);
  return () => {
    for (const id of [anchor, ...near]) {
      const [from, to] = [placeIn(before, id), placeIn(tree.layout, id)];
      if (from && to) return { dx: (from.x - to.x) * view.scale, dy: (from.y - to.y) * view.scale };
    }
    return null;
  };
}
