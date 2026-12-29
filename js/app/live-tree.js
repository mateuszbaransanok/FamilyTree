// The tree shows every change, also those in the open card, which are not on the list to save yet. What is typed shows once the field is left (typing.js).
import { buildIndex, defaultRoot } from '../family/family-index.js';
import { changeMarks, draftChange } from '../person/commit.js';
import { conflictCounts } from '../person/conflicts.js';
import { copyDraft, isDirty, sameDraft } from '../person/draft.js';
import { withDraftRemoval, withRemovedPeople } from '../person/removed-people.js';

/** The people as they would be after leaving the card. Null while something in it needs correcting, such as a half-typed date. */
export function dataWithDraft(app) {
  try {
    const change = draftChange(app);
    return change ? app.store.preview(app.draft.id, change.card) : app.data;
  } catch {
    return null;
  }
}

/** Who the site starts from: me, or the founder when no card has my account. It does not change where people stand. */
export const homeOf = ({ access }, ix) => access.me || defaultRoot(ix);

function drawPeople(app, data, removed) {
  const { tree } = app;
  const ix = buildIndex(withRemovedPeople(data, removed));
  const now = (id) => (id && ix.byId.has(data.canon(id)) ? data.canon(id) : null);
  const removedMe = removed.find(({ id, before }) => before.access.me === id);
  app.live.conflicts = conflictCounts(data);
  tree.update(ix, {
    home: removedMe?.id ?? homeOf(data, ix),
    selected: now(app.selected),
  });
}

/** `isReloaded`: the data are new, so everything is drawn again. */
export function drawLiveTree(app, { isReloaded = false } = {}) {
  const before = isReloaded ? null : app.live;
  const draft = isDirty(app) ? copyDraft(app.draft) : null;
  if (before && sameDraft(before.draft, draft)) return;
  const data = dataWithDraft(app) ?? before?.data ?? app.data;
  const removed = withDraftRemoval(app, data);
  const marks = changeMarks(app, data);
  removed.forEach(({ id }) => marks.set(id, 'removed'));
  app.live = { ...before, draft, data, marks };
  if (data !== before?.data) drawPeople(app, data, removed);
  else if (String([...marks]) !== String([...before.marks])) app.tree.drawCards();
}
