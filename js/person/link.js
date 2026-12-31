// Linking two people while editing: their entries show as those of one person, whose card asks for the data that differ.
import { conflictsOf, copiesOf } from './conflicts.js';
import { createDraft, isUnsettled } from './draft.js';
import { fullName } from '../family/names.js';
import { inputOf } from './labels.js';
import { RELATIONS, kindOf, relationId, relatives } from './relations.js';

/** What tells who someone is, in the order in which it is asked for. */
const ASKED = ['first_name', 'birth_name', 'birth_date', 'last_name', 'death', 'sex'];

async function show(app, { link = null, selected }) {
  app.store.keepShown();
  app.draft = link && { link };
  app.selected = selected;
  await app.reload({
    onRead: () => {
      if (!link) return;
      app.draft = { ...createDraft(app, app.data.byId.get(app.data.canon(selected))), link };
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
