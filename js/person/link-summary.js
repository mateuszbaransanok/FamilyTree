// The summary before saving when people are linked: one position for all of them, with what changes in the entry of each file.
import { FIELD_NAMES, PHOTO_FIELDS, equal, valueOf } from '../data/fields.js';
import { numberOf } from '../data/tree-format.js';
import { nameWithYears } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { unique } from '../lib/collections.js';
import { LABELS, showValue } from './labels.js';

/** Everyone a step is about: the person on the card and those linked with them. When adding someone, `saved` is the relative they are added to. */
const idsIn = ({ info, saved }) =>
  [info.person.id, ...(info.linked ?? []), !info.isNew && info.linked?.length && saved].filter(Boolean);

/** Steps about one person together, also when they were still two people in the earlier ones. */
export function groupSteps(steps) {
  const groups = [];
  for (const step of steps) {
    const ids = idsIn(step);
    const mine = groups.filter((group) => ids.some((id) => group.ids.has(id)));
    const joined = {
      ids: new Set([...mine.flatMap((group) => [...group.ids]), ...ids]),
      steps: [...mine.flatMap((group) => group.steps), step],
    };
    const at = mine.length ? groups.indexOf(mine[0]) : groups.length;
    groups.splice(at, 0, joined);
    mine.forEach((group) => groups.splice(groups.indexOf(group), 1));
  }
  return groups.map((group) => ({ ...group, steps: steps.filter((step) => group.steps.includes(step)) }));
}

const peopleIn = (data, ids) => unique([...ids].map((id) => data.byId.get(data.canon(id))).filter(Boolean));

const rowsOf = (data, people) =>
  people.flatMap((p) =>
    data.copiesOf(p).map(({ file, copy }) => ({
      file,
      copy,
      account: data.emailIn(p.id, file, copy.id),
    })),
  );

/** What one row says now and what it said before. */
function changedValues(row, old) {
  const valueIn = (entry, field) => {
    if (!entry) return '';
    return field === 'account' ? entry.account : valueOf(entry.copy, field);
  };
  return [...FIELD_NAMES, 'account']
    .map((field) => ({ field, from: valueIn(old, field), to: valueIn(row, field) }))
    .filter(({ from, to }) => !equal(from, to))
    .map(({ field, from, to }) => {
      if (PHOTO_FIELDS.includes(field))
        return { text: `${LABELS[field]}: ${to ? tr`the chosen one` : tr`empty`}` };
      return { label: LABELS[field], from: from && showValue(field, from), to: to && showValue(field, to) };
    });
}

/** Positions of one file: a list for each entry that stays, and the entries that go. */
function fileParts(name, rows, before) {
  const kept = new Map(rows.map((row) => [row, before.find((old) => old.copy.id === row.copy.id)]));
  const gone = before.filter((old) => ![...kept.values()].includes(old));
  const newest = [...gone].sort((a, b) => numberOf(b.copy.id) - numberOf(a.copy.id));
  // The row of someone just added takes the place of the one that was there.
  for (const [row, old] of kept) if (!old && newest.length) kept.set(row, newest.shift());
  const parts = [...kept].map(([row, old]) => ({
    title: rows.length > 1 ? `${name}, id ${numberOf(row.copy.id)}` : name,
    lines: [...(old ? [] : [{ text: tr`New entry`, sign: 'plus' }]), ...changedValues(row, old)],
  }));
  const removed = newest.map(({ copy }) => ({
    text: tr`Extra entry removed: ${nameWithYears(copy)}, id ${numberOf(copy.id)}`,
    sign: 'minus',
  }));
  parts.at(-1).lines.push(...removed);
  return parts;
}

/** `group`: see groupSteps. Returns { person, names, fileName, parts: [{ title, lines }] }, or null when nobody was linked or the person is gone. */
export function linkSummary(store, { ids, steps }) {
  if (!steps.some(({ info }) => info.linked?.length)) return null;
  const next = store.steps[store.steps.indexOf(steps.at(-1)) + 1];
  const before = store.describe(steps[0].before);
  const after = store.describe(next?.before ?? store.shown);
  const [person] = peopleIn(after, ids);
  if (!person) return null;
  const earlier = peopleIn(before, ids);
  const added = steps.filter(({ info }) => info.isNew).map(({ info }) => info.person);
  const [rows, old] = [rowsOf(after, [person]), rowsOf(before, earlier)];
  return {
    person,
    fileName: after.files[0].name, // for steps that do not say it, because only one file is open
    names: [...earlier.map(nameWithYears), ...added.map((p) => tr`${nameWithYears(p)} – new`)],
    parts: person.sources
      .flatMap((file) =>
        fileParts(
          after.files[file].name,
          rows.filter((row) => row.file === file),
          old.filter((row) => row.file === file),
        ),
      )
      .filter(({ lines }) => lines.length),
  };
}
