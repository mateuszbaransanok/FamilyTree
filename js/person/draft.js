// A draft of the changes in the open card. When the user moves on, it becomes one change on the list to save.
import { FIELDS, TEXT_FIELDS, gravePinOf, gravePinPatch } from '../data/fields.js';
import { showDate } from '../family/dates.js';
import { isDead } from '../family/names.js';
import { pairUp } from './pair-up.js';
import { relationId, splitRelationId } from './relations.js';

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

const ownFiles = (data, p) =>
  saveTargets(data, p)
    .filter((target) => target.canEdit && target.hasPerson)
    .map((target) => target.id);

/** The person is to be removed from every file that can be changed, and added to none. */
export const isLeaving = (data, draft) =>
  !draft.saveTo.size && ownFiles(data, draft.base).every((id) => draft.removeFrom.has(id));

export function removeEverywhere(data, draft) {
  draft.saveTo.clear();
  ownFiles(data, draft.base).forEach((id) => draft.removeFrom.add(id));
}

export function restoreEverywhere(draft) {
  draft.removeFrom.clear();
  draft.initialFiles.forEach((id) => draft.saveTo.add(id));
}

// ---- What a draft is made of ----
/** Changes in relations. They stay also when the entry is linked with another one or that is undone. */
const RELATION_CHOICES = {
  removedRelations: Set,
  /** Relations removed earlier and now coming back: relation → kind. */
  restoredRelations: Map,
  changedKinds: Map,
  /** Relations that only some files have, to be written to the others too. */
  keptRelations: Set,
};
/** Everything chosen in the card besides its fields. All of it is empty at the start, and anything here is a change to save. A new kind of choice needs only a line here. */
const CHOICES = {
  removeFrom: Set,
  /** Fields where one of the different values was chosen. */
  resolved: Set,
  ...RELATION_CHOICES,
};
const CHANGING_PARTS = ['values', 'newPhotos', 'saveTo', ...Object.keys(CHOICES)];

const noChoices = () => Object.fromEntries(Object.entries(CHOICES).map(([key, Kind]) => [key, new Kind()]));
const relationChoices = (draft) =>
  Object.fromEntries(Object.keys(RELATION_CHOICES).map((key) => [key, draft[key]]));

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

export function createDraft(app, p, account = app.access.accounts[p.id] || '') {
  const values = formValues(p, account);
  const defaults = ownFiles(app.data, p);
  return {
    id: p.id,
    base: p,
    initial: { ...values },
    values,
    initialFiles: new Set(defaults),
    saveTo: new Set(defaults),
    newPhotos: {},
    ...noChoices(),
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

// ---- Copies for undoing ----
const entriesOf = (value) =>
  value instanceof Set || value instanceof Map ? [...value] : Object.entries(value);
const sameEntries = (a, b) => {
  const [x, y] = [a, b].map(
    (value) => new Map(entriesOf(value).map((e) => (Array.isArray(e) ? e : [e, true]))),
  );
  return x.size === y.size && [...x].every(([key, value]) => y.has(key) && y.get(key) === value);
};
const copyPart = (value) => {
  if (value instanceof Set) return new Set(value);
  return value instanceof Map ? new Map(value) : { ...value };
};

export const copyDraft = (draft) => ({
  ...draft,
  ...Object.fromEntries(CHANGING_PARTS.map((key) => [key, copyPart(draft[key])])),
});

export const sameDraft = (a, b) =>
  a === b ||
  (!!a &&
    !!b &&
    a.id === b.id &&
    a.link === b.link &&
    CHANGING_PARTS.every((key) => sameEntries(a[key], b[key])));

// ---- Whether anything has changed ----
const isChanged = ({ link, values, initial, newPhotos, ...draft }) =>
  !!link ||
  !sameEntries(values, initial) ||
  Object.keys(newPhotos).length > 0 ||
  Object.keys(CHOICES).some((key) => draft[key].size > 0);

/** Whether there is something to save. */
export const isDirty = (app) =>
  !!app.draft && (isChanged(app.draft) || newTargets(app, app.draft).length > 0);

/** Unlike isDirty, also counts choosing files, which alone gives nothing to save. */
export const isTouched = (draft) =>
  !!draft && (isChanged(draft) || !sameEntries(draft.saveTo, draft.initialFiles));

// ---- Relationships in the draft ----
export const isRemoved = (draft, relation, other) =>
  !!draft?.removedRelations.has(relationId(relation, other));

export function biologicalParentCount(ix, draft) {
  const restored = [...draft.restoredRelations].filter(
    ([key, kind]) => splitRelationId(key)[0] === 'parent' && kind === 'biological',
  );
  const current = ix.parents(draft.id).filter((parent) => {
    const kind = draft.changedKinds.get(relationId('parent', parent)) || ix.parentKind(parent, draft.id);
    return kind === 'biological' && !isRemoved(draft, 'parent', parent);
  });
  return current.length + restored.length;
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
    ...relationChoices(draft),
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
    ...relationChoices(before),
    beforeLink: before,
    linkedValues: { ...next.values },
    link: { id: twin.id, conflicts, sharedFiles },
    resolved: new Set([...resolved, ...before.resolved]),
  };
}
