// Changes made in edit mode. They go to a copy of the files in the browser first, and on save all at once to freshly read ones.
import { tr } from '../i18n/i18n.js';
import { appError } from '../lib/errors.js';
import { checkLinked, linkPeople } from './work-link.js';
import { transferPeople } from './transfer.js';
import { tidyRows } from './work-rows.js';
import { createPerson, removePerson, saveCard } from './work-save.js';
import { Work } from './work.js';

/** Everyone the relationships in this change are about. */
const peopleIn = ({ ops = [] }) =>
  ops.flatMap(({ x, existing, other, spouse, children = [] }) =>
    [x, existing, other, spouse, ...children].filter(Boolean),
  );

/**
 * `transfer`: copying or removing many people, `create`: a new person without relationships, for the files `files`.
 * `base` is the person as they were when edited: if someone else has changed the same fields since, we must ask.
 * `link`: IDs of two people who become one.
 * `onlyRemove`: the person disappears from the files `out`.
 * Returns the person's ID, or undefined when they are no longer in any file.
 */
function applyCard(work, step, theirs) {
  const { card } = step;
  const saved = applyChange(work, step, theirs);
  if (card.link) checkLinked(work, saved);
  if (!card.transfer && !card.onlyRemove)
    tidyRows(work, [saved, ...work.created.map(({ id }) => id), ...peopleIn(card)]);
  // Copying many people checks this on its own.
  const placed = card.transfer ? [] : work.created.filter((entry) => entry.source && work.has(entry.id));
  work.checkRecognised(
    placed.map((entry) => {
      const person = work.person(entry.id);
      return { person, entries: work.entriesOf(person).map((x) => x.id) };
    }),
  );
  return saved && work.canon(saved);
}

/** `theirs`: the data someone else changed in the meantime that stays as they saved it. Without it such data stops the save. */
function applyChange(work, { id, card }, theirs) {
  if (card.transfer) return transferPeople(work, card.transfer);
  if (card.create) return createPerson(work, card);
  if (card.onlyRemove) return removePerson(work, id, card.out);
  const { base, link, ...changes } = card;
  if (link) linkPeople(work, link);
  const now = work.person(id);
  const { patch = {} } = changes;
  const clash = Object.keys(patch).filter((k) => base && now[k] !== base[k] && now[k] !== patch[k]);
  if (clash.length && !theirs)
    throw appError(tr`Someone has changed the same data in the meantime.`, { clash, now });
  const kept = Object.entries(patch).filter(([key]) => !(clash.includes(key) && theirs.has(key)));
  return saveCard(work, id, { ...changes, patch: Object.fromEntries(kept) });
}

/** A change made on the copy in the browser. `theirs`: see applyChange. */
export function applyStep(files, step, theirs) {
  const work = new Work(files);
  const saved = applyCard(work, step, theirs);
  return { files: work.files, saved, created: work.created };
}

// ---- Repeating on other files ----
/** One change made again, on these files. `renamed`: new IDs of people, to which this change may add its own. */
function repeatStep(files, step, renamed, theirs) {
  const { person, touched, linked } = step.info;
  const id = translate(step.id, renamed);
  const card = translate(step.card, renamed);
  const { files: after, saved, created } = applyStep(files, { id, card }, theirs);
  matchCreated(step.created, created, renamed);
  const info = {
    ...step.info,
    person: { ...person, id: translate(person.id, renamed) },
    touched: translate(touched, renamed),
    linked: translate(linked, renamed),
  };
  return { files: after, step: { id, card, info, created, saved, before: files } };
}

/** The same changes made again, on these files. */
export function repeatSteps(files, steps) {
  const renamed = new Map();
  let current = files;
  const repeated = steps.map((step) => {
    const { files: after, step: next } = repeatStep(current, step, renamed);
    current = after;
    return next;
  });
  return { files: current, steps: repeated };
}

/** A new person who is in the files already: the save reached them, but the page was closed before the answer came. */
function isSavedAlready(files, { info, created }) {
  const entry = info.isNew && created.find(({ source }) => !source);
  const person =
    entry && files.find(({ id }) => id === entry.file)?.tree.people.find(({ id }) => id === entry.id);
  return (
    !!person && ['first_name', 'last_name', 'birth_date'].every((key) => person[key] === info.person[key])
  );
}

/**
 * Changes from before the page was closed, made again on freshly read files. What someone else has changed since is asked about
 * only on save. Those that do not fit any more are left out. Returns also `renamed`, and `lost`: how many were left out.
 */
export function reviveSteps(files, steps) {
  const renamed = new Map();
  const revived = [];
  let current = files;
  for (const step of steps.filter((one) => !isSavedAlready(files, one))) {
    try {
      const { files: after, step: next } = repeatStep(current, step, renamed, new Set());
      current = after;
      revived.push(next);
    } catch (error) {
      console.warn(error);
    }
  }
  return { files: current, steps: revived, renamed, lost: steps.length - revived.length };
}

/** Puts new IDs wherever the change points to a person. */
function translate(value, renamed) {
  if (typeof value === 'string') return renamed.get(value) ?? value;
  if (Array.isArray(value)) return value.map((item) => translate(item, renamed));
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, translate(item, renamed)]));
}

/** Someone may have added a person in the meantime, so the same new person now gets a different number. */
function matchCreated(before, after, renamed) {
  const isNew = (entry) => !entry.source;
  const added = after.filter(isNew);
  before.filter(isNew).forEach((entry, i) => renamed.set(entry.id, added[i].id));
  for (const { id, file, source } of before.filter((entry) => entry.source)) {
    const origin = translate(source, renamed);
    const same = after.find((entry) => entry.file === file && entry.source === origin);
    renamed.set(id, same?.id ?? origin);
  }
}

/**
 * Returns the changed files, those to be written (`changed`, in the order of the changes) and the new IDs. An error points to the change it is about.
 * `decided`: for a change whose data someone else changed in the meantime, the keys to leave as they saved them; the rest
 * is replaced. When such a change is not decided yet, the error lists every one of them: { clashes: [{ step, clash, now }] }.
 * `known`: new IDs from the changes saved earlier.
 */
export function replay(files, steps, decided = new Map(), known = new Map()) {
  const renamed = new Map(known);
  const touched = new Set();
  const clashes = [];
  let current = files;
  for (const step of steps) {
    const target = { id: translate(step.id, renamed), card: translate(step.card, renamed) };
    let work = new Work(current);
    try {
      applyCard(work, target, decided.get(step));
    } catch (error) {
      if (!error.clash) throw Object.assign(error, { step });
      clashes.push({ step, clash: error.clash, now: error.now });
      work = new Work(current); // with this change as it is, to find the next ones
      applyCard(work, target, new Set());
    }
    matchCreated(step.created, work.created, renamed);
    work.touched.forEach((i) => touched.add(i));
    current = work.files;
  }
  if (clashes.length) throw appError(tr`Someone has changed the same data in the meantime.`, { clashes });
  return { files: current, changed: [...touched].map((i) => current[i]), renamed };
}
