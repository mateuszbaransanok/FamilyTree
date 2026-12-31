import { coupleLink, linkEnds, linkKey, pairKey, parentKey, parentLink } from '../family/links.js';
import { unique } from '../lib/collections.js';
import { FIELD_NAMES, equal, fillFrom, isUnknown, valueOf } from './fields.js';
import { matchPeople } from './match.js';
import { numberOf } from './tree-format.js';

/** A person gets the ID from the topmost file they are in. */
function canonicalIds(files, same) {
  const groupOf = new Map();
  for (const ids of same) {
    const group = unique(ids.flatMap((id) => groupOf.get(id) || [id]));
    group.forEach((id) => groupOf.set(id, group));
  }
  const first = new Map();
  for (const { tree } of files)
    for (const { id } of tree.people)
      for (const other of groupOf.get(id) || [id]) if (!first.has(other)) first.set(other, id);
  return (id) => first.get(id) ?? id;
}

function mergePeople(files, canon) {
  const byId = new Map();
  const rows = files.map(() => new Map());
  files.forEach(({ tree }, file) => {
    for (const copy of tree.people) {
      const id = canon(copy.id);
      const person = byId.get(id);
      rows[file].set(id, [...(rows[file].get(id) || []), copy.id]);
      if (person) {
        if (!person.sources.includes(file)) person.sources.push(file);
        fillFrom(person, person, copy);
      } else byId.set(id, { ...copy, id, home: file, sources: [file] });
    }
  });
  const local = rows.map((own) => new Map([...own].map(([id, [first]]) => [id, first])));
  return { byId, local, rows };
}

function mergeRelations(files, canon) {
  const holders = new Map();
  const kinds = new Map();
  const parentsOf = new Map();
  const parentChild = [];
  const partnerships = [];
  const skipped = [];
  const kindDiffs = [];

  const isAncestorOrSelf = (target, id, seen = new Set()) => {
    if (id === target) return true;
    if (seen.has(id)) return false;
    seen.add(id);
    return (parentsOf.get(id) || []).some((l) => isAncestorOrSelf(target, l.parent_id, seen));
  };
  const cannotBeParent = (parent, child, kind) => {
    const biological = (parentsOf.get(child) || []).filter((l) => l.kind === 'biological');
    return (kind === 'biological' && biological.length >= 2) || isAncestorOrSelf(child, parent);
  };
  /** Returns true for the first occurrence of a relationship. */
  const claim = (key, file, link) => {
    const owners = holders.get(key);
    if (!owners) {
      holders.set(key, [file]);
      kinds.set(key, link.kind);
      return true;
    }
    if (!owners.includes(file)) owners.push(file);
    if (kinds.get(key) !== link.kind) kindDiffs.push({ ...link, file });
    return false;
  };

  const addParent = (link, file) => {
    const parent = canon(link.parent_id);
    const child = canon(link.child_id);
    const { kind } = link;
    const key = parentKey(parent, child);
    if (!holders.has(key) && cannotBeParent(parent, child, kind)) skipped.push({ parent, child, kind, file });
    else if (claim(key, file, { relation: 'parent', a: parent, b: child, kind })) {
      const merged = parentLink(parent, child, kind);
      parentsOf.set(child, [...(parentsOf.get(child) || []), merged]);
      parentChild.push(merged);
    }
  };
  const addCouple = (link, file) => {
    const a = canon(link.a_id);
    const b = canon(link.b_id);
    const { kind } = link;
    if (a !== b && claim(pairKey(a, b), file, { relation: 'partner', a, b, kind }))
      partnerships.push(coupleLink(a, b, kind));
  };
  files.forEach(({ tree }, file) => {
    tree.parentChild.forEach((link) => addParent(link, file));
    tree.partnerships.forEach((link) => addCouple(link, file));
  });
  return { parentChild, partnerships, holders, skipped, kindDiffs };
}

function mergeAccounts(files, canon) {
  const accounts = new Map();
  for (const { tree } of files)
    for (const { email, person } of tree.accounts)
      if (!accounts.has(email)) accounts.set(email, canon(person));
  return accounts;
}

/** Relationships that some file lacks although it has both people: [{ relation, a, b, files }]. The tree shows them anyway. */
export function relationGaps({ parentChild, partnerships, holders, local, skipped }) {
  const isSkipped = (file, { parent_id: parent, child_id: child }) =>
    skipped.some((s) => s.file === file && s.parent === parent && s.child === child);
  const gapOf = (relation, link) => {
    const [a, b] = linkEnds(link);
    const owners = holders.get(linkKey(link));
    const files = local.flatMap((ids, file) =>
      ids.has(a) && ids.has(b) && !owners.includes(file) && !isSkipped(file, link) ? [file] : [],
    );
    return files.length ? [{ relation, a, b, files }] : [];
  };
  return [
    ...parentChild.flatMap((link) => gapOf('parent', link)),
    ...partnerships.flatMap((link) => gapOf('partner', link)),
  ];
}

/**
 * Merges files into one tree. When they differ, the file higher on the list wins. A person may have several entries in one file:
 * `rows` holds all of them, and `local` the first one, to which new relationships go. `same`: groups of IDs of the same people.
 */
export function mergeTrees(files, same = matchPeople(files)) {
  const canon = canonicalIds(files, same);
  const { byId, local, rows } = mergePeople(files, canon);
  return {
    people: [...byId.values()],
    byId,
    local,
    rows,
    canon,
    accounts: mergeAccounts(files, canon),
    ...mergeRelations(files, canon),
  };
}

/** The person as written in one file, without filling gaps from the others. */
export const copyOf = (files, merged, file, id) =>
  files[file].tree.people.find((p) => p.id === merged.local[file].get(id));

/** Every entry of a person: [{ file, copy }]. Several of one file are to become one row, where a value fills the empty place. */
export const copiesIn = (files, { rows }, { id, sources }) =>
  sources.flatMap((file) => {
    const own = rows[file].get(id);
    return files[file].tree.people.filter((p) => own.includes(p.id)).map((copy) => ({ file, copy }));
  });

/** An empty place in one entry says nothing when another entry of the same file fills it. */
export const isFilledIn = (copies, { file, copy }, field) =>
  isUnknown(copy, field) &&
  copies.some((other) => other.file === file && other.copy !== copy && valueOf(other.copy, field));

/** The addresses of one person that differ. A missing one is no difference, because an address is often only in one of the files. */
function accountDifferences(files, { people, rows }) {
  return people.flatMap(({ id, sources }) => {
    const known = sources.flatMap((file) =>
      files[file].tree.accounts
        .filter(({ person }) => rows[file].get(id).includes(person))
        .map(({ email }) => ({ file, email })),
    );
    const mine = known[0]?.email;
    return known
      .filter(({ email }) => email !== mine)
      .map(({ file, email }) => ({ id, file, field: 'account', mine, theirs: email }));
  });
}

/** What the entries hold differently from the screen (`theirs`), also when they lack it (`theirs` empty). Each is a conflict. */
export function differences(files, merged) {
  const inFields = merged.people.flatMap((p) => {
    const copies = copiesIn(files, merged, p);
    return copies.flatMap((entry) =>
      FIELD_NAMES.flatMap((field) => {
        const [mine, theirs] = [p, entry.copy].map((x) => valueOf(x, field));
        if (!mine || equal(mine, theirs) || isFilledIn(copies, entry, field)) return [];
        return [{ id: p.id, file: entry.file, nr: numberOf(entry.copy.id), field, mine, theirs }];
      }),
    );
  });
  return [...inFields, ...accountDifferences(files, merged)];
}
