// The lists of different values on the card: a note that some still wait, and opening one again.
import { tr } from '../i18n/i18n.js';
import { $, $$, html, put } from '../ui/dom.js';
import { icon } from '../ui/icons.js';

const isWaiting = (list) => !list.matches('.is-settled') && !list.closest('form [hidden]');

/** What is different: the files, two entries being joined, or the tree and what was typed while adding someone. */
function whatDiffers({ link, typed }) {
  if (link) return tr`The two entries of this person have different data.`;
  if (typed?.size) return tr`This person is already in the tree with other data.`;
  return tr`The files have different data about this person.`;
}

/** A note at the top of the card, as long as something waits for a choice. */
export function drawDifferences(el, draft) {
  const bar = $('[data-differences]', el);
  bar.hidden = !$$('.answers', el).some(isWaiting);
  put(
    bar,
    html`${icon('warn')}<span
        >${whatDiffers(draft)} Choose the correct values in the highlighted places.</span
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
