// People removed since the last save. They stay in the tree, marked with a red bin, so that they can be opened and restored.
import { mergeTrees } from '../data/merge.js';
import { relationKey } from '../family/links.js';
import { createDraft } from './draft.js';

/** ID → { id, step, before }: the change that removed the person, and the people from just before it. */
export function removedPeople(store, data) {
  const removed = store.removals().map(({ step, before }) => ({ id: before.canon(step.id), step, before }));
  return new Map(
    removed.filter(({ id }) => !data.byId.has(data.canon(id))).map((entry) => [entry.id, entry]),
  );
}

/** Also the one whose removal is still in the open card. `data`: the people without them. */
export function withDraftRemoval(app, data) {
  const { draft, removed = new Map() } = app;
  if (!draft || data.byId.has(data.canon(draft.id))) return [...removed.values()];
  return [...removed.values(), { id: draft.id, before: app.data }];
}

/** Where the person stood on the list, so that the tree stays as it was. */
function placeOf(people, { id, before }) {
  const order = before.people.map((p) => p.id);
  const previous = order.slice(0, order.indexOf(id)).findLast((x) => people.some((p) => p.id === x));
  return people.findIndex((p) => p.id === previous) + 1;
}

/** The people to draw: `data` with the removed ones and their relations. Joined like files, so nobody gets a third biological parent. */
export function withRemovedPeople(data, removed) {
  if (!removed.length) return data;
  const people = [...data.people];
  for (const entry of removed) people.splice(placeOf(people, entry), 0, entry.before.byId.get(entry.id));
  const known = new Set(people.map((p) => p.id));
  const linksOf = ({ id, before }, list, [from, to]) =>
    before[list]
      .map((link) => ({ ...link, [from]: data.canon(link[from]), [to]: data.canon(link[to]) }))
      .filter((link) => [link[from], link[to]].includes(id) && known.has(link[from]) && known.has(link[to]));
  const { parentChild, partnerships } = data;
  const trees = [
    { people, parentChild, partnerships, accounts: [] },
    ...removed.map((entry) => ({
      people: [],
      parentChild: linksOf(entry, 'parentChild', ['parent_id', 'child_id']),
      partnerships: linksOf(entry, 'partnerships', ['a_id', 'b_id']),
      accounts: [],
    })),
  ];
  return mergeTrees(
    trees.map((tree) => ({ tree })),
    [],
  );
}

/** The person's relatives who are to be removed. */
export const removedRelatives = ({ removed = new Map() }, id, relation) =>
  [...removed.values()]
    .filter((entry) => entry.before.holders.has(relationKey(relation, entry.before.canon(id), entry.id)))
    .map((entry) => entry.before.byId.get(entry.id));

/** The card as it was when the person was removed: taken out of the same files. */
export function removalDraft(app, id, files) {
  const draft = createDraft(app, app.ix.byId.get(id));
  for (const file of files) {
    draft.removeFrom.add(file);
    draft.saveTo.delete(file);
  }
  return draft;
}
