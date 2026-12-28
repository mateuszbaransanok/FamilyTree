// Bars that give up their labels when the window is too narrow.
import { $$ } from './dom.js';

function hasRoom(bar) {
  const { right } = bar.getBoundingClientRect();
  const limit = right - parseFloat(getComputedStyle(bar).paddingRight);
  return $$(':scope > *', bar).every((el) => el.getBoundingClientRect().right <= limit + 1);
}

/** Puts in `data-fit` the first of the `modes` in which everything fits, or the last one. CSS does the rest. Returns what to run after the bar changes. */
export function fitBar(bar, modes, onChange = () => {}) {
  const fit = () => {
    const before = bar.dataset.fit;
    for (const mode of modes) {
      bar.dataset.fit = mode;
      if (hasRoom(bar)) break;
    }
    if (bar.dataset.fit !== before) onChange();
  };
  new ResizeObserver(fit).observe(bar);
  fit();
  document.fonts.addEventListener('loadingdone', () => bar.isConnected && fit()); // the right font has other widths
  return fit;
}
