// Someone being added turned out to be in the tree already. No second entry is made: what was typed goes to the card of that person.
import { FIELD_NAMES, PHOTO_FIELDS, equal, fillFrom, knowsLess, valueOf } from '../data/fields.js';
import { MAX_TEXT, joinNotes } from '../data/tree-format.js';
import { lower } from '../lib/text.js';
import { commitDraft } from './commit.js';
import { conflictsOf, copiesOf, valueGroups } from './conflicts.js';
import { createDraft } from './draft.js';

/** Field → different values: those from the files, and the typed one last. A value that is only less exact is not a different one. */
function typedConflicts({ data, access }, p, typed, bio) {
  const known = conflictsOf(data, p.id);
  const groupsOf = (field) => known.get(field) ?? valueGroups(data, p, copiesOf(data, p), field);
  const withTyped = (groups, value) =>
    groups.some((group) => equal(group.value, value))
      ? groups
      : [...groups, { value, files: [], spots: [], isTyped: true }];
  const differs = (field) => {
    const [mine, other] = [p, typed].map((x) => valueOf(x, field));
    if (field === 'bio') return bio.length > MAX_TEXT;
    return !equal(mine, other) && !knowsLess(field, other, mine) && !knowsLess(field, mine, other);
  };
  const conflicts = new Map(
    FIELD_NAMES.filter(differs).map((field) => [field, withTyped(groupsOf(field), valueOf(typed, field))]),
  );
  const [account, email] = [access.accounts[p.id] || '', lower(typed.account)];
  if (account && email && account !== email)
    conflicts.set(
      'account',
      withTyped(known.get('account') ?? [{ value: account, files: p.sources, spots: [] }], email),
    );
  return conflicts;
}

/** The card of `p` where the typed data fill the empty fields. `typed`: conflicts to settle or to leave as they are in the tree. */
export function typedDraft(app, p, { person, sharing }) {
  const bio = joinNotes(p.bio, person.bio) || '';
  const conflicts = typedConflicts(app, p, person, bio);
  const card = { ...p };
  fillFrom(card, p, person);
  if (!conflicts.has('bio')) card.bio = bio;
  const account = app.access.accounts[p.id] || lower(person.account);
  const draft = createDraft(app, p);
  const filled = createDraft(app, card, account).values;
  const newPhotos = PHOTO_FIELDS.filter((field) => !p[field] && person[field]);
  return {
    ...draft,
    values: {
      ...filled,
      ...Object.fromEntries(PHOTO_FIELDS.map((field) => [field, draft.initial[field]])),
      ...(sharing?.share && account === lower(person.account) ? sharing : {}),
    },
    newPhotos: Object.fromEntries(newPhotos.map((field) => [field, person[field]])),
    typed: conflicts,
  };
}

/**
 * Adds the typed data to the person `known` (ID). Their card opens only when something has to be settled, or when no relative
 * was being added (`isAlone`), because then there is no other card to go back to.
 */
export async function addTyped(app, known, relative, { isAlone }) {
  const id = app.data.canon(known);
  const back = isAlone ? id : app.selected;
  if (app.access.editable.has(id)) {
    app.draft = typedDraft(app, app.ix.byId.get(id), relative);
    if (app.draft.typed.size) {
      app.selected = id;
      app.goTo(id);
      return;
    }
    const isChanged = commitDraft(app);
    app.draft = null;
    app.selected = back;
    if (isChanged) await app.reload();
  }
  if (isAlone) app.goTo(id);
}
