// Horizontal lines behind the timeline and their years in front of it, always at the edge of the window.
import { $, html, put } from '../ui/dom.js';
import { heightOfYear } from './timeline.js';

const STEPS = [5, 10, 20, 50, 100];
const MIN_DISTANCE = 56;

/** `el` holds .year-lines and .year-labels. Without `years` both stay empty. */
export function drawYears(el, years, { y, scale }) {
  const show = (lines, labels) => {
    put($('.year-lines', el), lines);
    put($('.year-labels', el), labels);
  };
  if (!years) {
    show('', '');
    return;
  }
  const perYear = Math.abs(heightOfYear(1)) * scale;
  const step = STEPS.find((n) => n * perYear >= MIN_DISTANCE) || STEPS.at(-1);
  const shown = [];
  for (let year = Math.floor(years.from / step) * step; year <= years.to + step; year += step)
    shown.push({ year, top: heightOfYear(year) * scale + y });
  show(
    shown.map(({ top }) => html`<i style="top:${top}px"></i>`),
    shown.map(({ year, top }) => html`<span style="top:${top}px">${year}</span>`),
  );
}
