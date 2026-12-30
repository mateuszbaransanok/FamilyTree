// Family statistics: whom they are about, what is compared, and the charts below. Everything is counted in the browser.
import { lang, tr } from '../i18n/i18n.js';
import { number, years } from '../i18n/years.js';
import { personLine } from '../person/entry.js';
import { connectNarrowing, narrowingFields, segments, startingChoice } from '../person/narrowing.js';
import { peopleIn } from '../person/scope.js';
import { dialog } from '../ui/dialog.js';
import { $, html, onButtons, put } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { columns, comparison, rowBars, valuesBelow } from './charts.js';
import { COMPARISONS, groupsFor, isPossible, peopleByGroup } from './groups.js';
import {
  birthYear,
  birthday,
  living,
  missing,
  months,
  periods,
  toCheck,
  topNames,
  topPlaces,
} from './counts.js';
import { MEASURES, entriesOf, ranges, summary } from './measures.js';

const MAX_LISTED = 100;

const valueText = ({ isCount }, value) => (isCount ? number(value) : years(value));
const rangeName = ({ from, to }) => (from === to ? String(from) : `${from}–${to}`);
/** The end of a range is left out on a phone when there are many of them. */
const rangeLabel = ({ from, to }) => html`${from}${to > from && html`<em>–${to}</em>`}`;

/** Two people may have the same name, so a compared group is told by its key. */
const keyOf = ({ key, name }) => key ?? name;

// ---- Cards: { title, about, figures, chart, rows, edges, measure } ----
/** The lowest and the highest value, with everyone who has it. */
function edgesOf(measure, entries) {
  const { least, most } = summary(entries);
  const edge = (title, value) => ({
    title,
    value: valueText(measure, value),
    name: tr`${title}: ${valueText(measure, value)}`,
    entries: entries.filter((entry) => entry.value === value),
  });
  return least === most ? [] : [edge(tr`Least`, least), edge(tr`Most`, most)];
}

/** The average, and the lowest and the highest value, which list their people. */
function figuresOf(measure, entries, edges) {
  const [least, most] = edges.map(
    ({ title, value }, i) => html`<button type="button" data-edge="${i}">${title} <b>${value}</b></button>`,
  );
  return { average: html`Average <b>${valueText(measure, summary(entries).average)}</b>`, least, most };
}

function olderLine(entries) {
  const count = (sex) => entries.filter(({ older }) => older === sex).length;
  return tr`The man is older: ${count('M')}, the woman: ${count('F')}.`;
}

/** With `groups` they are compared, unless fewer than two of them have any data. */
function measureCard(key, { measure, entries, groups }) {
  if (!entries.length) return null;
  const edges = edgesOf(measure, entries);
  if (measure.isCount && !edges.length) return null; // when everyone has the same number, a chart tells nothing
  const notes = [measure.about, key === 'coupleGap' && olderLine(entries)];
  const card = {
    title: measure.title,
    about: notes.filter(Boolean).join(' '),
    edges,
    measure,
  };
  const figures = figuresOf(measure, entries, edges);
  if (groups) {
    const above = html`<p class="figures"><span>${figures.average}</span>${figures.least}${figures.most}</p>`;
    const rows = groups
      .map(({ key: group, name, ids }) => ({ key: group, name, entries: entriesOf(entries, ids, measure) }))
      .filter((row) => row.entries.length);
    return rows.length > 1 ? { ...card, figures: above, rows, chart: comparison(rows) } : null;
  }
  const bins = ranges(entries);
  const rows = bins.map((range) => ({
    name: rangeName(range),
    label: rangeLabel(range),
    entries: range.entries,
  }));
  return { ...card, rows, chart: html`${columns(rows)}${valuesBelow(entries, bins, figures)}` };
}

/** `detailOf(person)`: what the list behind a bar says about them. */
function countCard(ix, { title, about, groups, chart, detailOf = () => ({}) }) {
  const toRow = ({ key, name, label, people }) => ({
    key,
    name,
    label,
    entries: people.map((id) => ({ people: [id], ...detailOf(ix.byId.get(id)) })),
  });
  const rows = groups.map(toRow);
  if (!rows.some(({ entries }) => entries.length)) return null;
  return { title, about, chart: chart(rows), rows };
}

const drawCard = ({ title, about, figures, chart }, i) =>
  html`<section class="stat" data-card="${i}">
    <h3>${title} ${about && html`<help-tip>${about}</help-tip>`}</h3>
    ${figures}
    <div class="chart">${chart}</div>

    <div class="behind" hidden></div>
  </section>`;

const personButton = (p) =>
  html`<button type="button" class="chip" data-person="${p.id}">${personLine(p)}</button>`;

function listOf(ix, { name, entries }, measure) {
  const textOf = ({ value, text }) => (measure ? valueText(measure, value) : text);
  const sorted = [...entries].sort((a, b) => b.value - a.value || 0).slice(0, MAX_LISTED);
  return html`<header>
      <button type="button" class="icon" data-back aria-label="Back to the chart" title="Back to the chart">
        ${icon('back')}
      </button>
      <h4>${name} <help-tip>Click a person to find them in the tree.</help-tip></h4>
    </header>
    <ul class="list">
      ${sorted.map(
        (entry) =>
          html`<li>
            <div>${entry.people.map((id) => personButton(ix.byId.get(id)))}</div>
            <b>${textOf(entry)}</b>
          </li>`,
      )}
    </ul>
    ${entries.length > MAX_LISTED && html`<p class="hint">And others: ${entries.length - MAX_LISTED}</p>`} `;
}

/**
 * `filter`: whom the statistics are about, `onFilter` gets every change of it. `conflicts`: people whose files have conflicting data. `state`: what they showed before, `onStep` runs a change that the
 * back button of the browser undoes.
 */
export function statsDialog(ix, { filter, onFilter, state, onPerson, onStep, conflicts = new Map() }) {
  const choice = startingChoice(ix, filter, { compare: state?.compare || 'none' });
  let list = null; // the open list of people: { card, row }, or { card, edge }
  const measured = Object.fromEntries(Object.entries(MEASURES).map(([key, { read }]) => [key, read(ix)]));
  const el = dialog(
    html`<h2>
        Family statistics
        <help-tip
          >Only people with the needed dates are counted, so the more complete the tree, the better the
          numbers.</help-tip
        >
      </h2>
      ${narrowingFields(html`<div class="option extra"></div>`)}
      <div class="stats"></div>`,
    {
      className: 'page',
      name: 'stats',
      stateOf: () => ({
        compare: choice.compare,
        list,
        scroll: body.scrollTop,
        listScroll: openList()?.scrollTop,
      }),
    },
  );
  const body = $('.dialog-body', el);
  const openList = () => $('.behind:not([hidden])', el);
  let cards = [];

  const measureCards = (ids, groups) =>
    Object.entries(MEASURES)
      .filter(([, { by }]) => !groups || by.includes(choice.compare))
      .map(([key, measure]) =>
        measureCard(key, { measure, entries: entriesOf(measured[key], ids, measure), groups }),
      );
  /** One bar for everyone, or a bar for each compared group. */
  const peopleCard = (ids, groups) =>
    countCard(ix, {
      title: tr`Number of people`,
      groups: groups
        ? peopleByGroup(ids, groups, choice.compare)
        : [{ name: tr`All together`, people: [...ids] }],
      chart: groups ? rowBars : columns,
      detailOf: birthYear,
    });
  /** Births, names and places are about everyone together, so they are left out of comparisons. */
  const cardsOf = (ids, people) => {
    const groups = groupsFor(ix, ids, choice);
    if (groups) return [peopleCard(ids, groups), ...measureCards(ids, groups)].filter(Boolean);
    return [
      peopleCard(ids),
      countCard(ix, {
        title: tr`People living in a given year`,
        about: tr`Without those who have died and have no date of death.`,
        groups: living(people),
        chart: columns,
        detailOf: birthYear,
      }),
      countCard(ix, {
        title: tr`Years of birth`,
        groups: periods(people),
        chart: columns,
        detailOf: birthYear,
      }),
      countCard(ix, {
        title: tr`Months of birth`,
        about: tr`Only people with a known month of birth.`,
        groups: months(people, lang),
        chart: columns,
        detailOf: (p) => birthday(p, lang),
      }),
      ...measureCards(ids),
      countCard(ix, { title: tr`First names`, groups: topNames(people), chart: rowBars }),
      countCard(ix, { title: tr`Places of birth`, groups: topPlaces(people), chart: rowBars }),
      countCard(ix, {
        title: tr`To check`,
        about: tr`Click a bar to see whose data may be wrong. The card of each person says what to correct. When someone over 100 has died, mark it on their card.`,
        groups: toCheck(people, ix, conflicts),
        chart: rowBars,
        detailOf: birthYear,
      }),
      countCard(ix, {
        title: tr`What is missing`,
        about: tr`Click a bar to see whose data can be filled in.`,
        groups: missing(people, ix),
        chart: rowBars,
        detailOf: birthYear,
      }),
    ].filter(Boolean);
  };

  const drawStats = () => {
    list = null;
    const ids = peopleIn(ix, choice);
    const people = [...ids].map((id) => ix.byId.get(id));
    cards = cardsOf(ids, people);
    put(
      $('.stats', el),
      html`<div class="stat-cards">${cards.map(drawCard)}</div>
        ${!cards.length && html`<p>There is not enough data to show.</p>`} `,
    );
  };
  const drawCompare = () => {
    if (!isPossible(choice.compare, choice)) choice.compare = 'none';
    const possible = Object.entries(COMPARISONS).filter(([key]) => isPossible(key, choice));
    put($('.extra', el), segments('compare', tr`Compare`, possible, choice.compare));
  };

  const hideList = () => {
    list = null;
    const behind = openList();
    if (behind) behind.hidden = true;
  };
  /** The people behind a bar, or with the lowest or the highest value, cover the chart. */
  const showList = (wanted) => {
    hideList();
    const card = cards.find(({ title }) => title === wanted.card);
    const row = wanted.row
      ? card?.rows.find((other) => keyOf(other) === wanted.row)
      : card?.edges[wanted.edge];
    if (!row?.entries.length) return; // the data has changed since then
    list = wanted;
    const behind = $(`[data-card="${cards.indexOf(card)}"] .behind`, el);
    put(behind, listOf(ix, row, card.measure));
    behind.hidden = false;
    $('[data-back]', behind).focus();
  };
  const cardOf = (button) => cards[button.closest('[data-card]').dataset.card];

  onButtons($('.stats', el), {
    row: (i, button) => {
      const { title, rows } = cardOf(button);
      onStep(() => showList({ card: title, row: keyOf(rows[i]) }));
    },
    edge: (i, button) => onStep(() => showList({ card: cardOf(button).title, edge: i })),
    back: (_, button) => {
      onStep(hideList);
      $('[data-row]:not(:disabled)', button.closest('[data-card]')).focus();
    },
    person: onPerson,
  });
  connectNarrowing($('.choice', el), ix, choice, {
    onFilter,
    onChange: drawStats,
    options: { compare: drawCompare },
  });
  if (state?.list) showList(state.list);
  if (state) body.scrollTop = state.scroll;
  if (list) openList().scrollTop = state.listScroll;
}
