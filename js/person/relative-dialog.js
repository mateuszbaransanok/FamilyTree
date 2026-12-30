import { COUPLE_KINDS, bySex } from '../family/kinds.js';
import { relationKey } from '../family/links.js';
import { relations } from '../family/kin.js';
import { fullName, knownName, nameWithYears } from '../family/names.js';
import { surnameAfter } from '../family/surnames.js';
import { tr } from '../i18n/i18n.js';
import { messageOf } from '../lib/errors.js';
import { confirmDialog, dialog } from '../ui/dialog.js';
import { $, $$, focusWithMouse, html, onButtons, put } from '../ui/dom.js';
import { busy, showError } from '../ui/feedback.js';
import { checkField, formEnd, selectOptions } from '../ui/form.js';
import { blankPerson, ownFiles } from './draft.js';
import { personRow } from './entry.js';
import { aboutPerson, likelyFirst, namesakes, sameRelatives } from './find-people.js';
import { surnameAfterSpouse } from './name-hints.js';
import { personFields, personHeader } from './person-fields.js';
import { personForm } from './person-form.js';
import { connectPicker, personPicker } from './person-picker.js';
import { RELATIONS, cannotBe, closeRelatives, likelyShared, parentWords } from './relations.js';
import { addedPhotos, readPersonForm } from './validate.js';

// ---- Who can be chosen ----
function existingPeople({ ix }, anchor, relation) {
  if (!anchor) return [];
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

/** The current partner first. */
const otherParents = ({ ix }, anchor) =>
  ix
    .mates(anchor.id)
    .reverse()
    .map((id) => [id, fullName(ix.byId.get(id))]);

/** The parent already in the tree, when a second one is being added. */
function firstParent({ ix }, anchor, relation) {
  const known = relation === 'parent' ? ix.biological(anchor.id) : [];
  return known.length === 1 ? ix.byId.get(known[0]) : null;
}

/** Children with one parent who could also have the new person as a parent. */
function sharedChildren({ ix }, anchor, relation) {
  const candidates = { parent: ix.siblings, partner: ix.children }[relation]?.(anchor.id) || [];
  return candidates.filter((id) => ix.biological(id).length === 1);
}

// ---- Form ----
const modeSwitch = html`<div class="seg" role="group">
  <button type="button" data-mode="new" aria-pressed="true">New person</button>
  <button type="button" data-mode="old" aria-pressed="false">Already in the tree</button>
</div>`;

const existingField = () =>
  html`<div data-part="old" hidden>
    <input type="hidden" name="existing" />
    ${personPicker(tr`Find a person`)}
  </div>`;

const otherParentField = (options) =>
  html`<label
      >Other parent<drop-list name="other">
        ${selectOptions(options)}
        <option value="">I don’t know / someone else</option>
      </drop-list></label
    ><label data-other-kind hidden
      ><span></span><drop-list name="otherKind">${parentKindOptions('', false)}</drop-list></label
    >`;

/** `sex` of the parent, because the kinds read: father, stepfather and so on. */
const parentKindOptions = (sex, isFull, selected = isFull ? 'step' : 'biological') =>
  selectOptions(
    Object.entries(parentWords(sex)).filter(([kind]) => !isFull || kind !== 'biological'),
    selected,
  );

function parentKindField(anchor, relation, sex, isFull) {
  const label = relation === 'parent' ? tr`Type of parent` : tr`Who is ${fullName(anchor)} to the child?`;
  return html`<label
      >${label}<drop-list name="parentKind"> ${parentKindOptions(sex, isFull)} </drop-list></label
    >
    ${isFull && html`<p class="hint">Two biological parents are already entered.</p>`}`;
}

/** `ticked`: those of them ticked at the start. */
const childrenField = (ix, children, ticked) =>
  html`<fieldset data-children>
    <legend>Also a parent of</legend>
    ${children.map((id) => checkField('children', id, fullName(ix.byId.get(id)), '', { checked: ticked.includes(id) }))}
  </fieldset>`;

/** `spouse`: the parent already in the tree, when a second one is being added. */
const partnerKindField = (spouse) =>
  html`<label data-couple
    >${tr`Type of relationship`}${spouse && `: ${fullName(spouse)}`}<drop-list name="kind">
      ${selectOptions(Object.entries(COUPLE_KINDS), 'marriage')}
    </drop-list></label
  >`;

const hasFileChoice = ({ files, hidden }, chosen) =>
  !!chosen && [...files, ...hidden].filter((file) => file.canEdit).length > 1;

/** Folded, because the usual files are ticked already. `chosen`: their IDs. */
function fileField({ files, hidden }, chosen) {
  const row = ({ id, name }, note = '') =>
    html`<li class="row">
      ${checkField('files', id, html`<b>${name}</b>`, note, { checked: chosen.includes(id), disabled: !!note })}
    </li>`;
  const editable = (list) => list.filter((file) => file.canEdit);
  return html`<details class="file-choice" data-part="new" ${!chosen.length && html`open`}>
    <summary>
      <span>Saved in: <b data-saved-in></b></span>
    </summary>
    <ul>
      ${editable(files).map((file) => row(file))}
      ${editable(hidden).map((file) => row(file, tr`hidden in the tree, so first show it in “Files”`))}
    </ul>
  </details>`;
}

function content(app, { anchor, relation, title, files, isMe, spouse, isFull, people }, state) {
  const parents = relation === 'child' ? otherParents(app, anchor) : [];
  const children = anchor ? sharedChildren(app, anchor, relation) : [];
  const relatives = anchor ? [anchor.id, ...closeRelatives(app.ix, anchor.id)] : [];
  const ticked = anchor ? likelyShared(app.ix, anchor.id, relation, children) : [];
  const parentSex = relation === 'child' ? anchor.sex : state.values.sex;
  return html`<h2>${relation ? tr`Add ${RELATIONS[relation].whom}` : title}</h2>
    ${anchor && html`<p class="muted">For: ${fullName(anchor)}</p>`} ${people.length > 0 && modeSwitch}
    <form novalidate>
      ${existingField()}
      <div class="fields" data-part="new">
        ${personHeader(state, html`<h3 data-name>${knownName(state.values) || tr`New person`}</h3>`)}
      </div>
      ${
        relation &&
        html`<section>
          <h3>Relation</h3>
          ${relation !== 'partner' && parentKindField(anchor, relation, parentSex, isFull)}
          ${(relation === 'partner' || spouse) && partnerKindField(spouse)}
          ${parents.length > 0 && otherParentField(parents)}
          ${children.length > 0 && childrenField(app.ix, children, ticked)}
        </section>`
      }
      ${hasFileChoice(app.data, files) && fileField(app.data, files)}
      <p class="hint" data-copied hidden></p>
      <div data-part="new">${personFields(app, state, { relatives, hasAccount: !isMe })}</div>
      <div class="form-end">${formEnd(tr`Add`)}</div>
    </form>`;
}

function readRelation(el, form, { relation, spouse }, mode) {
  const inputs = form.elements;
  const isCouple = !!$('[data-couple]:not([hidden])', el);
  return {
    relation,
    existing: mode === 'old' ? inputs.existing.value : undefined,
    other: inputs.other?.value || null,
    otherKind: (inputs.other?.value && inputs.otherKind.value) || undefined,
    spouse: isCouple && spouse ? spouse.id : null,
    kind: isCouple ? inputs.kind.value : undefined,
    parentKind: inputs.parentKind?.value,
    children: $$('[data-children]:not([hidden]) :checked', el).map((input) => input.value),
  };
}

function readRelative(el, form, about, mode, { values, newPhotos }) {
  const relative = readRelation(el, form, about, mode);
  if (mode === 'old') return relative;
  const person = readPersonForm(values, { newPhotos });
  return {
    ...relative,
    person: { ...person, ...addedPhotos(newPhotos, person) },
    sharing: { share: values.share, shareMessage: values.shareMessage },
  };
}

/** Asks about people in the tree who may be the one being added. Returns false when the user goes back to the form. */
async function isSomeoneNew({ ix }, anchor, relative, canChoose) {
  const same = namesakes([...ix.byId.values()], relative.person, sameRelatives(ix, anchor, relative));
  if (!same.length) return true;
  return confirmDialog(
    tr`Is it the same person?`,
    html`<p>Someone like that is already in the tree:</p>
      ${same.map((p) => html`<div class="chip">${personRow(p, nameWithYears(p), aboutPerson(ix, p))}</div>`)}
      ${same.some(canChoose) && html`<p class="muted">If it is them, go back and choose “Already in the tree”.</p>`}`,
    tr`Add another person`,
    { back: tr`Go back`, kind: 'primary' },
  );
}

/** Saves nothing: hands the entry to `onDone`. Without `anchor` it is a person with no relationships, under `title`. `files`: IDs of the files ticked at the start; `onDone` also gets the chosen ones. `isMe`: the account is known. */
export function relativeDialog(app, { anchor, relation, title, files, isMe = false, onDone }) {
  const spouse = firstParent(app, anchor, relation);
  const people = existingPeople(app, anchor, relation);
  const isFull = relation === 'parent' && app.ix.biological(anchor.id).length >= 2;
  const state = blankPerson({
    sex: spouse ? bySex(spouse.sex, 'F', 'M', '') : '',
  });
  const el = dialog(content(app, { anchor, relation, title, files, isMe, spouse, isFull, people }, state), {
    className: 'wide',
  });
  const form = $('form', el);
  const inputs = form.elements;
  let mode = 'new';
  let firstKind; // for these two the kind of the other parent was last drawn
  let otherId;

  // ---- Files ----
  const boxes = $$('[name="files"]', el);
  /** Someone already in the tree needs no choice: a file they share with the anchor will do, or else the one of the anchor. */
  const chosenFiles = () => {
    const existing = app.ix.byId.get(inputs.existing.value);
    if (mode === 'old' && existing) {
      const own = ownFiles(app.data, anchor);
      const shared = own.filter((id) => ownFiles(app.data, existing).includes(id));
      return shared.length ? shared : own.slice(0, 1);
    }
    return boxes.length ? boxes.filter((box) => box.checked).map((box) => box.value) : files;
  };
  /** A relation needs both people in the file, so everyone it is about goes there too. */
  const drawFiles = () => {
    if (!files) return;
    const chosen = chosenFiles();
    const nameOf = (id) => app.data.files.find((file) => file.id === id).name;
    const savedIn = $('[data-saved-in]', el);
    if (savedIn) savedIn.textContent = chosen.map(nameOf).join(', ') || tr`choose a file`;
    const {
      existing,
      other,
      spouse: partner,
      children = [],
    } = readRelation(el, form, { relation, spouse }, mode);
    const involved = [anchor?.id, existing, other, partner, ...children]
      .filter(Boolean)
      .map((id) => app.ix.byId.get(id));
    const copied = app.data.files.flatMap(({ id, name }, i) => {
      const missing = chosen.includes(id) ? involved.filter((p) => !p.sources.includes(i)) : [];
      return missing.length ? tr`We will also copy to ${name}: ${missing.map(fullName).join(', ')}.` : [];
    });
    const note = $('[data-copied]', el);
    note.hidden = !copied.length || (mode === 'old' && !existing);
    note.textContent = [...copied, tr`A relation needs everyone in one file.`].join(' ');
  };

  /** The words follow the sex. A step-parent need not be with the other parent, nor be a parent of the siblings. */
  const drawParent = () => {
    if (relation !== 'parent') return;
    const existing = mode === 'old' ? inputs.existing.value : '';
    const sex = mode === 'old' ? app.ix.byId.get(existing)?.sex : state.values.sex;
    put(inputs.parentKind, parentKindOptions(sex, isFull, inputs.parentKind.value));
    inputs.parentKind.read();
    const isBiological = inputs.parentKind.value === 'biological';
    const areCouple = spouse && existing && app.data.holders.has(relationKey('partner', spouse.id, existing));
    const [couple, children] = [$('[data-couple]', el), $('[data-children]', el)];
    if (couple) couple.hidden = !isBiological || areCouple;
    if (children) children.hidden = !isBiological;
  };
  /**
   * What the other parent is to the child. Asked only when the first one is not a biological parent, and then the answer is
   * at first the likely one: people adopt together, and a stepmother is with the father.
   */
  const drawOtherKind = () => {
    if (!inputs.otherKind) return;
    const other = app.ix.byId.get(inputs.other.value);
    const first = inputs.parentKind.value;
    const field = $('[data-other-kind]', el);
    field.hidden = !other || first === 'biological';
    const isAnswered = !field.hidden && firstKind === first && otherId === other.id;
    const likely = first === 'step' ? 'biological' : first;
    const kind = isAnswered ? inputs.otherKind.value : likely;
    [firstKind, otherId] = [first, other?.id];
    put(inputs.otherKind, parentKindOptions(other?.sex, false, kind));
    inputs.otherKind.read();
    if (other) $('span', field).textContent = tr`Who is ${fullName(other)} to the child?`;
  };
  /** The biological parents of a child being added, as chosen in the form. */
  const parents = () => {
    if (relation !== 'child') return [];
    const other = app.ix.byId.get(inputs.other?.value);
    const isBiological = (field) => field?.value === 'biological';
    return [isBiological(inputs.parentKind) && anchor, isBiological(inputs.otherKind) && other].filter(
      Boolean,
    );
  };
  /** The surname follows the parents or the husband or wife, and the sex, until someone types their own. */
  const likelySurname = () => {
    const { sex } = state.values;
    if (relation === 'child') {
      const other = app.ix.byId.get(inputs.other?.value);
      const found = surnameAfter(parents(), sex) ?? surnameAfter([anchor, other].filter(Boolean), sex);
      return found?.surname ?? '';
    }
    const partner = relation === 'partner' ? anchor : spouse;
    const isMarried = !!$('[data-couple]:not([hidden])', el) && inputs.kind.value !== 'partner';
    if (!partner || !isMarried) return '';
    const byIds = (ids) => ids.map((id) => app.ix.byId.get(id));
    return surnameAfterSpouse(partner, sex, {
      partners: byIds(app.ix.partners(partner.id)),
      parents: byIds(app.ix.biological(partner.id)),
    });
  };
  const fillSurname = () => {
    const surname = likelySurname();
    if (state.values.last_name !== state.filled.last_name || surname === state.filled.last_name) return;
    state.filled.last_name = surname;
    fields.setText('last_name', surname);
  };
  state.filled = { last_name: '' };
  const update = () => {
    drawParent();
    drawOtherKind();
    fillSurname();
    drawFiles();
    fields.drawShare();
  };
  const fields = personForm(el, app, state, {
    isNew: true,
    files: () => chosenFiles() ?? [],
    parents,
    onChange: update,
    onSelect: update,
  });
  const kin = anchor ? relations(app.ix, anchor.id) : new Map();
  const finder = connectPicker($('.picker', el), {
    ix: app.ix,
    people,
    extraOf: (p) => kin.has(p.id) && tr`Now: ${kin.get(p.id)}`,
    onPick: (p) => {
      inputs.existing.value = p?.id || '';
      drawParent();
      drawFiles();
    },
  });
  onButtons(el, {
    gravePin: fields.openGraveMap,
    mode: (next) => {
      mode = next;
      $$('[data-mode]', el).forEach((b) => b.setAttribute('aria-pressed', b.dataset.mode === mode));
      $$('[data-part]', el).forEach((part) => {
        part.hidden = part.dataset.part !== mode;
      });
      drawParent();
      drawFiles();
      if (mode === 'old') focusWithMouse(finder);
    },
  });
  update();
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (mode === 'old' && !inputs.existing.value) {
      showError(el, tr`Choose a person from the list.`, finder);
      return;
    }
    const chosen = chosenFiles();
    if (chosen && !chosen.length) {
      $('.file-choice', el).open = true;
      showError(
        el,
        tr`Tick at least one file to save to.`,
        boxes.find((box) => !box.disabled),
      );
      return;
    }
    let relative;
    try {
      relative = readRelative(el, form, { relation, spouse }, mode, state);
    } catch (error) {
      showError(el, messageOf(error), inputs[error.field]);
      return;
    }
    const { submitter } = event;
    if (relative.person && !(await isSomeoneNew(app, anchor, relative, (p) => people.includes(p)))) return;
    busy(submitter, async () => {
      await onDone(relative, chosen);
      el.close();
    });
  };
  focusWithMouse(inputs.first_name);
}
