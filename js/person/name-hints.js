// A field with a name: while typing, it suggests the names already in the family.
import { surnameKey } from '../data/match-family.js';
import { surnameAfter, surnameFor } from '../family/surnames.js';
import { clean, fold } from '../lib/text.js';
import { $ } from '../ui/dom.js';
import { connectHints } from '../ui/suggestions.js';

const MAX_HINTS = 5;

/**
 * The birth surname of a woman whose usual surname is different: after a parent, or else the surname `before` the change.
 * Kowalski and Kowalska are the same. Empty when there is nothing to fill in.
 */
export function birthNameFor({ last_name: surname, sex }, parents, before = '') {
  if (sex !== 'F' || !clean(surname)) return '';
  const birthName = surnameAfter(parents, sex)?.surname || clean(before);
  return birthName && surnameKey(birthName) !== surnameKey(clean(surname)) ? birthName : '';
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
