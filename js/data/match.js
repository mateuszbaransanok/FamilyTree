// Files know nothing about each other. The same person is recognised by e-mail address, or by first name, birth surname
// (the current one if missing), date and place of birth.
import { parseDate } from '../family/dates.js';
import { groupBy, unique } from '../lib/collections.js';
import { fold } from '../lib/text.js';

export const IDENTITY = ['first_name', 'last_name', 'maiden_name', 'birth_date', 'birth_place'];

/** Kowalska and Kowalski are the same surname. */
export const surnameOf = (p) => fold(p.maiden_name || p.last_name).replace(/(s|c|dz)ka\b/g, '$1ki');

const identityKey = (p) => {
  const parts = [fold(p.first_name), surnameOf(p), parseDate(p.birth_date)];
  return parts.every(Boolean) ? parts.join('|') : '';
};
/** The name alone agrees with the same name followed by the county and region. */
function placesAgree(p, q) {
  const [a, b] = [fold(p.birth_place), fold(q.birth_place)];
  return !a || !b || a === b || a.startsWith(`${b},`) || b.startsWith(`${a},`);
}

export const isKnown = (p) => !!identityKey(p);
export const samePerson = (a, b) => isKnown(a) && identityKey(a) === identityKey(b) && placesAgree(a, b);

function groupsByEmail(files) {
  const accounts = files.flatMap(({ tree }) =>
    [...groupBy(tree.accounts, (a) => a.email)]
      .map(([email, list]) => ({ email, people: unique(list.map((a) => a.person)) }))
      .filter(({ people }) => people.length === 1),
  );
  return [...groupBy(accounts, (a) => a.email).values()]
    .filter((list) => list.length > 1)
    .map((list) => list.map((a) => a.people[0]));
}

function groupsByIdentity(files) {
  const entries = files.flatMap(({ tree }, file) =>
    tree.people
      .filter(isKnown)
      .map((p) => ({ file, id: p.id, key: identityKey(p), birth_place: p.birth_place })),
  );
  return [...groupBy(entries, (x) => x.key).values()].filter((list) => list.length > 1).flatMap(splitByPlace);
}

/** Anyone who matches two people who do not match each other (e.g. no place against two different ones) is joined with neither. */
function splitByPlace(list) {
  const matching = (x) => list.filter((y) => placesAgree(x, y));
  const clear = list.filter((x) => matching(x).every((a) => matching(x).every((b) => placesAgree(a, b))));
  const groups = [];
  const done = new Set();
  for (const x of clear) {
    if (done.has(x)) continue;
    const group = clear.filter((y) => placesAgree(x, y));
    group.forEach((y) => done.add(y));
    const single = group.filter((a) => group.filter((b) => b.file === a.file).length === 1);
    if (single.length > 1) groups.push(single.map((a) => a.id));
  }
  return groups;
}

/** Groups of IDs of the same people, at most one from each file. E-mail is more reliable than personal data, so it goes first. */
export function matchPeople(files) {
  const fileOf = new Map(files.flatMap(({ tree }, i) => tree.people.map((p) => [p.id, i])));
  const groupOf = new Map();
  for (const ids of [...groupsByEmail(files), ...groupsByIdentity(files)]) {
    const group = unique(ids.flatMap((id) => groupOf.get(id) || [id]));
    if (new Set(group.map((id) => fileOf.get(id))).size === group.length)
      group.forEach((id) => groupOf.set(id, group));
  }
  return unique(groupOf.values());
}
