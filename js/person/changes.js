// Turns the card draft into a change to save and a description to confirm: { text, sign } or { label, from, to }, without `from` when it is new.
import { FIELDS, PHOTO_FIELDS, gravePinOf, gravePinPatch, valueOf } from '../data/fields.js';
import { IDENTITY } from '../data/match.js';
import { showDate } from '../family/dates.js';
import { COUPLE_KINDS, kindsOf, parentWord } from '../family/kinds.js';
import { fullName, nameWithYears } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { fileNames, spotsOf } from './conflicts.js';
import { ownFiles } from './draft.js';
import { LABELS, SEX_WORDS, showValue } from './labels.js';
import { RELATIONS, filesWithout, kindOf, relationWord, splitRelationId } from './relations.js';
import { addedPhotos, readPersonForm } from './validate.js';

const COMPARED = [
  'first_name',
  'last_name',
  'birth_name',
  'sex',
  'birth_date',
  'birth_place',
  'address',
  'deceased',
  'death_date',
  'cemetery',
  'bio',
];
const SHOW = {
  sex: (value) => SEX_WORDS[value] || '',
  birth_date: showDate,
  death_date: showDate,
  deceased: (value) => (value ? tr`yes` : tr`no`),
};

const added = (text) => ({ text, sign: 'plus' });
const removed = (text) => ({ text, sign: 'minus' });

// ---- Personal data ----
function dataChanges(person, base, initial) {
  const before = { ...base, deceased: initial.deceased };
  const changed = COMPARED.filter((key) => person[key] !== before[key]);
  const show = (key, value) => (SHOW[key] ? SHOW[key](value) : value);
  return {
    patch: Object.fromEntries(changed.map((key) => [key, person[key]])),
    lines: changed.map((key) => ({
      label: LABELS[key],
      from: show(key, before[key]),
      to: show(key, person[key]),
    })),
  };
}

function pinChanges(person, initial) {
  const [from, to] = [initial, person].map((p) => valueOf(p, 'grave_pin'));
  if (from === to) return { patch: {}, lines: [] };
  return { patch: gravePinPatch(gravePinOf(person)), lines: [{ label: LABELS.grave_pin, from, to }] };
}

const PHOTO_LINES = { photo: tr`New photo of the person`, grave_photo: tr`New photo of the grave` };
const photoLines = (photos) =>
  Object.keys(PHOTO_LINES)
    .filter((field) => photos[field])
    .map((field) => ({ text: PHOTO_LINES[field] }));

function photoChanges({ newPhotos }, person) {
  const patch = addedPhotos(newPhotos, person);
  return { patch, lines: photoLines(patch) };
}

function resolvedChanges(draft, person, patch, lines) {
  const now = { ...draft.base, ...person };
  const listed = new Set(lines.map((line) => line.label));
  const fields = [...draft.resolved];
  const chosen = (field) =>
    PHOTO_FIELDS.includes(field) ? tr`the chosen one` : tr`“${showValue(field, valueOf(now, field))}”`;
  return {
    patch: Object.fromEntries(
      fields.flatMap((field) => FIELDS[field]).map((key) => [key, key in patch ? patch[key] : now[key]]),
    ),
    lines: fields
      .filter((field) => !listed.has(LABELS[field]))
      .map((field) => ({ text: tr`${LABELS[field]}: settled as ${chosen(field)}` })),
  };
}

// ---- Relationships ----
function removedRelations({ ix }, draft) {
  return [...draft.removedRelations].map((key) => {
    const [relation, x] = splitRelationId(key);
    const { word } = RELATIONS[relation];
    return {
      op: { op: 'unlink', relation, x },
      line: removed(tr`Relation removed (${word}): ${fullName(ix.byId.get(x))}`),
    };
  });
}

function restoredRelations({ ix }, draft) {
  return [...draft.restoredRelations].map(([key, kind]) => {
    const [relation, x] = splitRelationId(key);
    const { word } = RELATIONS[relation];
    return {
      op: { op: 'add', relation, existing: x, kind, parentKind: kind },
      line: added(tr`Relation restored (${word}): ${fullName(ix.byId.get(x))}`),
    };
  });
}

function changedKinds({ ix }, draft) {
  const titles = { partner: tr`Relationship`, parent: tr`Type of parent`, child: tr`Parent of` };
  // Biological ones last, because an earlier change may be what frees their place.
  const isBiological = ([, kind]) => kind === 'biological';
  return [...draft.changedKinds]
    .filter(([key]) => !draft.removedRelations.has(key))
    .sort((a, b) => isBiological(a) - isBiological(b))
    .map(([key, kind]) => {
      const [relation, x] = splitRelationId(key);
      const names = kindsOf(relation);
      const before = kindOf(ix, draft.id, relation, x);
      const name = fullName(ix.byId.get(x));
      return {
        op: relation === 'partner' ? { op: 'kind', x, kind } : { op: 'parentKind', relation, x, kind },
        line:
          before === kind
            ? { text: tr`${name}: settled as “${names[kind].toLowerCase()}”` }
            : { label: `${titles[relation]}: ${name}`, from: names[before], to: names[kind] },
      };
    });
}

/** Written to the files that lack them. */
const keptRelations = ({ ix, data }, draft) =>
  [...draft.keptRelations]
    .filter((key) => !draft.removedRelations.has(key))
    .flatMap((key) => {
      const [relation, x] = splitRelationId(key);
      const files = filesWithout(data, draft.id, relation, x).filter((file) => data.files[file].canEdit);
      const { word } = RELATIONS[relation];
      return files.length
        ? {
            op: { op: 'keep', relation, x },
            line: added(
              tr`Relation added to: ${fileNames(data, files)} (${word}): ${fullName(ix.byId.get(x))}`,
            ),
          }
        : [];
    });

/** What was entered about a new person. */
export function newPersonLines(person) {
  const isListed = (key) => person[key] && !(key === 'deceased' && person.death_date);
  const show = (key) => (SHOW[key] ? SHOW[key](person[key]) : person[key]);
  const pin = valueOf(person, 'grave_pin');
  return [
    ...[...COMPARED, 'account'].filter(isListed).map((key) => ({ label: LABELS[key], to: show(key) })),
    ...(pin ? [{ label: LABELS.grave_pin, to: pin }] : []),
    ...photoLines(person),
  ];
}

/** How a new or existing person joins the family of `anchor`. */
export function relativeLines({ ix }, anchor, relative) {
  const { relation, existing, other, spouse, children, kind, parentKind, otherKind } = relative;
  const person = existing ? ix.byId.get(existing) : relative.person;
  const nameOf = (id) => fullName(ix.byId.get(id));
  const word = relationWord(person.sex, relation, relation === 'partner' ? kind : parentKind);
  /** Who they are to the child, unless both are simply its parents. */
  const otherParent = () => {
    const areBiological = [parentKind, otherKind].every((x) => (x || 'biological') === 'biological');
    return areBiological
      ? nameOf(other)
      : `${nameOf(other)} (${parentWord(ix.byId.get(other).sex, otherKind)})`;
  };
  return [
    existing
      ? { label: tr`New relation`, to: `${fullName(person)} (${word})` }
      : { label: tr`Relation`, to: tr`${word} (for: ${fullName(anchor)})` },
    ...(other ? [{ label: tr`Other parent`, to: otherParent() }] : []),
    ...(spouse ? [{ label: `${tr`Relationship`}: ${nameOf(spouse)}`, to: COUPLE_KINDS[kind] }] : []),
    ...(children.length ? [{ label: tr`Also a parent of`, to: children.map(nameOf).join(', ') }] : []),
  ];
}

/** Removal from the last file removes the person from the tree. */
export function removalLines(app, draft) {
  const isLast = draft.base.sources.every((i) => draft.removeFrom.has(app.data.files[i].id));
  if (isLast) return [removed(tr`Person removed`)];
  const left = draft.base.sources.map((i) => app.data.files[i]).filter(({ id }) => draft.removeFrom.has(id));
  return left.map(({ name }) => removed(tr`Person will be removed from file: ${name}`));
}

// ---- Everything together ----
export function collectChanges(app, draft) {
  const { base, initial } = draft;
  const person = readPersonForm(draft.values, draft);
  const twin = draft.link && app.ix.byId.get(draft.link.id);
  const own = [dataChanges(person, base, initial), pinChanges(person, initial), photoChanges(draft, person)];
  const patch = Object.assign({}, ...own.map((x) => x.patch));
  const resolved = resolvedChanges(
    draft,
    person,
    patch,
    own.flatMap((x) => x.lines),
  );
  const account = person.account.toLowerCase();
  const accountChanged = account !== initial.account;
  // Removals first, because someone else may take the freed place of a biological parent.
  const relations = [
    ...removedRelations(app, draft),
    ...restoredRelations(app, draft),
    ...changedKinds(app, draft),
    ...keptRelations(app, draft),
  ];
  return {
    card: {
      base: app.ix.byId.get(draft.id),
      patch: { ...patch, ...resolved.patch },
      account: accountChanged ? account : undefined,
      ops: relations.map((x) => x.op),
      files: ownFiles(app.data, base),
      link: twin && {
        id: twin.id,
        data: Object.fromEntries(IDENTITY.map((key) => [key, person[key]])),
      },
    },
    lines: [
      ...(twin ? [added(tr`Link to entry: ${nameWithYears(twin)} (${spotsOf(app.data, twin)})`)] : []),
      ...own.flatMap((x) => x.lines),
      ...(accountChanged ? [{ label: LABELS.account, from: initial.account, to: account }] : []),
      ...resolved.lines,
      ...relations.map((x) => x.line),
    ],
  };
}
