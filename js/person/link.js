// Linking two people while editing: their entries show as those of one person, whose card asks for the data that differ.
// Separating is the other way round: only the entry in one file gets other data, so that it is no longer recognised as the same person.
import { conflictsOf, copiesOf } from './conflicts.js';
import { createDraft, isUnsettled, ownFiles } from './draft.js';
import { numberOf } from '../data/tree-format.js';
import { fullName } from '../family/names.js';
import { inputOf } from './labels.js';
import { RELATIONS, kindOf, relationId, relatives } from './relations.js';

/** What tells who someone is, in the order in which it is asked for. */
const ASKED = ['first_name', 'birth_name', 'birth_date', 'last_name', 'death', 'sex'];

/** `split`: { file, row, number, name }: the entry `row` in the file `file`, named `name`, alone gets the changes. `number`: its ID as the sheet shows it. */
async function show(app, { link = null, split = null, selected }) {
  app.store.keepShown();
  app.draft = link && { link };
  app.selected = selected;
  await app.reload({
    onRead: () => {
      const p = app.data.byId.get(app.data.canon(selected));
      if (link) app.draft = { ...createDraft(app, p), link };
      else if (split && p) app.draft = splitDraft(app, p, split);
      else return;
      app.selected = app.draft.id;
    },
  });
  app.panel.scrollTop = 0;
}

/** Kinds of all relations of someone, by relationId. */
const kindsNow = (ix, id) =>
  Object.fromEntries(
    Object.keys(RELATIONS).flatMap((relation) =>
      relatives(ix, id, relation).map((other) => [
        relationId(relation, other),
        kindOf(ix, id, relation, other),
      ]),
    ),
  );

/** `rows`, `kinds`: the entries and relations of the person it started from, whose values are first to choose from. The changes made so far on the open card are kept first. Someone new is in the tree from then on. */
export async function linkWith(app, other) {
  const { draft } = app;
  if (draft) draft.isLinking = true; // so that leaving the card does not ask about similar people
  await app.leaving(async () => {
    const ids = [app.selected, other].map((id) => app.current(id));
    if (!ids.every(Boolean) || ids[0] === ids[1]) return;
    const [first, second] = ids.map((id) => app.ix.byId.get(id));
    const rows = copiesOf(app.data, first).map(({ copy }) => copy.id);
    await show(app, {
      link: { ids, name: fullName(second), rows, kinds: kindsNow(app.ix, first.id) },
      selected: first.id,
    });
  });
  if (draft) draft.isLinking = false; // the card stays open when something in it needs correcting
}

export const cancelLink = (app) => show(app, { selected: app.draft.link.ids[0] });

/** The field to point at when the two still differ in something that tells who they are. */
export function fieldToSettle({ data, draft }) {
  const conflicts = conflictsOf(data, draft.id);
  const field = ASKED.find((name) => conflicts.has(name) && isUnsettled(draft, name));
  return inputOf(field ?? 'birth_date');
}

// ---- Separating ----
/** The entries that may get other data: every one in the files that may be edited, also two in one file. `number`: the ID from the sheet, only where the file has another entry to tell this one from. */
export function splitChoices(data, p) {
  const entries = copiesOf(data, p);
  const isCrowded = (i) => entries.filter(({ file }) => file === i).length > 1;
  return entries
    .filter(({ file }) => data.files[file].canEdit)
    .map(({ file, copy }) => ({
      copy,
      file: data.files[file].id,
      row: copy.id,
      number: isCrowded(file) ? (numberOf(copy.id) ?? copy.id) : undefined,
      name: data.files[file].name,
    }));
}

/** Someone with more than one entry, of which one at least may be edited. */
export const canSplit = (data, p) => copiesOf(data, p).length > 1 && ownFiles(data, p).length > 0;

/** The card shows the person as written in that one entry. */
function splitDraft(app, p, split) {
  const { data } = app;
  const i = data.files.findIndex(({ id }) => id === split.file);
  const { copy } = copiesOf(data, p).find((entry) => entry.file === i && entry.copy.id === split.row);
  const view = { ...p, ...copy, id: p.id, sources: p.sources };
  const account = data.emailIn(p.id, i, copy.id);
  return { ...createDraft(app, view, account), split };
}

export const startSplit = (app, split) => app.leaving(() => show(app, { split, selected: app.selected }));

export const cancelSplit = (app) => show(app, { selected: app.draft.id });

/** After `card`, whether the entry is still recognised as the same person as another one: { data, person } after it, or null. */
export function stillOne(app, card) {
  const { draft } = app;
  const after = app.store.preview(draft.id, card);
  const i = after.files.findIndex(({ id }) => id === draft.split.file);
  const person = after.people.find((p) =>
    after.copiesOf(p).some(({ file, copy }) => file === i && copy.id === draft.split.row),
  );
  return person?.sources.length > 1 ? { data: after, person } : null;
}
