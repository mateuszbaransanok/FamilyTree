// A draft of the changes in the open card. When the user moves on, it becomes one change on the list to save.
import { FIELDS, TEXT_FIELDS, gravePinOf, gravePinPatch } from '../data/fields.js';
import { shareWaiting } from '../files/share-on-save.js';
import { showDate } from '../family/dates.js';
import { extraBiological } from '../family/kinds.js';
import { isDead } from '../family/names.js';
import { pairUp } from './pair-up.js';
import { relationId, splitRelationId } from './relations.js';

export const filesOf = (data, p) => p.sources.map((i) => data.files[i].id);

/** IDs of the files with the person that may be edited. Every change of their card goes to all of them. */
export const ownFiles = (data, p) =>
  p.sources
    .map((i) => data.files[i])
    .filter((file) => file.canEdit)
    .map((file) => file.id);

/** The person is to be removed from every file that may be edited. */
export const isLeaving = (draft) => draft.removeFrom.size > 0;

export const removeEverywhere = (data, draft) =>
  ownFiles(data, draft.base).forEach((id) => draft.removeFrom.add(id));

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
/** `files` and `filled` are only of someone new, see new-draft.js. */
const CHANGING_PARTS = ['values', 'newPhotos', 'files', 'filled', ...Object.keys(CHOICES)];
const partsOf = (draft) => CHANGING_PARTS.filter((key) => draft[key]);

export const noChoices = () =>
  Object.fromEntries(Object.entries(CHOICES).map(([key, Kind]) => [key, new Kind()]));
const relationChoices = (draft) =>
  Object.fromEntries(Object.keys(RELATION_CHOICES).map((key) => [key, draft[key]]));

function formValues(p, account, sharing = { share: '', shareMessage: '' }) {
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
    /** `share`: whether to share the files with this address after the save: '' or what they can do. */
    ...sharing,
  };
}

export function createDraft(app, p, account = app.access.accounts[p.id] || '') {
  const values = formValues(p, account, shareWaiting(app.store.steps, account));
  return {
    id: p.id,
    base: p,
    initial: { ...values },
    values,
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
  ...Object.fromEntries(partsOf(draft).map((key) => [key, copyPart(draft[key])])),
});

export const sameDraft = (a, b) =>
  a === b ||
  (!!a &&
    !!b &&
    a.id === b.id &&
    a.link === b.link &&
    partsOf(a).every((key) => sameEntries(a[key], b[key])));

// ---- Whether anything has changed ----
/** A surname filled in by the site does not count. */
const hasTyped = ({ values, initial, filled = {} }) =>
  !sameEntries({ ...values, ...filled }, { ...initial, ...filled }) ||
  Object.entries(filled).some(([key, value]) => values[key] !== value);

export const isChanged = (draft) =>
  !!draft &&
  (!!draft.link ||
    hasTyped(draft) ||
    Object.keys(draft.newPhotos).length > 0 ||
    Object.keys(CHOICES).some((key) => draft[key].size > 0));

/** Whether the open card has something to save. */
export const isDirty = (app) => isChanged(app.draft);

// ---- Relationships in the draft ----
export const isRemoved = (draft, relation, other) =>
  !!draft?.removedRelations.has(relationId(relation, other));

/** Whether a parent is a biological one after the changes in the draft. */
export const isBiologicalIn = (ix, draft, parent) =>
  !isRemoved(draft, 'parent', parent) &&
  (draft.changedKinds.get(relationId('parent', parent)) || ix.parentKind(parent, draft.id)) === 'biological';

/** How many biological parents are too many in the draft: there can be one mother and one father. */
export function extraParents(ix, draft) {
  const restored = [...draft.restoredRelations]
    .filter(([key, kind]) => splitRelationId(key)[0] === 'parent' && kind === 'biological')
    .map(([key]) => splitRelationId(key)[1]);
  const current = ix.parents(draft.id).filter((parent) => isBiologicalIn(ix, draft, parent));
  const all = [...current, ...restored];
  return extraBiological(all.map((parent) => ix.byId.get(parent)?.sex));
}

/** Whether a field whose value differs between files still waits for someone to click or type the right one. */
export const isUnsettled = ({ values, initial, newPhotos, resolved }, field) =>
  !resolved.has(field) &&
  !newPhotos[field] &&
  (FIELDS[field] || [field]).every((key) => values[key] === initial[key]);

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
  const { card, conflicts, sharedFiles, resolved, toSettle, account } = pairUp(
    app.data,
    app.access.accounts,
    p,
    twin,
  );
  const next = createDraft(app, card, account);
  const changed = Object.entries(before.values).filter(([key, value]) => value !== before.initial[key]);
  Object.assign(next.values, Object.fromEntries(changed));
  return {
    ...next,
    newPhotos: before.newPhotos,
    ...relationChoices(before),
    beforeLink: before,
    linkedValues: { ...next.values },
    link: { id: twin.id, conflicts, sharedFiles, toSettle },
    resolved: new Set([...resolved, ...before.resolved]),
  };
}
