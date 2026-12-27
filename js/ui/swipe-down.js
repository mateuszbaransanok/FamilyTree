import { followPull } from './pull-down.js';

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
  const moveTo = (transform) => {
    el.style.transform = transform;
  };
  followPull(el, {
    canPull: (target) => isActive() && (target.closest(handle) || !isScrolled(target, el)),
    onMove: (pulled) => {
      el.classList.add('pulled');
      moveTo(`translateY(${pulled}px)`);
    },
    onEnd: async (pulled, speed) => {
      el.classList.remove('pulled');
      if (pulled > CLOSE_FROM || (pulled > FLICK_FROM && speed > FLICK)) {
        moveTo('translateY(100%)');
        await Promise.allSettled(el.getAnimations().map((animation) => animation.finished));
        await onClose();
      }
      moveTo('');
    },
  });
}
