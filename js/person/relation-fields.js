// How someone being added is related to the person `anchor`, and to the others it is about. The same questions for a new person and for one already in the tree.
import { COUPLE_KINDS, bySex } from '../family/kinds.js';
import { relationKey } from '../family/links.js';
import { fullName } from '../family/names.js';
import { surnameAfterFather } from '../family/surnames.js';
import { tr } from '../i18n/i18n.js';
import { $$, html } from '../ui/dom.js';
import { checkField, selectOptions, switchField } from '../ui/form.js';
import { ownFiles } from './draft.js';
import { likelyFirst } from './find-people.js';
import { surnameAfterSpouse } from './name-hints.js';
import {
  cannotBe,
  firstParent,
  likelyShared,
  otherParents,
  parentWords,
  sharedChildren,
} from './relations.js';

/** What there is to choose from. `spouse`: the parent already in the tree, when a second one is being added. */
export function relationTo(app, anchor, relation) {
  return {
    anchor,
    relation,
    spouse: firstParent(app, anchor, relation),
    hasBothParents: relation === 'parent' && app.ix.biological(anchor.id).length >= 2,
    parents: relation === 'child' ? otherParents(app, anchor) : [],
    children: sharedChildren(app, anchor, relation),
  };
}

/** The likely answers, chosen at the start. All of them are texts: `children` holds IDs with spaces between them. */
export const firstAnswers = ({ ix }, { anchor, relation, spouse, hasBothParents, parents, children }) => ({
  sex: spouse ? bySex(spouse.sex, 'F', 'M', '') : '',
  parentKind: hasBothParents ? 'step' : 'biological',
  kind: 'marriage',
  other: parents[0]?.[0] ?? '',
  otherKind: '',
  children: likelyShared(ix, anchor.id, relation, children).join(' '),
});

/** Takes over what was chosen in one of the fields below. */
export function takeAnswer(answers, el, { name, value }) {
  if (name === 'children')
    answers.children = $$('[name="children"]:checked', el)
      .map((input) => input.value)
      .join(' ');
  else if (name in answers) answers[name] = value;
  if (name === 'parentKind' || name === 'other') answers.otherKind = ''; // the likely one again
}

/**
 * What the other parent is to the child. Asked only when the first one is not a biological parent, and at first it is the likely
 * one: people adopt together, and a stepmother is with the father.
 */
const otherKindOf = ({ parentKind, otherKind }) =>
  otherKind || (parentKind === 'step' ? 'biological' : parentKind);

/** A step-parent need not be with the other parent, nor be a parent of the siblings. */
const isStepIn = ({ relation }, answers) => relation === 'parent' && answers.parentKind !== 'biological';

const asksAboutCouple = ({ data }, about, answers, existing) =>
  about.relation === 'partner' ||
  (!!about.spouse &&
    !isStepIn(about, answers) &&
    !(existing && data.holders.has(relationKey('partner', about.spouse.id, existing))));

/** The relation to save. `existing`: ID of someone already in the tree. */
export function relativeFrom(app, about, answers, existing) {
  const { relation, spouse } = about;
  const isCouple = asksAboutCouple(app, about, answers, existing);
  return {
    relation,
    existing,
    other: answers.other || null,
    otherKind: answers.other ? otherKindOf(answers) : undefined,
    spouse: isCouple && spouse ? spouse.id : null,
    kind: isCouple ? answers.kind : undefined,
    parentKind: relation === 'partner' ? undefined : answers.parentKind,
    children: isStepIn(about, answers) ? [] : answers.children.split(' ').filter(Boolean),
  };
}

// ---- Form ----
/** `sex` of the parent, because the kinds read: father, stepfather and so on. */
const parentKindOptions = (sex, selected, isFull = false) =>
  selectOptions(
    Object.entries(parentWords(sex)).filter(([kind]) => !isFull || kind !== 'biological'),
    selected,
  );

function parentKindField({ anchor, relation, hasBothParents }, { parentKind }, sex) {
  const label = relation === 'parent' ? tr`Type of parent` : tr`Who is ${fullName(anchor)} to the child?`;
  return html`<label
      >${label}<drop-list name="parentKind">
        ${parentKindOptions(relation === 'child' ? anchor.sex : sex, parentKind, hasBothParents)}
      </drop-list></label
    >
    ${hasBothParents && html`<p class="hint">Two biological parents are already entered.</p>`}`;
}

function otherParentFields({ ix }, { parents }, answers) {
  const other = ix.byId.get(answers.other);
  return html`<label
      >Other parent<drop-list name="other">
        ${selectOptions([...parents, ['', tr`I don’t know / someone else`]], answers.other)}
      </drop-list></label
    >
    ${
      other &&
      answers.parentKind !== 'biological' &&
      html`<label
        >${tr`Who is ${fullName(other)} to the child?`}<drop-list name="otherKind">
          ${parentKindOptions(other.sex, otherKindOf(answers))}
        </drop-list></label
      >`
    }`;
}

const partnerKindField = ({ spouse }, { kind }) =>
  html`<label
    >${tr`Type of relationship`}${spouse && `: ${fullName(spouse)}`}<drop-list name="kind">
      ${selectOptions(Object.entries(COUPLE_KINDS), kind)}
    </drop-list></label
  >`;

function childrenField({ ix }, { children }, answers) {
  const ticked = answers.children.split(' ');
  return html`<fieldset>
    <legend>Also a parent of</legend>
    ${children.map((id) => checkField('children', id, fullName(ix.byId.get(id)), '', { checked: ticked.includes(id) }))}
  </fieldset>`;
}

const parentSexField = ({ sex }) =>
  switchField(
    'sex',
    tr`Who is it?`,
    [
      ['M', tr`Father`],
      ['F', tr`Mother`],
    ],
    sex,
  );

/** `existing`: someone already in the tree, once chosen. */
export function relationFields(app, about, answers, existing) {
  const { relation, parents, children } = about;
  const sex = existing ? existing.sex : answers.sex;
  return html`${relation === 'parent' && !existing && parentSexField(answers)}
  ${relation !== 'partner' && parentKindField(about, answers, sex)}
  ${asksAboutCouple(app, about, answers, existing?.id) && partnerKindField(about, answers)}
  ${parents.length > 0 && otherParentFields(app, about, answers)}
  ${children.length > 0 && !isStepIn(about, answers) && childrenField(app, about, answers)}`;
}

// ---- What follows from the relation ----
/** People already in the tree who can get this relation, the most likely ones first. */
export function possiblePeople({ ix }, { anchor, relation }) {
  const { id } = anchor;
  const taken = new Set(cannotBe(ix, id, relation));
  if (relation === 'partner')
    for (const mate of ix.mates(id)) if (!ix.partners(id).includes(mate)) taken.delete(mate);
  return likelyFirst(
    [...ix.byId.values()].filter((p) => !taken.has(p.id)),
    anchor,
    relation,
  );
}

/** The biological parents of a child being added, as chosen. */
export function chosenParents({ ix }, { anchor, relation }, answers) {
  if (relation !== 'child') return [];
  const isOther =
    answers.other && (answers.parentKind === 'biological' || otherKindOf(answers) === 'biological');
  return [answers.parentKind === 'biological' && anchor, isOther && ix.byId.get(answers.other)].filter(
    Boolean,
  );
}

/** The surname after the parents, or after the husband or wife. */
export function likelySurname(app, about, answers, sex) {
  const { ix } = app;
  const { anchor, relation, spouse } = about;
  if (relation === 'child') {
    const both = [anchor, ix.byId.get(answers.other)].filter(Boolean);
    return surnameAfterFather(chosenParents(app, about, answers), sex) || surnameAfterFather(both, sex);
  }
  const partner = relation === 'partner' ? anchor : spouse;
  if (!partner || !asksAboutCouple(app, about, answers) || answers.kind === 'partner') return '';
  const byIds = (ids) => ids.map((id) => ix.byId.get(id));
  return surnameAfterSpouse(partner, sex, {
    partners: byIds(ix.partners(partner.id)),
    parents: byIds(ix.biological(partner.id)),
  });
}

// ---- Files ----
/** Someone already in the tree needs no choice: a file they share with the anchor will do, or else the one of the anchor. */
export function filesForExisting({ data }, anchor, existing) {
  const own = ownFiles(data, anchor);
  const shared = own.filter((id) => ownFiles(data, existing).includes(id));
  return shared.length ? shared : own.slice(0, 1);
}

/** A relation needs both people in the file, so everyone it is about goes there too. Empty when all of them are there. */
export function copiedNote({ data, ix }, { anchor }, { existing, other, spouse, children }, files) {
  const involved = [anchor.id, existing, other, spouse, ...children]
    .filter(Boolean)
    .map((id) => ix.byId.get(id));
  const copied = data.files.flatMap(({ id, name }, i) => {
    const missing = files.includes(id) ? involved.filter((p) => !p.sources.includes(i)) : [];
    return missing.length ? tr`We will also copy to ${name}: ${missing.map(fullName).join(', ')}.` : [];
  });
  return copied.length ? [...copied, tr`A relation needs everyone in one file.`].join(' ') : '';
}
