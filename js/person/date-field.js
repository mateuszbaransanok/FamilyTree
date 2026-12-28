// A calendar below a field with a date: decade, year, month, day. Every choice goes to the field at once, so the year alone, or the year and the month, is enough.
import { parseDate, showDate, yearOf } from '../family/dates.js';
import { lang, tr } from '../i18n/i18n.js';
import { $, html, onButtons, put } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { hideOnLeaving } from '../ui/suggestions.js';

const FIRST_YEAR = 1800;
const PREVIOUS = { years: 'decades', months: 'years', days: 'months' };
const NEXT = { decades: 'years', years: 'months', months: 'days' };

export const calendar = html`<button
    type="button"
    class="icon"
    data-calendar
    aria-label="Choose from the calendar"
    title="Choose from the calendar"
    aria-expanded="false"
  >
    ${icon('calendar')}
  </button>
  <div class="dropdown calendar" data-choices tabindex="-1" hidden></div>`;

const inLang = (options, year, month, day = 1) =>
  new Intl.DateTimeFormat(lang, { timeZone: 'UTC', ...options }).format(
    new Date(Date.UTC(year, month - 1, day)),
  );
const monthName = (month) => inLang({ month: 'long' }, 2001, month);
/** 1 January 2001 was a Monday. */
const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7].map((day) => inLang({ weekday: 'short' }, 2001, 1, day));

const range = (from, to, step = 1) =>
  Array.from({ length: Math.max(0, Math.floor((to - from) / step) + 1) }, (_, i) => from + i * step);
const twoDigits = (n) => String(n).padStart(2, '0');
const decadeOf = (year) => Math.floor(year / 10) * 10;
const isoToday = () => {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(twoDigits).join('-');
};

/** What can be chosen: [date, label]. For decades the date is their first year. `firstYear`: nothing earlier makes sense. */
export function calendarChoices(step, { date, decade, firstYear = FIRST_YEAR }, today = isoToday()) {
  if (step === 'decades')
    return range(decadeOf(firstYear), +yearOf(today), 10).map((year) => [
      `${year}`,
      `${year}–${twoDigits((year + 9) % 100)}`,
    ]);
  if (step === 'years') return range(decade, decade + 9).map((year) => [`${year}`, `${year}`]);
  const [year, month] = date.split('-');
  if (step === 'months') return range(1, 12).map((n) => [`${year}-${twoDigits(n)}`, monthName(n)]);
  const last = new Date(Date.UTC(+year, +month, 0)).getUTCDate();
  return range(1, last).map((n) => [`${year}-${month}-${twoDigits(n)}`, `${n}`]);
}

/** How many days of the week come before the first day of the month. */
export const daysBefore = (date) => (new Date(`${date.slice(0, 7)}-01T00:00Z`).getUTCDay() + 6) % 7;

const monthAndYear = (date) => {
  const [year, month] = date.split('-');
  return `${monthName(+month)} ${year}`;
};

const titleOf = (step, { date, decade }) =>
  ({
    decades: () => tr`Which years?`,
    years: () => `${decade}–${decade + 9}`,
    months: () => yearOf(date),
    days: () => monthAndYear(date),
  })[step]();

function content(step, state) {
  const { date } = state;
  const today = isoToday();
  const chosen = step === 'decades' && date ? `${decadeOf(yearOf(date))}` : date;
  const isChosen = (value) => (step === 'decades' ? value === chosen : !!value && chosen.startsWith(value));
  return html`<div class="calendar-head">
      ${
        step !== 'decades' &&
        html`<button type="button" class="pill round plain" data-earlier aria-label="Back" title="Back">
          ${icon('back')}
        </button>`
      }
      <b>${titleOf(step, state)}</b>
    </div>
    <div class="calendar-grid ${step}">
      ${step === 'days' && WEEKDAYS.map((name) => html`<small>${name}</small>`)}
      ${step === 'days' && Array.from({ length: daysBefore(date) }, () => html`<i></i>`)}
      ${calendarChoices(step, state, today).map(
        ([value, label]) =>
          html`<button
            type="button"
            data-pick="${value}"
            aria-pressed="${String(isChosen(value))}"
            ${value > today && html`disabled`}
          >
            ${label}
          </button>`,
      )}
    </div>
    ${step === 'months' && html`<button type="button" class="btn small" data-enough>Only the year ${yearOf(date)}</button>`}
    ${step === 'days' && html`<button type="button" class="btn small" data-enough>Only ${monthAndYear(date)}</button>`}`;
}

/** `root`: a field with the `calendar` next to it. `firstYear`: gives the year to start from, if there is a better one. `onPick` gets the text for the field. */
export function connectDateField(root, { firstYear = () => '', onPick }) {
  const input = $('input', root);
  const button = $('[data-calendar]', root);
  const panel = $('[data-choices]', root);
  let step = 'decades';
  let state = {};

  const hide = () => {
    panel.hidden = true;
    button.setAttribute('aria-expanded', 'false');
  };
  const draw = (isKeyboard) => {
    panel.focus({ preventScroll: true }); // the clicked button is about to go, and losing the focus closes the calendar
    put(panel, content(step, state));
    if (isKeyboard) ($('[aria-pressed="true"]', panel) || $('[data-pick]', panel)).focus();
    panel.scrollIntoView({ block: 'nearest' });
  };
  const show = (isKeyboard) => {
    const date = parseDate(input.value) || '';
    const first = firstYear();
    state = { date, decade: decadeOf(yearOf(date)), firstYear: +first || undefined };
    step = ['decades', 'months', 'days', 'days'][date ? date.split('-').length : 0];
    panel.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    draw(isKeyboard);
  };
  const take = (date) => {
    state.date = date;
    if (showDate(date) !== input.value) onPick(showDate(date));
  };
  const finish = () => {
    button.focus({ preventScroll: true });
    hide();
  };

  hideOnLeaving(root, panel, hide);
  button.onmousedown = (event) => event.preventDefault();
  input.addEventListener('focus', hide);
  root.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || panel.hidden) return;
    event.preventDefault(); // it would also close the dialog
    finish();
  });
  button.addEventListener('click', ({ detail }) => (panel.hidden ? show(detail === 0) : finish()));
  onButtons(panel, {
    earlier: (_, __, { detail }) => {
      step = PREVIOUS[step];
      draw(detail === 0);
    },
    enough: () => {
      take(step === 'months' ? yearOf(state.date) : state.date.slice(0, 'yyyy-mm'.length)); // the field may hold more
      finish();
    },
    pick: (value, _, { detail }) => {
      if (step === 'decades') state.decade = +value;
      else {
        take(value);
      }
      step = NEXT[step];
      if (step) draw(detail === 0);
      else finish();
    },
  });
}
