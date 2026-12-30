// The generations a filter leaves: a slider with two handles, the oldest and the youngest one.
import { tr } from '../i18n/i18n.js';
import { $, $$, html } from '../ui/dom.js';
import { rangeOf } from '../tree/generations.js';

const spanOf = (from, to) => (from === to ? `${from}` : `${from}–${to}`);
/** `scale`: from generationScale(). */
export const isWhole = ({ numbers, from, to }) => from === 0 && to === numbers.length - 1;
export const numbersShown = ({ numbers, from, to }) => spanOf(numbers[from], numbers[to]);

export const generationSlider = () =>
  html`<span class="about-range">Generations <output></output></span>
    <div class="slider">
      <input type="range" data-end="from" min="0" step="1" aria-label="The oldest generation shown" />
      <input type="range" data-end="to" min="0" step="1" aria-label="The youngest generation shown" />
    </div>`;

/**
 * `scaleNow` gives the present scale, and `onRange` gets a new range: `isLive` during the move, otherwise once the handle is let go.
 * Returns a function that draws the scale again.
 */
export function connectSlider(root, { scaleNow, onRange, isLive = false }) {
  const slider = $('.slider', root);
  let scale = null;

  const drawScale = () => {
    const { numbers, total, from, to } = scale;
    const last = numbers.length - 1;
    for (const input of $$('input', slider)) {
      const i = scale[input.dataset.end];
      input.max = last;
      input.value = i;
      input.setAttribute('aria-valuetext', tr`Generation ${numbers[i]}`);
    }
    slider.hidden = !last; // with one generation there is nothing to choose, and two handles at the start would look broken
    slider.title = scale.kept ? tr`Generations of the chosen people cannot be hidden` : '';
    slider.style.setProperty('--from', last ? from / last : 0);
    slider.style.setProperty('--to', last ? to / last : 1);
    slider.classList.toggle('at-end', from === last); // otherwise the handle on top could not move either way
    $('.about-range output', root).textContent = tr`${numbersShown(scale)} of ${total}`;
  };
  const draw = () => {
    scale = scaleNow();
    drawScale();
  };
  /** A handle stops at the other one, and at the generations of the chosen people. */
  const move = (end, i) => {
    const { from, to } = scale.kept ?? { from: scale.to, to: scale.from };
    scale = { ...scale, [end]: end === 'from' ? Math.min(i, from) : Math.max(i, to) };
    drawScale();
  };
  const finish = () => {
    const now = scaleNow();
    if (now.from === scale.from && now.to === scale.to) return;
    onRange(rangeOf(scale.levels, scale.from, scale.to));
    draw();
  };

  slider.addEventListener('input', ({ target }) => {
    move(target.dataset.end, +target.value);
    if (isLive) finish();
  });
  slider.addEventListener('change', finish);
  // A click between the handles moves the nearer one.
  slider.addEventListener('click', ({ target, clientX }) => {
    const last = scale.numbers.length - 1;
    if (target !== slider || !last) return;
    const { left, width } = slider.getBoundingClientRect();
    const half = $('input', slider).offsetHeight / 2; // a handle is a circle, and its middle does not reach the edge
    const place = Math.round(((clientX - left - half) / (width - 2 * half)) * last);
    const i = Math.min(last, Math.max(0, place));
    move(2 * i < scale.from + scale.to ? 'from' : 'to', i);
    finish();
  });
  return draw;
}
