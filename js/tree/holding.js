export const HOLD = 500;
const STILL = 10; // pixels a finger may slip and still tap

/**
 * Holding a finger or the button of the mouse still, which stands for a click with Ctrl or Cmd. `onHold` gets the touched element.
 * While one finger stays still, a short tap of another one does the same, so that several people can be marked one after another: `onTap` gets the tapped element.
 * Returns whether the last touch was such a hold, because the browser may report a click after it.
 */
export function followHolding(el, { isMoved, onHold, onTap }) {
  let timer = null;
  let wasHeld = false;
  let anchor = null; // the first finger, which stays on the screen
  const taps = new Map(); // the other fingers: where and when they touched
  const stop = () => clearTimeout(timer);
  el.addEventListener(
    'pointerdown',
    ({ button, isPrimary, target, pointerId, clientX, clientY, timeStamp }) => {
      stop();
      wasHeld = false;
      if (button) return;
      if (!isPrimary) {
        // A second finger: it may tap, or zoom together with the first one.
        if (anchor !== null && !isMoved())
          taps.set(pointerId, { target, x: clientX, y: clientY, time: timeStamp });
        return;
      }
      anchor = pointerId;
      timer = setTimeout(() => {
        if (isMoved()) return;
        wasHeld = true;
        onHold(target);
      }, HOLD);
    },
  );
  const release = ({ type, pointerId, clientX, clientY, timeStamp }) => {
    stop();
    const tap = taps.get(pointerId);
    taps.delete(pointerId);
    if (pointerId === anchor) anchor = null;
    const isTap =
      tap &&
      type === 'pointerup' &&
      !isMoved() &&
      Math.hypot(clientX - tap.x, clientY - tap.y) < STILL &&
      timeStamp - tap.time < HOLD;
    if (isTap) onTap?.(tap.target);
  };
  for (const type of ['pointerup', 'pointercancel']) addEventListener(type, release);
  // The menu of the browser would open on some phones.
  el.addEventListener('contextmenu', (event) => event.pointerType !== 'mouse' && event.preventDefault());
  return () => wasHeld;
}
