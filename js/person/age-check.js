// Warnings about dates that must be wrong: someone is not older than their own child, is born after a parent died,
// dies before being born, or the date itself is unclear or hardly possible.
import { isEarlier, readDate, yearOf } from '../family/dates.js';
import { isDead, nameWithYears } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { isRemoved } from './draft.js';
import { kindOf, relationId, relatives } from './relations.js';

const FIRST_YEAR = 1500; // an earlier year is most likely mistyped, such as 0194
const AFTER_FATHER = 1; // years: a child may be born after the death of the father, not long after

const MESSAGES = {
  child: (names) =>
    tr`The year of birth does not fit the children: ${names}. A parent has to be older than their child.`,
  parent: (names) =>
    tr`The year of birth does not fit the parents: ${names}. A parent has to be older than their child.`,
};

const LATE_MESSAGES = {
  child: (names) => tr`Children born after this person died: ${names}. Check the dates.`,
  parent: (names) => tr`A parent died before this person was born: ${names}. Check the dates.`,
};

/** Relatives with whom the years of birth do not fit. A step-parent may be younger. `draft`: the open card, with its unsaved date and relations. */
export function wrongAges(ix, id, relation, draft) {
  const mine = yearOf(draft ? draft.values.birth_date : ix.byId.get(id).birth_date);
  if (!mine) return [];
  const isWrong = (theirs) => theirs && (relation === 'child' ? theirs <= mine : theirs >= mine);
  const kindWith = (other) =>
    draft?.changedKinds.get(relationId(relation, other)) || kindOf(ix, id, relation, other);
  return relatives(ix, id, relation).filter(
    (other) =>
      !isRemoved(draft, relation, other) &&
      kindWith(other) !== 'step' &&
      isWrong(yearOf(ix.byId.get(other).birth_date)),
  );
}

/** Born after the death of a parent: the mother, or the father more than a year before. `draft`: the open card. */
export function lateBirths(ix, id, relation, draft) {
  const own = draft ? draft.values : ix.byId.get(id);
  const deathYear = (p) => (p.deceased || p.death_date ? +yearOf(p.death_date) : 0);
  const isLate = (parent, child) => {
    const [died, born] = [deathYear(parent), +yearOf(child.birth_date)];
    return died > 0 && born > died + (parent.sex === 'M' ? AFTER_FATHER : 0);
  };
  return relatives(ix, id, relation).filter((other) => {
    if (isRemoved(draft, relation, other)) return false;
    const them = ix.byId.get(other);
    return relation === 'child' ? isLate(own, them) : isLate(them, own);
  });
}

const isOddYear = (year) => year && (+year < FIRST_YEAR || +year > new Date().getFullYear());

/** Dates that the site cannot read, as they are in the sheet. */
export const unclearDates = (values, fields = ['birth_date', 'death_date']) =>
  fields.filter((field) => readDate(values[field]) === null);

/** Dates with a year hardly possible, such as 0194 or one still to come. */
export const oddYears = (values, fields = ['birth_date', 'death_date']) =>
  fields.filter((field) => isOddYear(yearOf(values[field])));

/** The date of death is earlier than the date of birth. */
export const diesTooEarly = (values) => !!values.deceased && isEarlier(values.death_date, values.birth_date);

const namesOf = (ix, ids) => ids.map((other) => nameWithYears(ix.byId.get(other))).join(', ');

/** What is wrong with one date in itself, shown next to that field. */
export function ownTexts(values, field) {
  return [
    ...unclearDates(values, [field]).map(() => tr`The date is not clear: ${values[field]}.`),
    ...oddYears(values, [field]).map(() => tr`Check the year ${yearOf(values[field])}.`),
    ...(diesTooEarly(values) ? [tr`The date of death is earlier than the date of birth.`] : []),
  ];
}

/** The same as dateTexts, of someone who is not in the tree yet. */
export const typedDateTexts = (values) => ({
  birth_date: ownTexts(values, 'birth_date'),
  death_date: values.deceased ? ownTexts(values, 'death_date') : [],
});

/**
 * What cannot be right about the dates of a person, for each of the two date fields: { birth_date, death_date }.
 * `draft`: the open card, with what is typed in it and its unsaved relations.
 */
export function dateTexts(ix, id, draft) {
  const p = ix.byId.get(id);
  const values = draft ? draft.values : { ...p, deceased: isDead(p) };
  const own = typedDateTexts(values);
  const told = (ids, message) => (ids.length ? [message(namesOf(ix, ids))] : []);
  const birth = [
    ...own.birth_date,
    ...told(wrongAges(ix, id, 'child', draft), MESSAGES.child),
    ...told(wrongAges(ix, id, 'parent', draft), MESSAGES.parent),
    ...told(lateBirths(ix, id, 'parent', draft), LATE_MESSAGES.parent),
  ];
  const death = values.deceased
    ? [...own.death_date, ...told(lateBirths(ix, id, 'child', draft), LATE_MESSAGES.child)]
    : [];
  return { birth_date: birth, death_date: death };
}

/** Whether any date of a person cannot be right, by any of the checks above. */
export function hasWrongDates(ix, id) {
  const { birth_date: birth, death_date: death } = dateTexts(ix, id);
  return birth.length + death.length > 0;
}

export const peopleWithWrongDates = (ix) =>
  new Set([...ix.byId.keys()].filter((id) => hasWrongDates(ix, id)));
