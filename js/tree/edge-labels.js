// Horizontal lines behind the chart that tell its heights: years on the timeline, and the numbers of the generations in “Generations”.
// Their labels are in front of it, always at the edge of the window.
import { $, html, put } from '../ui/dom.js';
import { heightOfYear } from './timeline.js';

const STEPS = [5, 10, 20, 50, 100];
const MIN_DISTANCE = 56;

/** As many years as there is room for. */
function yearLines(years, scale) {
  const perYear = years.room * scale;
  const step = STEPS.find((n) => n * perYear >= MIN_DISTANCE) || STEPS.at(-1);
  const lines = [];
  for (let year = Math.floor(years.from / step) * step; year <= years.to + step; year += step)
    lines.push({ label: year, height: heightOfYear(year, years) });
  return lines;
}

/** `el` holds .edge-lines and .edge-labels. For a layout with neither `years` nor `generations` both stay empty. */
export function drawEdgeLabels(el, { years, generations = [] } = {}, { y, scale }) {
  const lines = years
    ? yearLines(years, scale)
    : generations.map(({ number, middle }) => ({ label: number, height: middle }));
  const shown = lines.map(({ label, height }) => ({ label, top: height * scale + y }));
  put(
    $('.edge-lines', el),
    shown.map(({ top }) => html`<i style="top:${top}px"></i>`),
  );
  put(
    $('.edge-labels', el),
    shown.map(({ label, top }) => html`<span style="top:${top}px">${label}</span>`),
  );
}
