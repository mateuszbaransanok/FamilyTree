/**
 * Follows one finger moving down on `el`. `canPull(target)` decides at the first touch, `onMove` gets the distance in pixels,
 * `onEnd` the distance and the speed in pixels per millisecond, both 0 when the system interrupted the gesture.
 */
export function followPull(el, { canPull, onMove, onEnd }) {
  let start = null;
  let pulled = 0;

  el.addEventListener(
    'touchstart',
    ({ touches, target, timeStamp }) => {
      const [{ clientX: x, clientY: y }] = touches;
      start = touches.length === 1 && canPull(target) ? { x, y, time: timeStamp } : null;
      pulled = 0;
    },
    { passive: true },
  );
  el.addEventListener(
    'touchmove',
    (event) => {
      if (!start) return;
      const down = event.touches[0].clientY - start.y;
      const aside = Math.abs(event.touches[0].clientX - start.x);
      if (!pulled && (down < 0 || aside > down)) {
        start = null; // scrolling the content or moving aside
        return;
      }
      if (event.cancelable) event.preventDefault();
      pulled = Math.max(1, down);
      onMove(pulled);
    },
    { passive: false },
  );
  const release = ({ type, timeStamp }) => {
    if (!start || !pulled) return;
    const speed = pulled / (timeStamp - start.time || 1);
    start = null;
    if (type === 'touchend') onEnd(pulled, speed);
    else onEnd(0, 0);
  };
  el.addEventListener('touchend', release);
  el.addEventListener('touchcancel', release);
}
