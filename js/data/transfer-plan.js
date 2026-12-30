// What copying people between files or removing them would change. The window shows this, and transfer.js does it.
// `tree`: merged files, as from the store. Files are referred to by their position on the list.
import { linkEnds, linkKey } from '../family/links.js';
import { unique } from '../lib/collections.js';
import { FIELD_NAMES, equal, fillFrom, valueOf } from './fields.js';
import { isKnown } from './match.js';

const linksOf = ({ parentChild, partnerships }) => [...parentChild, ...partnerships];

// ---- Copying ----
/** Someone's card made of a few files: the first one that knows something decides, and a more exact value goes before a less exact one. */
function cardFrom(copies) {
  const [first, ...others] = copies;
  const card = { ...first };
  others.forEach((copy) => fillFrom(card, card, copy));
  return card;
}

/** The kind of a relationship in one of the files that have it. */
function kindIn({ kindDiffs }, link, file) {
  const [a, b] = linkEnds(link);
  const isParent = 'parent_id' in link;
  const other = kindDiffs.find(
    (diff) =>
      diff.file === file &&
      (diff.relation === 'parent') === isParent &&
      [diff.a, diff.b].includes(a) &&
      [diff.a, diff.b].includes(b),
  );
  return other?.kind ?? link.kind;
}

/** Those of `added` who can be recognised neither on their own nor by a relative who `isThere` too. */
function withoutHelp(tree, added, isThere) {
  const isRecognizable = knownIn(tree);
  const pairs = linksOf(tree)
    .map(linkEnds)
    .filter((pair) => pair.every(isThere));
  const left = new Set(added.filter((id) => !isRecognizable(id)));
  let count;
  do {
    count = left.size;
    for (const [a, b] of pairs) if (left.has(a) !== left.has(b)) left.delete(left.has(a) ? a : b);
  } while (left.size < count);
  return [...left];
}

/**
 * Copying to the file `i`. `order`: files the data comes from, the most important first. The file `i` counts too, at the end unless it is among them.
 * Returns:
 * `added`: people who are not there yet,
 * `cards`: person → their card after copying, for those who are new or whose card changes,
 * `changes`: [{ id, field, from, to }] for those who are there already; an address is the field "account",
 * `separate`: people who will be two in the tree, because nothing tells that both entries are one person,
 * `related`: relationships it gets between people who are there, `rekinded`: [{ link, kind }], those of another kind there.
 */
export function planCopy(tree, ids, order, i) {
  const { byId, holders } = tree;
  const chosen = new Set(ids);
  const isIn = (id) => byId.get(id).sources.includes(i);
  const inOrder = (files) => {
    const listed = [...order, i].filter((file, at, all) => files.includes(file) && all.indexOf(file) === at);
    return listed.length ? listed : files;
  };
  const plan = { added: [], cards: new Map(), changes: [], related: [], rekinded: [], separate: [] };
  for (const id of ids) {
    const files = inOrder(byId.get(id).sources);
    const card = cardFrom(files.map((file) => tree.copy(id, file)));
    const email = files.map((file) => tree.emailIn(id, file)).find(Boolean) || '';
    if (!isIn(id)) {
      plan.added.push(id);
      plan.cards.set(id, card);
      if (email) plan.changes.push({ id, field: 'account', from: '', to: email });
      continue;
    }
    const now = tree.copy(id, i);
    const before = plan.changes.length;
    for (const field of FIELD_NAMES) {
      const [from, to] = [now, card].map((p) => valueOf(p, field));
      if (to && !equal(field, from, to)) plan.changes.push({ id, field, from, to });
    }
    if (plan.changes.length > before) plan.cards.set(id, card);
    const old = tree.emailIn(id, i);
    if (email && email !== old) plan.changes.push({ id, field: 'account', from: old, to: email });
  }
  const isThere = (id) => isIn(id) || chosen.has(id);
  plan.separate = withoutHelp(tree, plan.added, isThere);
  for (const link of linksOf(tree)) {
    const ends = linkEnds(link);
    if (!ends.some((id) => chosen.has(id)) || !ends.every(isThere)) continue;
    const files = holders.get(linkKey(link));
    const kind = kindIn(tree, link, inOrder(files)[0]);
    const hasLink = files.includes(i);
    if (!hasLink && ends.every(isIn)) plan.related.push(link);
    if (kind !== (hasLink ? kindIn(tree, link, i) : link.kind)) plan.rekinded.push({ link, kind });
  }
  return plan;
}

/** How many of the people who are already in the file change there. */
export const updatedIn = ({ added, changes }) => {
  const isNew = new Set(added);
  return unique(changes.map(({ id }) => id)).filter((id) => !isNew.has(id));
};
export const isCopying = ({ added, changes, related, rekinded }) =>
  added.length + changes.length + related.length + rekinded.length > 0;

// ---- Removing ----
/** Whom the site can recognise in two files without the help of relatives. */
function knownIn({ byId, accounts }) {
  const withEmail = new Set(accounts.values());
  return (id) => withEmail.has(id) || isKnown(byId.get(id));
}

/**
 * Removing people from the files `from`. A relationship needs both people in one file, so someone related there to people who are not chosen
 * holds the files together. `stays(id)`: whether such a person is left there. Returns:
 * `connecting`: person → { relatives, helper }: who would lose which relatives. `helper`: a relative who stays with them, because without
 * them the site would not know that it is one person. Only for people who are also in another file: the others would not move, but stay,
 * `staying`: file → people left there, `gone`: people who will be in no file,
 * `lost`: pairs whose relationship no file will have, without those who are gone.
 */
export function planRemoval(tree, ids, from, stays = () => true) {
  const { byId, holders } = tree;
  const chosen = new Set(ids);
  const isRecognizable = knownIn(tree);
  const sourcesOf = (id) => byId.get(id).sources;
  const isElsewhere = (id) => sourcesOf(id).some((i) => !from.includes(i));
  const links = linksOf(tree)
    .map((link) => ({ link, pair: linkEnds(link), files: holders.get(linkKey(link)) }))
    .filter(({ pair }) => pair.some((id) => chosen.has(id)));

  const places = new Map(); // person → files where they hold something
  const connecting = new Map();
  for (const { pair, files } of links) {
    if (!files.every((i) => from.includes(i)) || pair.every((id) => chosen.has(id))) continue;
    const [id, relative] = chosen.has(pair[0]) ? pair : [pair[1], pair[0]];
    if (!isElsewhere(id)) continue;
    if (!connecting.has(id)) connecting.set(id, { relatives: [], helper: null });
    connecting.get(id).relatives.push(relative);
    places.set(id, unique([...(places.get(id) || []), ...files]));
  }

  /** Someone recognised on their own, related to this person both in a file they stay in and in another one. */
  const helperOf = (id) => {
    const near = links
      .filter(
        ({ pair, files }) =>
          pair.includes(id) &&
          files.some((i) => places.get(id).includes(i)) &&
          files.some((i) => !from.includes(i)),
      )
      .map(({ link, pair }) => ({ id: pair.find((x) => x !== id), isChild: link.parent_id === id }))
      .filter((relative) => isRecognizable(relative.id));
    if (near.some((relative) => !chosen.has(relative.id))) return null;
    return (near.find(({ isChild }) => isChild) ?? near[0])?.id ?? null;
  };
  const staying = new Map(from.map((i) => [i, new Set()]));
  for (const [id, about] of connecting) {
    if (!isRecognizable(id)) about.helper = helperOf(id);
    if (!stays(id)) continue;
    for (const i of places.get(id))
      for (const x of [id, about.helper]) if (x && sourcesOf(x).includes(i)) staying.get(i).add(x);
  }

  const isLeft = (id, i) => !chosen.has(id) || !from.includes(i) || staying.get(i).has(id);
  const gone = ids.filter((id) => !sourcesOf(id).some((i) => isLeft(id, i)));
  const lost = links
    .filter(({ pair, files }) => !files.some((i) => pair.every((id) => isLeft(id, i))))
    .map(({ pair }) => pair)
    .filter((pair) => !pair.some((id) => gone.includes(id)));
  const removedFrom = (i) => ids.filter((id) => sourcesOf(id).includes(i) && !isLeft(id, i));
  return { connecting, staying, gone, lost, removedFrom };
}
