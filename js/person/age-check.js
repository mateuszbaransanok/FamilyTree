// Warnings about dates that must be wrong: someone is not older than their own child, or the year itself is hardly possible.
import { yearOf } from '../family/dates.js';
import { nameWithYears } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { warningLine } from './conflicts.js';
import { isRemoved } from './draft.js';
import { LABELS } from './labels.js';
import { kindOf, relationId, relatives } from './relations.js';

const FIRST_YEAR = 1500; // an earlier year is most likely mistyped, such as 0194

const MESSAGES = {
  child: (names) =>
    tr`The year of birth does not fit the children: ${names}. A parent has to be older than their child.`,
  parent: (names) =>
    tr`The year of birth does not fit the parents: ${names}. A parent has to be older than their child.`,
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

/** `values`: a person, or what is typed in the open card. */
export function yearWarnings(values, fields = ['birth_date', 'death_date']) {
  const isWrong = (year) => year && (+year < FIRST_YEAR || +year > new Date().getFullYear());
  return fields
    .filter((field) => (field !== 'death_date' || values.deceased) && isWrong(yearOf(values[field])))
    .map((field) => warningLine(tr`${LABELS[field]}: check the year ${yearOf(values[field])}.`));
}

export const ageWarnings = (ix, id, draft) =>
  Object.keys(MESSAGES).flatMap((relation) => {
    const names = wrongAges(ix, id, relation, draft).map((other) => nameWithYears(ix.byId.get(other)));
    return names.length ? [warningLine(MESSAGES[relation](names.join(', ')))] : [];
  });
