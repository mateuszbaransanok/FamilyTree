// The charts of the statistics, all in one colour. Each bar is a button that lists its people.
// `rows`: { name, entries, label }, where `label` is a shorter name. The number of a row goes to data-row, where stats-dialog.js reads it.
import { number } from '../i18n/years.js';
import { tr } from '../i18n/i18n.js';
import { html } from '../ui/dom.js';
import { mean, summary } from './measures.js';

const percent = (value, whole) => `${whole ? Math.round((value / whole) * 1000) / 10 : 0}%`;

const LOW = 0.15; // a bar too low for a number inside

/** Upright bars, for ranges and for time. */
export function columns(rows) {
  const most = Math.max(...rows.map(({ entries }) => entries.length));
  const bar = ({ length }) =>
    html`<i class="${length / most < LOW && 'low'}" style="height:${percent(length, most)}"
      ><b>${length}</b></i
    >`;
  return html`<ol class="columns">
    ${rows.map(
      ({ name, label = name, entries }, i) =>
        html`<li>
          <button
            type="button"
            data-row="${i}"
            aria-label="${tr`${name}: ${entries.length}`}"
            ${!entries.length && html`disabled`}
          >
            ${entries.length ? bar(entries) : html`<i></i>`}<span>${label}</span>
          </button>
        </li>`,
    )}
  </ol>`;
}

/**
 * Values written below upright bars, each under its place: the lowest on the left, the highest on the right.
 * `bins`: from ranges(). `average`, `least`, `most`: what to write there.
 */
export function valuesBelow(entries, bins, { average, least, most }) {
  const [from, to] = [bins[0].from, bins.at(-1).to + 1];
  // A whole number stands in the middle of its place: 7 in the middle of the bar "7".
  const at = (mean(entries.map(({ value }) => value)) + 0.5 - from) / (to - from);
  return html`<div class="values-below">
    ${least}<span class="average" style="--at:${percent(at, 1)}">${average}</span>${most}
  </div>`;
}

/** Lying bars, for names that need room. */
export function rowBars(rows) {
  const most = Math.max(...rows.map(({ entries }) => entries.length));
  return html`<ol class="row-bars">
    ${rows.map(
      ({ name, entries }, i) =>
        html`<li>
          <button type="button" data-row="${i}">
            <span>${name}</span><i style="--size:${percent(entries.length, most)}"></i
            ><b>${entries.length}</b>
          </button>
        </li>`,
    )}
  </ol>`;
}

/** From the lowest to the highest value, with a dot at the average. `at(value)`: how far from the left it is, 0 to 1. */
const track = ({ least, most, average }, at) =>
  html`<i class="track"
    ><i style="left:${percent(at(least), 1)};width:${percent(at(most) - at(least), 1)}"></i
    ><i class="dot" style="left:${percent(at(average), 1)}"></i
  ></i>`;

/** One track for each group, all on the same scale. */
export function comparison(rows) {
  const all = rows.map(({ name, entries }) => ({ name, ...summary(entries) }));
  const [from, to] = [Math.min(0, ...all.map((x) => x.least)), Math.max(...all.map((x) => x.most))];
  const at = (value) => (value - from) / (to - from || 1);
  return html`<ol class="compared">
      ${all.map(
        (row, i) =>
          html`<li>
            <button
              type="button"
              data-row="${i}"
              title="${tr`${row.name}: on average ${number(row.average)}, from ${row.least} to ${row.most}`}"
            >
              <span>${row.name}<small>${tr`Entries: ${row.count}`}</small></span
              >${track(row, at)}<b>${number(row.average)}</b>
            </button>
          </li>`,
      )}
    </ol>
    <p class="scale muted"><span>${from}</span><span>${to}</span></p>`;
}
