import { equal, isMoreExact, valueOf } from '../data/fields.js';
import { isFilledIn } from '../data/merge.js';
import { numberOf } from '../data/tree-format.js';
import { relationKey } from '../family/links.js';
import { nameWithYears } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { groupBy, unique } from '../lib/collections.js';
import { html } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { skippedRelatives } from './relations.js';

// ---- Where an entry comes from ----
/** `files`: positions on the list of files. */
export const namesAt = (data, files) => files.map((i) => data.files[i].name);
export const fileNames = (data, files) => namesAt(data, files).join(', ');
/** `names`: of files, each may be followed by the number of an entry. */
export const fromFiles = (names) =>
  names.length > 1 ? tr`From files ${names.join(', ')}` : tr`From file ${names[0]}`;
/** The file and the number from the `id` column, to tell apart two entries with the same data. */
const spotOf = (data, file, copy) => `${data.files[file].name}, id ${numberOf(copy.id) ?? '?'}`;
/** Every entry of the person: [{ file, copy }]. One file may have several. */
export const copiesOf = (data, p) => data.copiesOf(p);
/** Some file has several entries of the person, which its name alone does not tell apart. */
export const hasExtraRows = (data, p) => copiesOf(data, p).length > p.sources.length;

/** All the places a person is written in. */
export const spotsOf = (data, p) =>
  copiesOf(data, p)
    .map(({ file, copy }) => spotOf(data, file, copy))
    .join(' · ');

/** A field as written in one file, also the address, which is not among the data of the person. */
export const valueIn = (data, id, { file, copy }, field) =>
  field === 'account' ? data.emailIn(id, file, copy.id) : valueOf(copy, field);

// ---- Conflicting data ----
/** Different values of a field: [{ value, files, spots, numbers, rows }]. The first one is what `p` shows. `numbers`: of the entries, from their IDs (`rows`). */
export function valueGroups(data, p, copies, field) {
  const mine = valueOf(p, field);
  const groups = [{ value: mine, files: [], spots: [], numbers: [], rows: [] }];
  for (const { file, copy } of copies.filter((entry) => !isFilledIn(copies, entry, field))) {
    const value = valueOf(copy, field);
    let group = groups.find((g) => equal(g.value, value));
    if (!group) {
      group = { value, files: [], spots: [], numbers: [], rows: [] };
      groups.push(group);
    }
    group.files.push(file);
    group.spots.push(spotOf(data, file, copy));
    group.numbers.push(numberOf(copy.id));
    group.rows.push(copy.id);
  }
  return groups;
}

const conflictFields = (differences) => unique(differences.map((d) => d.field));

/** Field → different values from the files. */
export function conflictsOf(data, id) {
  const p = data.byId.get(id);
  const differences = data.differences.filter((d) => d.id === id);
  const groupsOf = (field) => {
    if (field !== 'account') return valueGroups(data, p, copiesOf(data, p), field);
    const emailOf = (entry) => valueIn(data, id, entry, 'account');
    const byEmail = groupBy(copiesOf(data, p).filter(emailOf), emailOf);
    return [...byEmail].map(([value, list]) => ({
      value,
      files: list.map(({ file }) => file),
      spots: list.map(({ file, copy }) => spotOf(data, file, copy)),
      numbers: list.map(({ copy }) => numberOf(copy.id)),
      rows: list.map(({ copy }) => copy.id),
    }));
  };
  return new Map(conflictFields(differences).map((field) => [field, groupsOf(field)]));
}

const lowest = (numbers = []) => Math.min(...numbers.filter(Number.isFinite));
/** The values to choose from go by the lowest number of their entries, then by files. Those from no entry go last. `first`: IDs of the entries that go before all others. */
export const inOrder = (conflicts, first = []) =>
  new Map(
    [...conflicts].map(([field, groups]) => [
      field,
      [...groups].sort((a, b) => {
        const [isFirst, isNextFirst] = [a, b].map(({ rows = [] }) => rows.some((id) => first.includes(id)));
        if (isFirst !== isNextFirst) return isFirst ? -1 : 1;
        const [x, y] = [a, b].map((group) => lowest(group.numbers));
        return x === y ? lowest(a.files) - lowest(b.files) || 0 : x - y;
      }),
    ]),
  );

/**
 * A difference in the death is up to two questions: whether someone is alive (`isLifeUnclear`), and when they died, when there is
 * more than one answer (`isDateUnclear`). `dead`: the values that say something about the death.
 */
export function deathQuestions(conflicts) {
  const groups = conflicts.get('death') ?? [];
  const dead = groups.filter((group) => group.value);
  return { dead, isLifeUnclear: dead.length < groups.length, isDateUnclear: dead.length > 1 };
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
    ...doubleParents(data).map(({ child }) => child),
  ];
  return new Map([...groupBy(marked, (id) => id)].map(([id, list]) => [id, list.length]));
}

// ---- Appearance ----
/** A view-only file keeps what it has. `files`: positions on the list. */
export const notSavedText = (data, files) =>
  tr`This will not be saved in: ${fileNames(data, files)}. You have no rights to change it.`;
export const warningLine = (content) => html`<p class="alt">${icon('warn')}<span>${content}</span></p>`;

/** Only some of the files with both people have the relationship between them. */
export const missingIn = (data, files) =>
  files.length > 1 ? tr`Not in files ${fileNames(data, files)}` : tr`Not in file ${fileNames(data, files)}`;

const TWO_PARENTS = { F: tr`Two biological mothers`, M: tr`Two biological fathers` };

/** Children with two biological mothers or two biological fathers in the tree: [{ child, parents }]. */
export function doubleParents({ parentChild, byId }) {
  const biological = parentChild.filter((l) => l.kind === 'biological' && byId.get(l.parent_id)?.sex);
  return [...groupBy(biological, (l) => `${l.child_id} ${byId.get(l.parent_id).sex}`).values()]
    .filter((list) => list.length > 1)
    .map((list) => ({ child: list[0].child_id, parents: list.map((l) => l.parent_id) }));
}

/**
 * What is wrong with the parents of a person: [{ title, people }], the people with their files when there are several.
 * The site does not guess whether two of them are one person. `isKept`: whether a parent is still a biological one in the open card.
 */
export function parentProblems({ ix, data }, id, isKept = () => true) {
  const line = (parent, files) =>
    data.files.length > 1
      ? `${fileNames(data, files)}: ${nameWithYears(ix.byId.get(parent))}`
      : nameWithYears(ix.byId.get(parent));
  const known = (parent) => line(parent, data.holders.get(relationKey('parent', id, parent)));
  const sexOf = (parent) => ix.byId.get(parent).sex;
  const doubled = doubleParents(data)
    .filter(({ child, parents }) => child === id && parents.every(isKept))
    .map(({ parents }) => ({ title: TWO_PARENTS[sexOf(parents[0])], people: parents.map(known) }));
  const skipped = skippedRelatives({ data, ix }, id, 'parent')
    .filter(({ other }) => isKept(other))
    .flatMap(({ other: parent, files }) => {
      const left = line(parent, files);
      if (parent === id || ix.descendants(id).has(parent))
        return [{ title: tr`A descendant is entered as a parent`, people: [left] }];
      const others = ix.biological(id).filter(isKept);
      if (others.length < 2) return [];
      const same = others.filter((x) => sexOf(x) && sexOf(x) === sexOf(parent));
      return same.length === 1
        ? [{ title: TWO_PARENTS[sexOf(parent)], people: [known(same[0]), left] }]
        : [{ title: tr`More than two biological parents`, people: [...others.map(known), left] }];
    });
  return [...doubled, ...skipped];
}

/** The same as warnings for the card. */
export const parentErrors = (app, id, isKept) =>
  parentProblems(app, id, isKept).map(({ title, people }) =>
    warningLine(html`${title}${people.map((text) => html`<small>${text}</small>`)}`),
  );
