// Marking people on the timeline.
const HOLD = 450;

/** The list with one more person, or without them when they were already there. */
export const toggled = (ids, id) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);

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

/** The person whose card on the timeline this is, also when the click is beside the avatar. */
export const markableAt = (target) => target.closest('.card')?.querySelector('[data-mark]')?.dataset.mark;

/** A finger held on a card of the timeline marks that person. */
export function markByHolding(tree) {
  const onHold = (target) => {
    const id = markableAt(target);
    if (id) tree.mark(id);
    return !!id;
  };
  return followHolds(tree.el, { onHold, wasDragged: () => tree.view.wasDragged });
}
