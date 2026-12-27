// Selecting several people on the timeline.
const HOLD = 450;

/** The selected people with one more, or without them when they were already selected, unless `isKept`. */
export function groupWith({ group, selected, single, lines }, id, isKept) {
  const shownLines = single ? lines : [];
  const now = [group, [selected].filter(Boolean), shownLines].find((ids) => ids.length) || [];
  const others = now.filter((x) => x !== id);
  return others.length < now.length && !isKept ? others : [...others, id];
}

/** A finger held still on something. `onHold` returns true when it used the hold, and then lifting the finger does nothing more. */
function followHolds(el, { onHold, wasDragged }) {
  const state = { wasHeld: false };
  let isTouch = false;
  let timer = null;
  const stop = () => clearTimeout(timer);
  el.addEventListener('pointerdown', ({ pointerType, isPrimary, target }) => {
    stop();
    state.wasHeld = false;
    isTouch = pointerType !== 'mouse';
    if (!isTouch || !isPrimary) return;
    timer = setTimeout(() => {
      if (!wasDragged()) state.wasHeld = onHold(target);
    }, HOLD);
  });
  addEventListener('pointerup', stop);
  addEventListener('pointercancel', stop);
  // The menu of the browser would take the finger over.
  el.addEventListener('contextmenu', (event) => isTouch && event.preventDefault());
  return state;
}

/** A finger held on an avatar of the timeline starts selecting. The next people need only a tap. */
export function pickByHolding(tree) {
  const onHold = (target) => {
    const face = target.closest('[data-person]');
    if (!tree.isTimeline || !face || face.closest('.ghost')) return false;
    const isUsed = tree.onGroup(face.dataset.person, { isHeld: true });
    if (isUsed) tree.presses.cancel();
    return isUsed;
  };
  return followHolds(tree.el, { onHold, wasDragged: () => tree.view.wasDragged });
}
