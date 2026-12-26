import { COUPLE_KINDS, PARENT_KINDS } from '../family/kinds.js';
import { byName, fullName, nameWithYears } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { dialog } from '../ui/dialog.js';
import { $, $$, focusWithMouse, html, onButtons } from '../ui/dom.js';
import { busy, showError } from '../ui/feedback.js';
import { selectOptions } from '../ui/form.js';
import { blankPerson } from './draft.js';
import { personFields, personHeader } from './person-fields.js';
import { personForm } from './person-form.js';
import { RELATIONS, closeRelatives, parentWords } from './relations.js';
import { addedPhotos, readPersonForm } from './validate.js';

// ---- Who can be chosen ----
function existingPeople({ ix }, anchor) {
  if (!anchor) return [];
  const { id } = anchor;
  const taken = new Set([id, ...closeRelatives(ix, id)]);
  return [...ix.byId.values()].filter((p) => !taken.has(p.id)).sort(byName);
}

/** The current partner first. */
const otherParents = ({ ix }, anchor) =>
  ix
    .partners(anchor.id)
    .reverse()
    .map((id) => [id, fullName(ix.byId.get(id))]);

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

const existingField = (people) =>
  html`<div data-part="old" hidden>
    <label
      >Choose a person<select name="existing">
        <option value="">Choose…</option>
        ${selectOptions(people.map((p) => [p.id, nameWithYears(p)]))}
      </select></label
    >
  </div>`;

const otherParentField = (options) =>
  html`<label
    >Other parent<select name="other">
      ${selectOptions(options)}
      <option value="">I don’t know / someone else</option>
    </select></label
  >`;

function parentKindField(anchor, relation, isFull) {
  const names = relation === 'child' ? parentWords(anchor.sex) : PARENT_KINDS;
  const options = Object.entries(names).filter(([kind]) => !isFull || kind !== 'biological');
  const label = relation === 'parent' ? tr`Type of parent` : tr`Who is ${fullName(anchor)} to the child?`;
  return html`<label
      >${label}<select name="parentKind">
        ${selectOptions(options, isFull ? 'step' : 'biological')}
      </select></label
    >
    ${isFull && html`<p class="hint">Two biological parents are already entered.</p>`}`;
}

const childrenField = (ix, children, isChecked) =>
  html`<fieldset data-children>
    <legend>Also a parent of</legend>
    ${children.map(
      (id) =>
        html`<label class="check"
          ><input type="checkbox" name="children" value="${id}" ${isChecked && html`checked`} />${fullName(
            ix.byId.get(id),
          )}</label
        >`,
    )}
  </fieldset>`;

const partnerKindField = html`<label
  >Type of relationship<select name="kind">
    ${selectOptions(Object.entries(COUPLE_KINDS), 'marriage')}
  </select></label
>`;

const fileField = (files) =>
  html`<label
    >Save in file<select name="file">
      ${selectOptions(files.map((file) => [file.id, file.name]))}
    </select></label
  >`;

function content(app, { anchor, relation, title, files, isMe }, state) {
  const people = existingPeople(app, anchor);
  const parents = relation === 'child' ? otherParents(app, anchor) : [];
  const children = anchor ? sharedChildren(app, anchor, relation) : [];
  const relatives = anchor ? [anchor.id, ...closeRelatives(app.ix, anchor.id)] : [];
  const isFull = relation === 'parent' && app.ix.biological(anchor.id).length >= 2;
  return html`<h2>${relation ? tr`Add ${RELATIONS[relation].whom}` : title}</h2>
    ${anchor && html`<p class="muted">For: ${fullName(anchor)}</p>`} ${people.length > 0 && modeSwitch}
    <form novalidate>
      ${existingField(people)}
      <div class="fields" data-part="new">
        ${personHeader(state, html`<h3 data-name>${fullName(state.values) || tr`New person`}</h3>`)}
      </div>
      ${
        relation &&
        html`<section>
          <h3>Relation</h3>
          ${relation === 'partner' ? partnerKindField : parentKindField(anchor, relation, isFull)}
          ${parents.length > 0 && otherParentField(parents)}
          ${children.length > 0 && childrenField(app.ix, children, relation === 'parent')}
        </section>`
      }
      ${files.length > 1 && fileField(files)}
      <div data-part="new">${personFields(app, state, { relatives, hasAccount: !isMe })}</div>
      <p class="err" role="alert" hidden></p>
      <div class="actions">
        <button type="button" class="btn" data-close>Cancel</button>
        <button class="btn primary">Add</button>
      </div>
    </form>`;
}

function readRelative(el, form, relation, mode, { values, newPhotos }) {
  const inputs = form.elements;
  const relative = {
    relation,
    other: inputs.other?.value || null,
    file: inputs.file?.value,
    kind: inputs.kind?.value,
    parentKind: inputs.parentKind?.value,
    children: $$('[data-children]:not([hidden]) :checked', el).map((input) => input.value),
  };
  if (mode === 'old') return { ...relative, existing: inputs.existing.value };
  const person = readPersonForm(values);
  return { ...relative, person: { ...person, ...addedPhotos(newPhotos, person) } };
}

/** Saves nothing: hands the entry to `onDone`. Without `anchor` it is a person with no relationships, under `title`. `isMe`: the account is known. */
export function relativeDialog(app, { anchor, relation, title, files = [], isMe = false, onDone }) {
  const state = blankPerson({ last_name: relation === 'child' ? anchor.last_name : '' });
  const el = dialog(content(app, { anchor, relation, title, files, isMe }, state), { className: 'wide' });
  const form = $('form', el);
  const inputs = form.elements;
  let mode = 'new';

  const { findTown, openGraveMap } = personForm(el, app, state, { namePlaceholder: tr`New person` });
  onButtons(el, {
    findTown,
    gravePin: openGraveMap,
    mode: (next) => {
      mode = next;
      $$('[data-mode]', el).forEach((b) => b.setAttribute('aria-pressed', b.dataset.mode === mode));
      $$('[data-part]', el).forEach((part) => {
        part.hidden = part.dataset.part !== mode;
      });
    },
  });
  // Siblings are only suggested for a biological parent: one child's stepmother need not be another's.
  const childrenBox = $('[data-children]', el);
  if (relation === 'parent' && childrenBox) {
    const update = () => {
      childrenBox.hidden = inputs.parentKind.value !== 'biological';
    };
    inputs.parentKind.onchange = update;
    update();
  }
  form.onsubmit = (event) => {
    event.preventDefault();
    if (mode === 'old' && !inputs.existing.value) {
      showError(el, tr`Choose a person from the list.`, inputs.existing);
      return;
    }
    let relative;
    try {
      relative = readRelative(el, form, relation, mode, state);
    } catch (error) {
      showError(el, error.message, inputs[error.field]);
      return;
    }
    busy(event.submitter, async () => {
      await onDone(relative);
      el.close();
    });
  };
  focusWithMouse(inputs.first_name);
}
