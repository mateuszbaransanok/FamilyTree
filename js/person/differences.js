// The lists of different values on the card: a note that some still wait, and opening one again.
import { $, $$, html, put } from '../ui/dom.js';
import { icon } from '../ui/icons.js';

const isWaiting = (list) => !list.matches('.is-settled') && !list.closest('form [hidden]');

/** A note at the top of the card, as long as something waits for a choice. */
export function drawDifferences(el) {
  const bar = $('[data-differences]', el);
  bar.hidden = !$$('.answers', el).some(isWaiting);
  put(
    bar,
    html`${icon('warn')}<span
        >There are different data about this person. Choose the correct values in the highlighted
        places.</span
      >`,
  );
}

export const openAgain = (button) => {
  const list = button.closest('.answers');
  list.classList.add('is-open');
  ($('[aria-pressed="true"]', list) ?? $('.answer', list)).focus({
    preventScroll: true,
    focusVisible: false,
  });
};
