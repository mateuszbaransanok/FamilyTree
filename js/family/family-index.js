import { parseDate, yearOf } from './dates.js';
import { PARENT_KINDS } from './kinds.js';
import { pairKey, parentKey } from './links.js';
import { byName, isDead } from './names.js';

const FORMER = ['divorced', 'separated', ''];
const SEX_ORDER = { M: 0, F: 1 };
const PARENT_ORDER = Object.keys(PARENT_KINDS);

const birthOf = (p) => parseDate(p.birth_date) || yearOf(p.birth_date) || '9999';

/** Everyone reached from a person step by step. */
export function walker(next) {
  return (id) => {
    const seen = new Set();
    const queue = [...next(id)];
    while (queue.length) {
      const x = queue.pop();
      if (x === id || seen.has(x)) continue;
      seen.add(x);
      queue.push(...next(x));
    }
    return seen;
  };
}

export function buildIndex({ people, parentChild, partnerships }) {
  const byId = new Map(people.map((p) => [p.id, p]));
  const parentsOf = new Map();
  const childrenOf = new Map();
  const partnersOf = new Map();
  const matesOf = new Map(); // also those who only have a child together
  const parentKinds = new Map(parentChild.map((l) => [parentKey(l.parent_id, l.child_id), l.kind]));
  const coupleKinds = new Map(partnerships.map((l) => [pairKey(l.a_id, l.b_id), l.kind]));

  const add = (map, from, to) => {
    if (!byId.has(from) || !byId.has(to)) return;
    if (!map.has(from)) map.set(from, new Set());
    map.get(from).add(to);
  };
  const list = (map, id) => [...(map.get(id) || [])];

  const parentKind = (parent, child) => parentKinds.get(parentKey(parent, child)) || 'biological';
  const kind = (a, b) => coupleKinds.get(pairKey(a, b)) || '';
  /** Over, ended by the death of one of them, or never a relationship. */
  const isFormer = (a, b) => FORMER.includes(kind(a, b)) || isDead(byId.get(a)) !== isDead(byId.get(b));
  const parentRank = (parent, child) => PARENT_ORDER.indexOf(parentKind(parent, child));
  const sexRank = (id) => SEX_ORDER[byId.get(id).sex] ?? 2;
  const byBirth = (a, b) => {
    const [p, q] = [byId.get(a), byId.get(b)];
    if (birthOf(p) === birthOf(q)) return byName(p, q);
    return birthOf(p) < birthOf(q) ? -1 : 1;
  };

  for (const { parent_id: parent, child_id: child } of parentChild) {
    add(parentsOf, child, parent);
    add(childrenOf, parent, child);
  }
  for (const { a_id: a, b_id: b } of partnerships) {
    for (const map of [partnersOf, matesOf]) {
      add(map, a, b);
      add(map, b, a);
    }
  }

  const raiseTogether = (a, b, child) =>
    a !== b && parentKind(a, child) === parentKind(b, child) && parentKind(a, child) !== 'step';
  for (const [child, ids] of parentsOf)
    for (const a of ids) for (const b of ids) if (raiseTogether(a, b, child)) add(matesOf, a, b);

  const parents = (id) =>
    list(parentsOf, id).sort((a, b) => parentRank(a, id) - parentRank(b, id) || sexRank(a) - sexRank(b));
  const currentLast = (map) => (id) =>
    list(map, id).sort((a, b) => isFormer(id, b) - isFormer(id, a) || byBirth(a, b));
  const partners = currentLast(partnersOf);
  const mates = currentLast(matesOf);
  const isParent = (parent, child) => !!parentsOf.get(child)?.has(parent);

  return {
    byId,
    parents,
    /** Only those whose relationship someone entered. */
    partners,
    /** Partners and everyone with a child together. */
    mates,
    children: (id) => list(childrenOf, id).sort(byBirth),
    siblings: (id) => {
      const all = new Set(list(parentsOf, id).flatMap((parent) => list(childrenOf, parent)));
      all.delete(id);
      return [...all].sort(byBirth);
    },
    /** '' when they only have a child together. */
    kind,
    isFormer,
    parentKind,
    biological: (id) => parents(id).filter((parent) => parentKind(parent, id) === 'biological'),
    together: (a, b, child) => isParent(a, child) && isParent(b, child) && raiseTogether(a, b, child),
    /** The partner the child is placed under in the tree. */
    otherParent: (id, child) => {
      const mine = parentKind(id, child);
      const score = (p) => (mine !== 'step' && parentKind(p, child) === mine ? -1 : parentRank(p, child));
      return mates(id)
        .filter((p) => isParent(p, child))
        .sort((a, b) => score(a) - score(b))[0];
    },
    descendants: walker((id) => list(childrenOf, id)),
    ancestors: walker((id) => list(parentsOf, id)),
  };
}

/** The founder: whoever has the most descendants among those without parents. */
export function defaultRoot(ix) {
  let best = null;
  let most = -1;
  for (const id of ix.byId.keys()) {
    if (ix.parents(id).length) continue;
    const count = ix.descendants(id).size;
    if (count > most) {
      most = count;
      best = id;
    }
  }
  return best ?? ix.byId.keys().next().value ?? null;
}
