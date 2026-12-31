// The same person entered twice, by the same three rules as between files (match.js): the e-mail address, or the same data, or one
// relative in common when the names and dates do not contradict each other. In different files such entries join on their own.
// Two rows of one file are joined while editing, where someone settles what differs.
import { groupBy } from '../lib/collections.js';
import { canBeSame, firstNameOf, samePerson } from './match.js';

/** Returns a function that tells whether two people have the same parent, partner or child. */
function relativesIn({ parentChild, partnerships }) {
  const relatives = new Map();
  const add = (id, relative) => {
    if (!relatives.has(id)) relatives.set(id, new Set());
    relatives.get(id).add(relative);
  };
  for (const { parent_id: parent, child_id: child } of parentChild) {
    add(child, `parent ${parent}`);
    add(parent, `child ${child}`);
  }
  for (const { a_id: a, b_id: b } of partnerships) {
    add(a, `partner ${b}`);
    add(b, `partner ${a}`);
  }
  return (a, b) => [...(relatives.get(a) ?? [])].some((relative) => relatives.get(b)?.has(relative));
}

/**
 * Who in the tree may be `person`: { twins, isClear }. `isClear`: they are certainly this person. Otherwise someone has to choose,
 * e.g. when a year alone fits two different days. `sources`: positions of the files `person` is in, `email`: the address typed for
 * them, `related`: for someone not in the tree yet, IDs of those who have the same relative.
 * Those from the same file go first, because until they are joined the site cannot tell whom an entry from another file is about.
 */
export function findTwins(
  data,
  person,
  sources,
  { email = '', related, haveRelative = relativesIn(data) } = {},
) {
  const others = data.people.filter((q) => q.id !== person.id);
  const sharedWith = (q) => q.sources.filter((i) => sources.includes(i));
  const canJoin = (q) => sharedWith(q).every((i) => data.files[i].canEdit);
  const owner = email && others.find((q) => q.sources.some((i) => data.emailIn(q.id, i) === email));
  if (owner) return { twins: [owner].filter(canJoin), isClear: true };

  const areRelated = (x, y) => (x === person && related ? related.has(y.id) : haveRelative(x.id, y.id));
  /** Without a first name a relative in common tells nothing: every child of the same parents has one. */
  const areSame = (x, y) =>
    samePerson(x, y) || (!!x.first_name && !!y.first_name && canBeSame(x, y) && areRelated(x, y));
  const same = others.filter((q) => areSame(person, q));
  const all = others.filter((r) => same.includes(r) || same.some((q) => areSame(q, r)));
  const isOne = [person, ...same].every((x) => all.every((r) => r === x || canBeSame(x, r)));
  if (!isOne) return { twins: same.filter(canJoin), isClear: false };
  const near = same.filter((q) => sharedWith(q).length);
  if (near.length) return { twins: near.filter(canJoin), isClear: true };
  return { twins: same, isClear: same.length === 1 };
}

/** The other entries of this person, without those that only may be. */
export function twinsOf(...about) {
  const { twins, isClear } = findTwins(...about);
  return isClear ? twins : [];
}

/** IDs of everyone who is in the tree twice. */
export function peopleTwice(data) {
  const haveRelative = relativesIn(data);
  const named = data.people.filter((p) => p.first_name);
  return [...groupBy(named, firstNameOf).values()]
    .filter((list) => list.length > 1)
    .flatMap((people) =>
      people.filter((p) => twinsOf({ ...data, people }, p, p.sources, { haveRelative }).length),
    )
    .map(({ id }) => id);
}
