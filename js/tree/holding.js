export const HOLD = 500;

/**
 * Holding a finger still, which on a phone stands for a click with Ctrl or Cmd. `onHold` gets the touched element.
 * Returns whether the last touch was such a hold, because the browser may report a click after it.
 */
export function followHolding(el, { isMoved, onHold }) {
  let timer = null;
  let wasHeld = false;
  const stop = () => clearTimeout(timer);
  el.addEventListener('pointerdown', ({ pointerType, isPrimary, target }) => {
    stop();
    wasHeld = false;
    if (pointerType === 'mouse' || !isPrimary) return; // a second finger zooms
    timer = setTimeout(() => {
      if (isMoved()) return;
      wasHeld = true;
      onHold(target);
    }, HOLD);
  });
  for (const type of ['pointerup', 'pointercancel']) addEventListener(type, stop);
  // The menu of the browser would open on some phones.
  el.addEventListener('contextmenu', (event) => event.pointerType !== 'mouse' && event.preventDefault());
  return () => wasHeld;
}
