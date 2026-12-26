// A draft of the changes in the open card. When the user moves on, it becomes one change on the list to save.
import { FIELDS, TEXT_FIELDS, gravePinOf, gravePinPatch } from '../data/fields.js';
import { showDate } from '../family/dates.js';
import { isDead } from '../family/names.js';
import { pairUp } from './pair-up.js';

/** Files the person is in, and those they can be added to. */
export const saveTargets = (data, p) =>
  data.files
    .map(({ id, name, canEdit }, index) => ({
      index,
      id,
      name,
      canEdit,
      hasPerson: p.sources.includes(index),
    }))
    .filter((target) => target.canEdit || target.hasPerson);

function formValues(p, account) {
  return {
    ...Object.fromEntries(TEXT_FIELDS.map((key) => [key, p[key] || ''])),
    birth_date: showDate(p.birth_date),
    death_date: showDate(p.death_date),
    sex: p.sex || '',
    deceased: isDead(p),
    ...gravePinPatch(gravePinOf(p)),
    photo: p.photo || '',
    grave_photo: p.grave_photo || '',
    account,
  };
}

function createDraft(app, p, account = app.access.accounts[p.id] || '') {
  const values = formValues(p, account);
  const defaults = saveTargets(app.data, p).filter((target) => target.canEdit && target.hasPerson);
  return {
    id: p.id,
    base: p,
    initial: { ...values },
    values,
    saveTo: new Set(defaults.map((target) => target.id)),
    removeFrom: new Set(),
    /** Fields where one of the different values was chosen. */
    resolved: new Set(),
    newPhotos: {},
    removedRelations: new Set(),
    changedKinds: new Map(),
  };
}

/** Someone who is not in the tree yet. */
export function blankPerson(known = {}) {
  const values = { ...formValues({}, ''), ...known };
  return { base: {}, initial: { ...values }, values, newPhotos: {} };
}

/** The draft of the person whose card is open. */
export function draftOf(app, id) {
  if (app.draft?.id !== id) app.draft = createDraft(app, app.ix.byId.get(id));
  return app.draft;
}

export const newTargets = (app, draft) =>
  saveTargets(app.data, draft.base).filter((target) => !target.hasPerson && draft.saveTo.has(target.id));

export const isDirty = (app) => {
  const { draft } = app;
  if (!draft) return false;
  const { values, initial, link, newPhotos } = draft;
  return (
    !!link ||
    Object.keys(values).some((key) => values[key] !== initial[key]) ||
    Object.keys(newPhotos).length > 0 ||
    [draft.removedRelations, draft.changedKinds, draft.resolved, draft.removeFrom].some((x) => x.size > 0) ||
    newTargets(app, draft).length > 0
  );
};

// ---- Relationships in the draft ----
export const relationId = (relation, other) => `${relation} ${other}`;
export const splitRelationId = (key) => key.split(' ');
export const isRemoved = (draft, relation, other) =>
  !!draft?.removedRelations.has(relationId(relation, other));

export function biologicalParentCount(ix, draft) {
  return ix.parents(draft.id).filter((parent) => {
    const kind = draft.changedKinds.get(relationId('parent', parent)) || ix.parentKind(parent, draft.id);
    return kind === 'biological' && !isRemoved(draft, 'parent', parent);
  }).length;
}

// ---- Linking with another entry ----
/** The draft from before linking, together with what was changed after it. */
export function unlinkedDraft(draft) {
  const before = draft.beforeLink || draft;
  const start = draft.linkedValues || draft.initial;
  const resolvedKeys = new Set([...draft.resolved].flatMap((field) => FIELDS[field] || [field]));
  const typed = Object.entries(draft.values).filter(
    ([key, value]) => value !== start[key] && !resolvedKeys.has(key),
  );
  return {
    ...before,
    values: { ...before.values, ...Object.fromEntries(typed) },
    newPhotos: draft.newPhotos,
    removedRelations: draft.removedRelations,
    changedKinds: draft.changedKinds,
  };
}

/** Ordinary editing where the differences between entries show below the fields. The entries join once the card is left. */
export function linkedDraft(app, draft, twin) {
  const before = unlinkedDraft(draft);
  const p = app.ix.byId.get(draft.id);
  const { card, conflicts, sharedFiles, resolved, account } = pairUp(app.data, app.access.accounts, p, twin);
  const next = createDraft(app, card, account);
  const changed = Object.entries(before.values).filter(([key, value]) => value !== before.initial[key]);
  Object.assign(next.values, Object.fromEntries(changed));
  newTargets(app, before).forEach((target) => next.saveTo.add(target.id));
  return {
    ...next,
    newPhotos: before.newPhotos,
    removedRelations: before.removedRelations,
    changedKinds: before.changedKinds,
    beforeLink: before,
    linkedValues: { ...next.values },
    link: { id: twin.id, conflicts, sharedFiles },
    resolved: new Set([...resolved, ...before.resolved]),
  };
}
