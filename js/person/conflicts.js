import { equal, isBehind, isMoreExact, valueOf } from '../data/fields.js';
import { numberOf } from '../data/tree-format.js';
import { tr } from '../i18n/i18n.js';
import { groupBy, unique } from '../lib/collections.js';
import { html } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { showSample, sourced } from './labels.js';

// ---- Where an entry comes from ----
/** `files`: positions on the list of files. */
export const namesAt = (data, files) => files.map((i) => data.files[i].name);
export const fileNames = (data, files) => namesAt(data, files).join(', ');
/** `names`: of files, each may be followed by the number of an entry. */
export const fromFiles = (names) =>
  names.length > 1 ? tr`From files ${names.join(', ')}` : tr`From file ${names[0]}`;
/** The file and the number from the `id` column, to tell apart two entries with the same data. */
const spotOf = (data, file, copy) => `${data.files[file].name}, id ${numberOf(copy.id) ?? '?'}`;
export const copiesOf = (data, p) => p.sources.map((file) => ({ file, copy: data.copy(p.id, file) }));
export const spotsOf = (data, p) =>
  copiesOf(data, p)
    .map(({ file, copy }) => spotOf(data, file, copy))
    .join(' · ');

// ---- Conflicting data ----
/** Different values of a field: [{ value, files, spots }]. The first one is what `p` shows. */
export function valueGroups(data, p, copies, field) {
  const mine = valueOf(p, field);
  const groups = [{ value: mine, files: [], spots: [] }];
  for (const { file, copy } of copies) {
    const value = valueOf(copy, field);
    if (isBehind(p, field, value) && !equal(field, mine, value)) continue;
    let group = groups.find((g) => equal(field, g.value, value));
    if (!group) {
      group = { value, files: [], spots: [] };
      groups.push(group);
    }
    group.files.push(file);
    group.spots.push(spotOf(data, file, copy));
  }
  return groups;
}

const conflictFields = (differences) => unique(differences.filter((d) => d.theirs).map((d) => d.field));

/** Field → different values from the files. */
export function conflictsOf(data, id) {
  const p = data.byId.get(id);
  const fields = conflictFields(data.differences.filter((d) => d.id === id));
  return new Map(fields.map((field) => [field, valueGroups(data, p, copiesOf(data, p), field)]));
}

/** Whether the values agree and only differ in detail, e.g. a year against a full day. */
export const differOnlyInDetail = (conflicts) =>
  [...conflicts].every(([field, [shown, ...others]]) =>
    others.every((group) => isMoreExact(field, shown.value, group.value)),
  );

/** Who gets a mark in the tree: person → number of conflicting facts. */
export function conflictCounts(data) {
  const marked = [
    ...[...groupBy(data.differences, (d) => d.id)].flatMap(([id, list]) =>
      conflictFields(list).map(() => id),
    ),
    ...[...data.kindDiffs, ...data.relationGaps].flatMap(({ a, b }) => [a, b]),
    ...unique(data.skipped.map((s) => s.child)),
  ];
  return new Map([...groupBy(marked, (id) => id)].map(([id, list]) => [id, list.length]));
}

// ---- Appearance ----
export const warningLine = (content) => html`<p class="alt">${icon('warn')}<span>${content}</span></p>`;

/** Only some of the files with both people have the relationship between them. */
export const missingIn = (data, files) =>
  files.length > 1 ? tr`Not in files ${fileNames(data, files)}` : tr`Not in file ${fileNames(data, files)}`;

export const otherValues = (data, conflicts, fields) =>
  fields.flatMap((field) =>
    (conflicts.get(field) || [])
      .slice(1)
      .map((group) =>
        warningLine(sourced(fromFiles(namesAt(data, group.files)), showSample(field, group.value))),
      ),
  );
