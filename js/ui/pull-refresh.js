import { followPull } from './pull-down.js';
import { $, html } from './dom.js';
import { icon } from './icons.js';

const REFRESH_FROM = 80;
const FARTHEST = 110;

export const refreshMark = () => html`<i class="refresh-mark" hidden>${icon('refresh')}</i>`;

/**
 * Pulling the bar down refreshes the page. Browsers have this built in, but only for pages that scroll, and the tree does not.
 * The bar holds a `refreshMark`. `onRefresh` settles only when the page stays after all.
 */
export function refreshByPull(bar, onRefresh) {
  const mark = $('.refresh-mark', bar);
  const show = (pulled) => {
    const distance = Math.min(pulled, FARTHEST);
    mark.hidden = !pulled;
    mark.classList.toggle('ready', pulled >= REFRESH_FROM);
    mark.style.transform = `translateY(${distance / 2}px) rotate(${distance * 3}deg)`;
  };
  followPull(bar, {
    canPull: (target) => !target.closest('.dropdown, :popover-open'),
    onMove: show,
    onEnd: async (pulled) => {
      if (pulled >= REFRESH_FROM) {
        mark.classList.add('working');
        await onRefresh();
        mark.classList.remove('working');
      }
      show(0);
    },
  });
}
