// People without enough data of their own, told by their relatives. A child has one biological mother and one father, so the parent of the
// same child is the same person, even without a name. There may be many partners and children, so for them the first name has to agree too.
import { parseDate, yearOf } from '../family/dates.js';
import { groupBy } from '../lib/collections.js';
import { fold } from '../lib/text.js';

/** Written in place of a name or a place nobody knows. */
const NO_NAME = /^(n\.? ?n\.?|nieznan[aey]|unknown|\?+)$/;
export const nameKey = (name) => {
  const key = fold(name);
  return NO_NAME.test(key) ? '' : key;
};
/** The same for a man and a woman: Kowalski and Kowalska. Only for showing surnames: people with different endings are never joined. */
export const surnameKey = (surname) => nameKey(surname).replace(/(s|c|dz)ka\b/g, '$1ki');

/** One of the two may be missing or less exact. */
export const agree = (a, b, separator) =>
  !a || !b || a === b || a.startsWith(b + separator) || b.startsWith(a + separator);

function surnamesAgree(p, q) {
  const [birthP, birthQ, nowP, nowQ] = [p.birth_name, q.birth_name, p.last_name, q.last_name].map(nameKey);
  if (birthP && birthQ) return birthP === birthQ;
  if (birthP) return !nowQ || [birthP, nowP].includes(nowQ);
  if (birthQ) return !nowP || [birthQ, nowQ].includes(nowP);
  return !nowP || !nowQ || nowP === nowQ;
}

const datesAgree = (a, b) => agree(yearOf(a), yearOf(b), '-') && agree(parseDate(a), parseDate(b), '-');

/** Nothing that is known about one contradicts the other. */
export const canBeSame = (p, q) =>
  (!p.sex || !q.sex || p.sex === q.sex) &&
  agree(nameKey(p.first_name), nameKey(q.first_name), ' ') &&
  surnamesAgree(p, q) &&
  datesAgree(p.birth_date, q.birth_date) &&
  datesAgree(p.death_date, q.death_date);

const haveNames = (...people) => people.every((p) => nameKey(p.first_name));

function relativesIn(files) {
  const all = (key) => files.flatMap(({ tree }) => tree[key]);
  const byId = new Map(all('people').map((p) => [p.id, p]));
  const biological = groupBy(
    all('parentChild').filter(({ kind }) => kind === 'biological'),
    (link) => link.child_id,
  );
  const allParents = groupBy(all('parentChild'), (link) => link.child_id);
  const children = groupBy(all('parentChild'), (link) => link.parent_id);
  const partners = groupBy(
    all('partnerships').flatMap(({ a_id: a, b_id: b }) => [
      { id: a, other: b },
      { id: b, other: a },
    ]),
    (link) => link.id,
  );
  const people = (links, key) => (links || []).map((link) => byId.get(link[key]));
  return {
    parents: (id) => people(biological.get(id), 'parent_id'),
    allParents: (id) => people(allParents.get(id), 'parent_id'),
    children: (id) => people(children.get(id), 'child_id'),
    partners: (id) => people(partners.get(id), 'other'),
  };
}

/** Goes from everyone already recognised to their relatives, and from those further on. `found`: see grouping() in match.js. */
export function joinByFamily(files, { membersOf, join, groups }) {
  if (files.length < 2) return;
  const { parents, allParents, children, partners } = relativesIn(files);
  const areJoined = (p, q) => membersOf(p.id).includes(q.id);

  /** Those of two lists of parents who are not joined yet, and can only be each other. */
  const sameParents = (ours, theirs) => {
    const [p, q] = [
      [ours, theirs],
      [theirs, ours],
    ].map(([list, others]) => list.filter((x) => !others.some((y) => areJoined(x, y))));
    const isOnly = (list, sex) => list.filter((x) => x.sex === sex).length === 1 && list.every((x) => x.sex);
    const isLeft = p.length === 1 && q.length === 1 && ours.length === 2 && theirs.length === 2;
    return p.flatMap((x) =>
      q
        .filter((y) => isLeft || (x.sex && x.sex === y.sex && isOnly(ours, x.sex) && isOnly(theirs, y.sex)))
        .map((y) => [x, y]),
    );
  };
  /** Of many relatives those with the same name, when it belongs to one person on each side. */
  const sameNames = (ours, theirs) => {
    const fits = (x, y) => haveNames(x, y) && canBeSame(x, y);
    return ours.flatMap((x) => {
      const like = theirs.filter((y) => fits(x, y));
      return like.length === 1 && ours.filter((other) => fits(other, like[0])).length === 1
        ? [[x, like[0]]]
        : [];
    });
  };
  /** Two mothers who cannot be one person do not have one daughter. */
  const haveOtherParents = (p, q) =>
    parents(p.id).some((x) =>
      parents(q.id).some((y) => x.sex && x.sex === y.sex && !areJoined(x, y) && !canBeSame(x, y)),
    );

  const waiting = groups();
  for (let group = waiting.pop(); group; group = waiting.pop())
    group.forEach((a, i) =>
      group.slice(i + 1).forEach((b) => {
        const pairs = [
          ...sameParents(parents(a), parents(b)),
          ...sameNames(allParents(a), allParents(b)),
          ...sameNames(partners(a), partners(b)),
          ...sameNames(children(a), children(b)),
        ];
        for (const [p, q] of pairs)
          if (!areJoined(p, q) && canBeSame(p, q) && !haveOtherParents(p, q) && join([p.id, q.id]))
            waiting.push(membersOf(p.id));
      }),
    );
}
