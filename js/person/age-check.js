// Warnings about dates that must be wrong: someone is not older than their own child, is born after a parent died,
// dies before being born, or the date itself is unclear or hardly possible.
import { isEarlier, readDate, yearOf } from '../family/dates.js';
import { isDead, nameWithYears } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { warningLine } from './conflicts.js';
import { isRemoved } from './draft.js';
import { LABELS } from './labels.js';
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

/** `values`: a person, or what is typed in the open card. */
export function yearWarnings(values, fields = ['birth_date', 'death_date']) {
  const isWrong = (year) => year && (+year < FIRST_YEAR || +year > new Date().getFullYear());
  return fields
    .filter((field) => (field !== 'death_date' || values.deceased) && isWrong(yearOf(values[field])))
    .map((field) => warningLine(tr`${LABELS[field]}: check the year ${yearOf(values[field])}.`));
}

/** Dates that the site cannot read, as they are in the sheet. */
export const unclearDates = (values, fields = ['birth_date', 'death_date']) =>
  fields.filter((field) => readDate(values[field]) === null);

/** The date of death is earlier than the date of birth. */
export const diesTooEarly = (values) => !!values.deceased && isEarlier(values.death_date, values.birth_date);

/** A date that the site cannot read, or a death before the birth. `fields`: which dates to check. `isOrderTold`: also a death before the birth, which the form shows by the edges of both dates instead. */
export function dateWarnings(values, fields = ['birth_date', 'death_date'], { isOrderTold = true } = {}) {
  const isShown = (field) => field !== 'death_date' || values.deceased;
  const unclear = unclearDates(values, fields.filter(isShown)).map((field) =>
    warningLine(tr`${LABELS[field]}: the date is not clear: ${values[field]}.`),
  );
  const isTooEarly = isOrderTold && fields.includes('death_date') && diesTooEarly(values);
  return [
    ...unclear,
    ...(isTooEarly ? [warningLine(tr`The date of death is earlier than the date of birth.`)] : []),
  ];
}

const namesOf = (ix, ids) => ids.map((other) => nameWithYears(ix.byId.get(other))).join(', ');

export const ageWarnings = (ix, id, draft) =>
  Object.keys(MESSAGES).flatMap((relation) => {
    const wrong = wrongAges(ix, id, relation, draft);
    const late = lateBirths(ix, id, relation, draft);
    return [
      ...(wrong.length ? [warningLine(MESSAGES[relation](namesOf(ix, wrong)))] : []),
      ...(late.length ? [warningLine(LATE_MESSAGES[relation](namesOf(ix, late)))] : []),
    ];
  });

/** Whether any date of a person cannot be right, by any of the checks above. */
export function hasWrongDates(ix, id) {
  const p = ix.byId.get(id);
  const values = { ...p, deceased: isDead(p) };
  const isWrongWith = (relation) =>
    wrongAges(ix, id, relation).length + lateBirths(ix, id, relation).length > 0;
  return (
    yearWarnings(values).length + dateWarnings(values).length > 0 || ['child', 'parent'].some(isWrongWith)
  );
}

export const peopleWithWrongDates = (ix) =>
  new Set([...ix.byId.keys()].filter((id) => hasWrongDates(ix, id)));
