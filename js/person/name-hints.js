// A field with a name: while typing, it suggests the names already in the family.
import { surnameKey } from '../data/match.js';
import { surnameAfterFather, surnameFor } from '../family/surnames.js';
import { clean, fold } from '../lib/text.js';
import { $ } from '../ui/dom.js';
import { connectHints } from '../ui/suggestions.js';

const MAX_HINTS = 5;

/**
 * The birth surname of a woman whose usual surname has just changed from `before`: the one of her father.
 * Kowalski and Kowalska are the same. Empty when there is nothing to fill in: without a father, or when there was no surname before.
 */
export function birthNameFor({ last_name: surname, sex }, parents, before = '') {
  const isSame = (other) => surnameKey(clean(other)) === surnameKey(clean(surname));
  if (sex !== 'F' || !clean(surname) || !clean(before) || isSame(before)) return '';
  const birthName = surnameAfterFather(parents, sex);
  return isSame(birthName) ? '' : birthName;
}

/**
 * The surname of someone who marries `spouse`. A husband gets the one of his wife only when she already has it after him:
 * it differs from her birth surname, or without one from the surname of her father and of any of her `parents`, and none of her other `partners`
 * has it. When neither is known, it may be her maiden name. `sex`: of the new person, if known.
 */
export function surnameAfterSpouse(spouse, sex, { partners = [], parents = [] } = {}) {
  if (sex && sex === spouse.sex) return '';
  const surname = clean(spouse.last_name);
  if (spouse.sex === 'M') return surnameFor(surname, 'F');
  if (spouse.sex !== 'F') return '';
  const isSame = (a, b) => surnameKey(clean(a)) === surnameKey(clean(b));
  const maiden = clean(spouse.birth_name) || surnameAfterFather(parents, 'F');
  const isAfterParent = !clean(spouse.birth_name) && parents.some((p) => isSame(p.last_name, surname));
  if (!maiden || isSame(maiden, surname) || isAfterParent) return '';
  const added = surname.split('-').filter((part) => !isSame(part, maiden)); // Nowak-Kowalska, born Nowak
  const isEarlier = partners.some(({ last_name }) => added.some((part) => isSame(part, last_name)));
  return isEarlier ? '' : surnameFor(added.join('-'), 'M');
}

function namesOf(p, field, sex) {
  if (field !== 'first_name') return [p.last_name, p.birth_name].map((name) => surnameFor(clean(name), sex));
  const isOtherSex = sex && p.sex && p.sex !== sex;
  return isOtherSex ? [] : [clean(p.first_name)];
}

/** The most frequent first. `sex`: of the person being entered, if known. */
export function nameHints(people, field, typed, sex = '') {
  const start = fold(typed);
  if (!start) return [];
  const counts = new Map();
  for (const p of people)
    for (const name of new Set(namesOf(p, field, sex)))
      if (name) counts.set(name, (counts.get(name) || 0) + 1);
  return [...counts]
    .filter(([name]) => name !== clean(typed) && ` ${fold(name)}`.includes(` ${start}`))
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pl'))
    .slice(0, MAX_HINTS)
    .map(([name]) => name);
}

/** `root`: a field with a hintList next to it. `sexOf`: the sex entered so far. `onPick` gets the chosen name. */
export const connectNameField = (root, { people, sexOf, onPick }) =>
  connectHints(root, {
    find: (typed) => nameHints(people(), $('input', root).name, typed, sexOf()),
    contentOf: (name) => name,
    onPick,
  });
