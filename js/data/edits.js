// Changes made in edit mode. They go to a copy of the files in the browser first, and on save all at once to freshly read ones.
import { tr } from '../i18n/i18n.js';
import { appError } from '../lib/errors.js';
import { transferPeople } from './transfer.js';
import { linkPeople } from './work-link.js';
import { createPerson, removePerson, saveCard } from './work-save.js';
import { Work } from './work.js';

/**
 * `transfer`: copying or removing many people, `create`: a new person without relationships, for the files `files`.
 * `base` is the person as they were when edited: if someone else has changed the same fields since, we must ask.
 * `onlyRemove`: the person disappears from the files `out`, `link`: the person's other entry.
 * Returns the person's ID, or undefined when they are no longer in any file.
 */
function applyCard(work, step, force) {
  const { card } = step;
  const saved = applyChange(work, step, force);
  // Copying many people checks this on its own.
  const placed = card.transfer ? [] : work.created.filter((entry) => entry.source && work.has(entry.id));
  work.checkRecognised(
    placed.map((entry) => {
      const person = work.person(entry.id);
      return { person, entries: work.entriesOf(person).map((x) => x.id) };
    }),
  );
  return saved;
}

function applyChange(work, { id, card }, force) {
  if (card.transfer) return transferPeople(work, card.transfer);
  if (card.create) return createPerson(work, card);
  if (card.onlyRemove) return removePerson(work, id, card.out);
  const { base, link, ...changes } = card;
  const now = work.person(id);
  const { patch = {} } = changes;
  const clash = Object.keys(patch).filter((k) => base && now[k] !== base[k] && now[k] !== patch[k]);
  if (clash.length && !force)
    throw appError(tr`Someone has changed the same data in the meantime.`, { clash, now });
  const linked = link ? linkPeople(work, id, link.id, link.data, changes.files) : id;
  return saveCard(work, linked, changes);
}

/** The first run of a change, on the copy in the browser. */
export function applyStep(files, step) {
  const work = new Work(files);
  const saved = applyCard(work, step);
  return { files: work.files, saved, created: work.created };
}

// ---- Repeating on other files ----
/** The same changes made again, on these files. */
export function repeatSteps(files, steps) {
  const renamed = new Map();
  let current = files;
  const repeated = steps.map((step) => {
    const { person, touched } = step.info;
    const id = translate(step.id, renamed);
    const card = translate(step.card, renamed);
    const { files: after, saved, created } = applyStep(current, { id, card });
    matchCreated(step.created, created, renamed);
    const info = {
      ...step.info,
      person: { ...person, id: translate(person.id, renamed) },
      touched: translate(touched, renamed),
    };
    const next = { id, card, info, created, saved, before: current };
    current = after;
    return next;
  });
  return { files: current, steps: repeated };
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
 * `known`: new IDs from the changes saved earlier.
 */
export function replay(files, steps, forced = new Set(), known = new Map()) {
  const renamed = new Map(known);
  const touched = new Set();
  let current = files;
  for (const step of steps) {
    const work = new Work(current);
    try {
      applyCard(
        work,
        { id: translate(step.id, renamed), card: translate(step.card, renamed) },
        forced.has(step),
      );
    } catch (error) {
      throw Object.assign(error, { step });
    }
    matchCreated(step.created, work.created, renamed);
    work.touched.forEach((i) => touched.add(i));
    current = work.files;
  }
  return { files: current, changed: [...touched].map((i) => current[i]), renamed };
}
