// The same person twice in the tree: joining both entries, or changing the data that makes them the same.
import { IDENTITY } from '../data/match.js';
import { findTwins, twinsOf } from '../data/twins.js';
import { readDate, showDate } from '../family/dates.js';
import { fullName, isDead, lifespan, nameWithYears } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { appError } from '../lib/errors.js';
import { lower } from '../lib/text.js';
import { $, html } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { isUnsettled } from './draft.js';
import { personRow } from './entry.js';
import { factsAbout } from './find-people.js';
import { LABELS, inputOf } from './labels.js';

// ---- In the open card ----
/** The person as typed in the card. A date not clear yet is the same as none. */
export function typedPerson({ base, values }) {
  const typed = Object.fromEntries(IDENTITY.map((key) => [key, values[key].trim()]));
  const deathDate = values.deceased ? typed.death_date : '';
  return {
    ...base,
    ...typed,
    birth_date: readDate(typed.birth_date) ?? '',
    death_date: readDate(deathDate) ?? '',
  };
}

const twinsInCard = ({ data }, draft) =>
  draft.link
    ? []
    : findTwins(data, typedPerson(draft), draft.base.sources, { email: lower(draft.values.account.trim()) })
        .twins;

// ---- Choosing one of them ----
/** Whole dates, because people of the same name and year differ in them. */
function datesOf(p) {
  const [born, died] = [p.birth_date, p.death_date].map((date) => date && showDate(date));
  if (isDead(p) && (born || died)) return `${born || '?'} – ${died || '?'}`;
  return born && !isDead(p) ? tr`b. ${born}` : lifespan(p);
}

const twinRow = ({ ix }, p) => personRow(p, html`<b>${fullName(p)}</b>`, datesOf(p), ...factsAbout(ix, p));

const twinChoice = (app, twins) =>
  twins.length === 1
    ? html`<div class="chip">${twinRow(app, twins[0])}</div>
        <input type="hidden" name="twin" value="${twins[0].id}" />`
    : html`<fieldset class="twins">
        <legend>Which of these people is it?</legend>
        ${twins.map(
          (p) =>
            html`<label class="chip"
              ><input type="radio" name="twin" value="${p.id}" />${twinRow(app, p)}</label
            >`,
        )}
      </fieldset>`;

function chosenPerson({ data }, el) {
  const id = $('[name="twin"]:is(:checked, [type="hidden"])', el)?.value;
  if (!id) throw new Error(tr`Choose a person from the list.`);
  return data.byId.get(id);
}

/** The person chosen in the card of `draft`, to join with. Throws also when they are in another file twice. */
export function chosenTwin(app, el, { id, base: { sources } }) {
  const twin = chosenPerson(app, el);
  const isInFile = twin.sources.some((i) => sources.includes(i));
  if (!isInFile && twinsOf(app.data, twin, twin.sources).some((p) => p.id !== id))
    throw new Error(
      tr`${nameWithYears(twin)} is in the tree twice. First join these two entries on the card of that person.`,
    );
  return twin;
}

const titleOf = (twins) =>
  twins.length === 1 ? tr`This person is already in the tree` : tr`This person may already be in the tree`;

/** Shows as soon as the data in the card are those of someone else. `isPossible`: whether they can be joined. */
export const twinChoiceSection = (app, { twins, isPossible = true }) =>
  twins.length > 0 &&
  html`<div class="twice">
    <b>${titleOf(twins)}</b>
    ${
      isPossible
        ? html`${twinChoice(app, twins)}
            <button type="button" class="btn primary" data-join-twin>
              ${icon('link')}<span>Join with this person</span>
            </button>`
        : html`<div class="chip">${twinRow(app, twins[0])}</div>
            <p>This person cannot have this relation.</p>`
    }
    <p>If this is someone else, change the data so that they differ.</p>
  </div>`;

export const twinSection = (app, draft) => twinChoiceSection(app, { twins: twinsInCard(app, draft) });

/** Nobody becomes a second entry of someone else, and two entries in one file are joined only once every difference is settled, because one row keeps one value. */
export function checkTwins(app, draft) {
  const field = draft.link?.toSettle.find((name) => isUnsettled(draft, name));
  if (field)
    throw appError(tr`The data differ: ${LABELS[field].toLowerCase()}. Choose the correct value.`, {
      field: inputOf(field),
    });
  if (draft.link) return;
  const before = findTwins(app.data, draft.base, draft.base.sources).twins;
  const [twin] = twinsInCard(app, draft).filter((p) => !before.includes(p));
  if (twin)
    throw appError(
      tr`${nameWithYears(twin)} is already in the tree. Join with this person or change the data.`,
      { field: 'first_name' },
    );
}
