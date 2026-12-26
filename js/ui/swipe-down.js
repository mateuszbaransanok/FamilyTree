const CLOSE_FROM = 110;
/** A quick flick is enough even when it is short: pixels per millisecond. */
const FLICK = 0.5;
const FLICK_FROM = 30;

const isScrolled = (target, el) => {
  for (let x = target; x && x !== el.parentElement; x = x.parentElement) if (x.scrollTop > 0) return true;
  return false;
};

/**
 * Pulling a panel down with a finger closes it. Its content still scrolls: the panel follows the finger only from the top
 * of the content, or from anywhere by the `handle`. `onClose` may refuse by leaving the panel open.
 */
export function closeBySwipe(el, { handle, isActive, onClose }) {
  let start = null;
  let pulled = 0;
  const moveTo = (transform) => {
    el.style.transform = transform;
  };

  el.addEventListener(
    'touchstart',
    ({ touches, target, timeStamp }) => {
      const canPull =
        touches.length === 1 && isActive() && (target.closest(handle) || !isScrolled(target, el));
      start = canPull ? { x: touches[0].clientX, y: touches[0].clientY, time: timeStamp } : null;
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
      el.classList.add('pulled');
      moveTo(`translateY(${pulled}px)`);
    },
    { passive: false },
  );
  const release = async ({ type, timeStamp }) => {
    if (!start || !pulled) return;
    const speed = pulled / (timeStamp - start.time || 1);
    const isClosing = type === 'touchend' && (pulled > CLOSE_FROM || (pulled > FLICK_FROM && speed > FLICK));
    start = null;
    el.classList.remove('pulled');
    if (isClosing) {
      moveTo('translateY(100%)');
      await Promise.allSettled(el.getAnimations().map((animation) => animation.finished));
      await onClose();
    }
    moveTo('');
  };
  el.addEventListener('touchend', release);
  el.addEventListener('touchcancel', release);
}
