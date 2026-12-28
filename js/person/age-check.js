// A warning when someone is not older than their own child: one of the two dates of birth must be wrong.
import { yearOf } from '../family/dates.js';
import { nameWithYears } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { warningLine } from './conflicts.js';
import { isRemoved } from './draft.js';
import { kindOf, relationId, relatives } from './relations.js';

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

export const ageWarnings = (ix, id, draft) =>
  Object.keys(MESSAGES).flatMap((relation) => {
    const names = wrongAges(ix, id, relation, draft).map((other) => nameWithYears(ix.byId.get(other)));
    return names.length ? [warningLine(MESSAGES[relation](names.join(', ')))] : [];
  });
