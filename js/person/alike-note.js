// The note on the card about others in the tree who are this person, or only may be. Those with the same data are joined without asking, and those only alike can be linked while editing.
import { alikePairs, findAlike } from '../data/alike.js';
import { IDENTITY } from '../data/match.js';
import { readDate } from '../family/dates.js';
import { fullName, lifespan, nameWithYears } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { appError } from '../lib/errors.js';
import { lower } from '../lib/text.js';
import { html } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { personRow } from './entry.js';
import { factsAbout } from './find-people.js';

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

/** An ancestor, a descendant or a partner is certainly someone else. */
const closeTo = (ix, id) => new Set([...ix.ancestors(id), ...ix.descendants(id), ...ix.partners(id)]);

/** For someone already in the tree: { same, alike, impossible }. `impossible`: they have the same data, but cannot be one person. */
export function othersLike({ data, ix }, person, email = '') {
  const { same, alike } = findAlike(data, person, { email });
  const others = closeTo(ix, person.id);
  return {
    same: same.filter(({ id }) => !others.has(id)),
    alike: alike.filter(({ id }) => !others.has(id)),
    impossible: same.filter(({ id }) => others.has(id)),
  };
}

/** IDs of those whose card says that someone similar is in the tree, for the mark in the tree. */
export const peopleAlike = (data, ix) =>
  new Set(
    alikePairs(data)
      .filter(([p, q]) => !closeTo(ix, p.id).has(q.id))
      .flatMap(([p, q]) => [p.id, q.id]),
  );

/** `canLink`: a click links with the person, instead of leading to them. */
const row = ({ ix }, p, canLink) => {
  const person = personRow(p, html`<b>${fullName(p)}</b>`, lifespan(p), ...factsAbout(ix, p));
  return html`<li>
    ${
      canLink
        ? html`<button type="button" class="chip" data-link="${p.id}" title="Link">
            ${person}${icon('link')}
          </button>`
        : html`<button type="button" class="chip" data-go="${p.id}" title="Go to this person">
            ${person}
          </button>`
    }
  </li>`;
};

const list = (app, people, canLink) =>
  html`<ul class="alike-list">
    ${people.map((p) => row(app, p, canLink))}
  </ul>`;

export const choiceOfAlike = (app, people) => list(app, people, true);

const note = (app, title, people, text, canLink = false) =>
  people.length > 0 &&
  html`<div class="twice">
    <b>${icon('people')}${title}</b>
    ${list(app, people, canLink)}
    <p>${text}</p>
  </div>`;

export const alikeTitle = (people) =>
  people.length > 1 ? tr`Similar people are in the tree` : tr`A similar person is in the tree`;

/** While editing. */
export const alikeNote = (app, { same = [], alike = [], impossible = [] }) =>
  html`${note(
    app,
    tr`This person is already in the tree`,
    impossible,
    tr`It cannot be the same person, because of how they are related. Change the data.`,
  )}
  ${note(
    app,
    tr`This person is already in the tree`,
    same,
    tr`These will be one person. If this is someone else, change the data.`,
  )}
  ${note(
    app,
    alikeTitle(alike),
    alike,
    tr`If this is the same person, click them to link. You will then choose the data that both will have.`,
    true,
  )}`;

/** While viewing, in the same frame as other things to correct. */
export const alikeWarning = ({ alike }, canEdit) =>
  alike.length > 0 &&
  html`<div class="warn">
    ${icon('warn')}<span
      >${alikeTitle(alike)}. ${canEdit && tr`If this is the same person, link them while editing.`}</span
    >
  </div>`;

export function checkPossible({ impossible }) {
  if (impossible.length)
    throw appError(
      tr`${nameWithYears(impossible[0])} is already in the tree and cannot have this relation. Change the data.`,
      { field: 'first_name' },
    );
}

/** Those who are `kind` ('same' or 'alike') only after the change of the card. */
const newly = (kind, app, draft) => {
  const known = othersLike(app, draft.base)[kind];
  return othersLike(app, typedPerson(draft), lower(draft.values.account.trim()))[kind].filter(
    (p) => !known.includes(p),
  );
};

/** The people who become one with this one by the change of the card. */
export const newlySame = (app, draft) => newly('same', app, draft);
export const newlyAlike = (app, draft) => newly('alike', app, draft);
