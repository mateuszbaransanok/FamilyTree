// The same person twice in the tree: joining both entries, or changing the data that makes them the same.
import { IDENTITY } from '../data/match.js';
import { findTwins, twinsOf } from '../data/twins.js';
import { readDate, showDate } from '../family/dates.js';
import { nameWithYears } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { appError, messageOf } from '../lib/errors.js';
import { lower } from '../lib/text.js';
import { dialog } from '../ui/dialog.js';
import { $, html } from '../ui/dom.js';
import { showError } from '../ui/feedback.js';
import { icon } from '../ui/icons.js';
import { isUnsettled } from './draft.js';
import { personRow } from './entry.js';
import { aboutPerson } from './find-people.js';
import { LABELS, inputOf } from './labels.js';

// ---- In the open card ----
/** The person as typed in the card. A date not clear yet is the same as none. */
function typedPerson({ base, values }) {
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
/** With the whole date, because people of the same name and year differ in it. */
const twinRow = ({ ix }, p) =>
  personRow(p, nameWithYears(p), p.birth_date.length > 4 && showDate(p.birth_date), aboutPerson(ix, p));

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
export function chosenTwin(app, el, { id, base }) {
  const twin = chosenPerson(app, el);
  const isInFile = twin.sources.some((i) => base.sources.includes(i));
  if (!isInFile && twinsOf(app.data, twin, twin.sources).some((p) => p.id !== id))
    throw new Error(
      tr`${nameWithYears(twin)} is in the tree twice. First join these two entries on the card of that person.`,
    );
  return twin;
}

const titleOf = (twins) =>
  twins.length === 1 ? tr`This person is already in the tree` : tr`This person may already be in the tree`;

/** Shows as soon as the data in the card are those of someone else. */
export function twinSection(app, draft) {
  const twins = twinsInCard(app, draft);
  return (
    twins.length > 0 &&
    html`<div class="twice">
      <b>${titleOf(twins)}</b>
      ${twinChoice(app, twins)}
      <button type="button" class="btn primary" data-join-twin>
        ${icon('link')}<span>Join with this person</span>
      </button>
      <p>If this is someone else, change the data so that they differ.</p>
    </div>`
  );
}

/** Nobody becomes a second entry of someone else, and joining waits until every difference is settled, so that no data is lost unseen. */
export function checkTwins(app, draft) {
  const toSettle = draft.link?.toSettle ?? [...(draft.typed?.keys() ?? [])];
  const field = toSettle.find((name) => isUnsettled(draft, name));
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

// ---- While adding someone ----
/** Returns the person chosen, or null when the user goes back to the form. */
const askWhom = (app, twins) =>
  new Promise((resolve) => {
    let twin = null;
    const el = dialog(
      html`<h2>${titleOf(twins)}</h2>
        ${twinChoice(app, twins)}
        <p>
          What you typed will fill in their data. If something differs, you will choose the correct value on
          their card. If this is someone else, go back and change the data.
        </p>
        <div class="actions">
          <button class="btn" data-close>Back to editing</button>
          <button class="btn primary" data-choose>Join with this person</button>
        </div>`,
    );
    $('[data-choose]', el).onclick = () => {
      try {
        twin = chosenPerson(app, el);
        el.close();
      } catch (error) {
        showError(el, messageOf(error));
      }
    };
    el.addEventListener('close', () => resolve(twin));
  });

/**
 * Asks about people in the tree who may be the one being added (`person`), so that nobody is added twice. `files`: IDs of the files
 * chosen, `related`: IDs of those with the same relative, `canChoose`: whether the relation being added allows it. Returns
 * { isNew: true } for someone new, and otherwise { twin }: the person to take instead, or null to go back to the form.
 */
export async function askAboutTwins(app, person, { files = [], related, canChoose }) {
  const { data } = app;
  const sources = files.map((id) => data.files.findIndex((file) => file.id === id));
  const { twins } = findTwins(data, person, sources, { email: lower(person.account), related });
  if (!twins.length) return { isNew: true };
  const allowed = twins.filter(canChoose);
  if (!allowed.length)
    throw appError(
      tr`${nameWithYears(twins[0])} is already in the tree and cannot have this relation. Change the data.`,
      { field: 'first_name' },
    );
  return { twin: await askWhom(app, allowed) };
}
