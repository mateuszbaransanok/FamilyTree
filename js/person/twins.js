// The same person twice in the tree: joining both entries, or changing the data that makes them the same.
import { IDENTITY } from '../data/match.js';
import { twinsOf } from '../data/twins.js';
import { readDate } from '../family/dates.js';
import { nameWithYears } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { appError } from '../lib/errors.js';
import { lower } from '../lib/text.js';
import { confirmDialog } from '../ui/dialog.js';
import { html } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { createDraft, isUnsettled, linkedDraft } from './draft.js';
import { personRow } from './entry.js';
import { aboutPerson, namesakes } from './find-people.js';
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
    : twinsOf(data, typedPerson(draft), draft.base.sources, { email: lower(draft.values.account.trim()) });

const personChip = ({ ix }, p) =>
  html`<div class="chip">${personRow(p, nameWithYears(p), aboutPerson(ix, p))}</div>`;

/** Shows as soon as the data in the card are those of someone else. */
export function twinSection(app, draft) {
  const [twin] = twinsInCard(app, draft);
  return (
    twin &&
    html`<div class="twice">
      <b>This person is already in the tree</b>
      ${personChip(app, twin)}
      <button type="button" class="btn primary" data-join-twin="${twin.id}">
        ${icon('link')}<span>Join with this person</span>
      </button>
      <p>If this is someone else, change the data so that they differ.</p>
    </div>`
  );
}

/** Nobody becomes a second entry of someone else, and joining waits until every difference is settled, so that no data is lost unseen. */
export function checkTwins(app, draft) {
  if (draft.link) {
    const field = draft.link.toSettle.find((name) => isUnsettled(draft, name));
    if (field)
      throw appError(tr`The entries differ: ${LABELS[field].toLowerCase()}. Choose the correct value.`, {
        field: inputOf(field),
      });
    return;
  }
  const before = twinsOf(app.data, draft.base, draft.base.sources);
  const [twin] = twinsInCard(app, draft).filter((p) => !before.includes(p));
  if (twin)
    throw appError(
      tr`${nameWithYears(twin)} is already in the tree. Join with this person or change the data.`,
      { field: 'first_name' },
    );
}

// ---- While adding someone ----
/**
 * Asks about people in the tree who may be the one being added (`person`). `files`: IDs of the files chosen, `related`: IDs of those
 * with the same relative, `canJoin`: whether the relation being added allows it, `canChoose`: whether the window lets choose them from the tree. Returns null when the user goes back to the form,
 * {} for someone new, and { twin, hasEmail } when both are to be joined. `hasEmail`: the address typed is already at the other
 * entry in the same file, where it may be written only once.
 */
export async function askAboutTwins(app, person, { files = [], related, canJoin, canChoose }) {
  const { data, ix } = app;
  const sources = files.map((id) => data.files.findIndex((file) => file.id === id));
  const email = lower(person.account);
  const [twin] = twinsOf(data, person, sources, { email, related });
  if (twin) {
    if (!canJoin(twin))
      throw appError(
        tr`${nameWithYears(twin)} is already in the tree and cannot have this relation. Change the data.`,
        { field: 'first_name' },
      );
    const isJoined = await confirmDialog(
      tr`This person is already in the tree`,
      html`${personChip(app, twin)}
        <p>
          Join with this person, and settle on the card what differs. If this is someone else, change the
          data.
        </p>`,
      tr`Join with this person`,
      { back: tr`Change the data`, kind: 'primary' },
    );
    if (!isJoined) return null;
    const isInFile = twin.sources.some((i) => sources.includes(i));
    return { twin, hasEmail: isInFile && twin.sources.some((i) => data.emailIn(twin.id, i) === email) };
  }
  const alike = namesakes([...ix.byId.values()], person, related);
  if (!alike.length) return {};
  const isNew = await confirmDialog(
    tr`Is it the same person?`,
    html`<p>Someone like that is already in the tree:</p>
      ${alike.map((p) => personChip(app, p))}
      ${alike.some(canChoose) && html`<p class="muted">If it is them, go back and choose “Already in the tree”.</p>`}`,
    tr`Add another person`,
    { back: tr`Go back`, kind: 'primary' },
  );
  return isNew ? {} : null;
}

/** Opens the card of the person just added, joined with their earlier entry. Entries in different files have joined on their own. */
export function openJoined(app, twin) {
  const { data, store } = app;
  const added = store.steps.at(-1).created.find((entry) => !entry.source);
  const [id, other] = [added.id, twin.id].map((x) => data.canon(x));
  if (id !== other) app.draft = linkedDraft(app, createDraft(app, data.byId.get(id)), data.byId.get(other));
  return app.goTo(id);
}
