// The card in edit mode: every change goes to the draft, and after leaving the card to the list to save (commit.js).
import { PHOTO_FIELDS, TEXT_FIELDS, fieldOf, parsePin } from '../data/fields.js';
import { tr } from '../i18n/i18n.js';
import { messageOf } from '../lib/errors.js';
import { $, $$, onButtons, put, redraw } from '../ui/dom.js';
import { showError, toast } from '../ui/feedback.js';
import { warnField } from '../ui/form.js';
import { dateTexts, diesTooEarly } from './age-check.js';
import { commitRelative } from './commit.js';
import { conflictsOf, deathQuestions, inOrder } from './conflicts.js';
import {
  extraParents,
  filesOf,
  isUnsettled,
  linkedDraft,
  ownFiles,
  removeEverywhere,
  unlinkedDraft,
} from './draft.js';
import { editForm } from './edit-form.js';
import { drawDifferences, openAgain } from './differences.js';
import { relationEditor } from './edit-relations.js';
import { filesSection, removalSection } from './files-section.js';
import { inputOf, toInput } from './labels.js';
import { drawKeptValues, isSameInCard } from './kept-values.js';
import { linkDialog } from './link-dialog.js';
import { personForm } from './person-form.js';
import { relativeDialog } from './relative-dialog.js';
import { RELATIONS, kindOf, relationId, splitRelationId } from './relations.js';
import { removedSince } from './removed-relations.js';
import { chosenTwin, twinSection } from './twins.js';
import { restorePerson } from '../app/bring-back.js';

const TOO_MANY_PARENTS = tr`There can be one biological mother and one biological father. Change the type or remove one of them.`;

/** `isLocked`: no file with the person may be edited, so the form only shows them. */
export function renderEdit(el, app, { isLocked = false } = {}) {
  const { ix, draft } = app;
  const { values, initial, id, newPhotos, resolved } = draft;
  const conflicts = inOrder(
    draft.link?.conflicts || new Map([...conflictsOf(app.data, id), ...(draft.typed ?? [])]),
  );
  const { isLifeUnclear, isDateUnclear } = deathQuestions(conflicts);

  put(el, editForm(app, draft, conflicts, isLocked));
  const form = $('form', el);
  const inputs = form.elements;

  // ---- Refreshing parts ----
  const drawWarning = () => !isLocked && drawDifferences(el, draft);
  const drawFiles = () => put($('[data-files]', el), filesSection(app, draft));
  let shownTwins = '';
  /** Drawn again only when other people fit, so that the choice among them stays. */
  const drawTwin = () => {
    const section = (!isLocked && twinSection(app, draft)) || '';
    if (String(section) !== shownTwins) redraw($('[data-twin]', el), section);
    shownTwins = String(section);
  };
  const drawRemoval = () => redraw($('[data-removal]', el), removalSection(app.data, draft));
  /** A triangle next to the name of each field with a date that cannot be right. */
  const drawAges = () => {
    const dates = dateTexts(ix, id, draft);
    const isWrong = diesTooEarly(values); // both dates get a red edge, as long as it lasts
    for (const name of ['birth_date', 'death_date']) warnField(inputs[name], dates[name], { isWrong });
  };
  const drawRelations = () => {
    redraw(
      $('[data-relations]', el),
      Object.keys(RELATIONS).map((relation) => relationEditor(app, draft, relation)),
    );
    drawAges();
    drawWarning();
  };
  const isTaken = (field, value) => !isUnsettled(draft, field) && isSameInCard(draft, field, value);
  /** Text fields, the address and the sex: they stay empty until someone settles the difference. */
  const isEmptied = (field) =>
    !isLocked &&
    conflicts.has(field) &&
    (field !== 'death' || isDateUnclear) &&
    ['sex', 'account', ...TEXT_FIELDS].includes(inputOf(field));
  const hints = new Map(
    [...conflicts.keys()].map((field) => [field, inputs[inputOf(field)]?.placeholder || '']),
  );
  const drawUnsettled = () => {
    for (const field of [...conflicts.keys()].filter(isEmptied)) {
      const name = inputOf(field);
      const isWaiting = isUnsettled(draft, field);
      if (name === 'sex') {
        if (isWaiting) inputs.sex.forEach((input) => (input.checked = false));
        continue;
      }
      if (isWaiting) inputs[name].value = '';
      inputs[name].placeholder = isWaiting ? tr`choose below or type` : hints.get(field);
    }
  };
  const drawChoices = () => {
    $$('[data-take]', el).forEach((button) => {
      const { take, index } = button.dataset;
      button.setAttribute('aria-pressed', isTaken(take, conflicts.get(take)[index].value));
    });
    $$('[data-life]', el).forEach((button) => {
      const isChosen = !isUnsettled(draft, 'death') && values.deceased === (button.dataset.life === 'dead');
      button.setAttribute('aria-pressed', isChosen);
    });
    for (const list of $$('[data-choice]:not([data-choice=""])', el)) {
      list.classList.remove('is-open');
      list.classList.toggle('is-settled', !isUnsettled(draft, list.dataset.choice));
    }
    inputs.deceased.indeterminate = !isLocked && isLifeUnclear && isUnsettled(draft, 'death');
    drawUnsettled();
    drawKeptValues(el, app.data, draft);
    drawWarning();
  };
  const hideError = () => showError(el, '');
  /** Whatever someone types settles the difference, also the value that the tree shows now. An emptied field waits again. */
  const settle = (field) => {
    resolved.delete(field);
    const isGiven = field === 'sex' || inputs[inputOf(field)]?.value;
    if (isEmptied(field) && isGiven && isUnsettled(draft, field)) resolved.add(field);
    drawChoices();
  };
  const replaceDraft = (next) => {
    app.draft = next;
    renderEdit(el, app);
    app.showChanges();
    el.scrollTop = 0;
  };

  // ---- Fields ----
  const fields = personForm(el, app, draft, {
    files: () => filesOf(app.data, draft.base),
    parents: () => ix.biological(id).map((parent) => ix.byId.get(parent)),
    onChange: (field) => {
      hideError();
      settle(field);
      drawAges();
      drawTwin();
      app.showChanges();
    },
    isWaiting: (field) => !isLocked && conflicts.has(field) && isUnsettled(draft, field),
    whenEmpty: (name) => (isEmptied(fieldOf(name)) ? initial[name] : ''),
    onSelect: ({ name, value, checked, dataset: { kind } }) => {
      if (kind) setKind(kind, value);
      // Moving the switch is an answer too, also back to what the tree shows.
      if (name === 'deceased' && isLifeUnclear) takeLife(checked ? 'dead' : 'alive');
    },
  });
  const { drawFace, drawGravePhoto, drawDeath, setGravePin, openGraveMap } = fields;
  const takeValue = (field, button) => {
    const { value } = conflicts.get(field)[button.dataset.index];
    const input = inputOf(field);
    hideError();
    if (field === 'grave_pin') setGravePin(parsePin(value));
    else {
      values[input] = toInput(field, value);
      if (!PHOTO_FIELDS.includes(field)) inputs[input].value = values[input];
    }
    if (PHOTO_FIELDS.includes(field)) delete newPhotos[field];
    if (field === 'death') {
      values.deceased = inputs.deceased.checked = true;
      drawDeath();
    }
    fields.drawShare();
    resolved.add(field);
    drawFace();
    drawGravePhoto();
    fields.drawGravePin();
    drawChoices();
    drawAges();
    button.closest('.answers').querySelector('.again').focus({ preventScroll: true, focusVisible: false }); // its row is folded now
  };

  /** Whoever is dead keeps the date shown in the tree. Another one can be chosen under the date. */
  const takeLife = (life) => {
    hideError();
    values.deceased = inputs.deceased.checked = life === 'dead';
    inputs.death_date.value = values.death_date;
    resolved.add('death');
    drawDeath();
    fields.drawShare();
    drawChoices();
    drawAges();
  };

  // ---- Relationships ----
  /** Changes the draft, and reverts it when there would be too many biological parents. */
  const changeParents = (change, undo) => {
    const before = extraParents(ix, draft); // the files may already hold too many, and then any correction is welcome
    change();
    if (extraParents(ix, draft) > before) {
      undo();
      toast(TOO_MANY_PARENTS, 'bad');
    }
    drawRelations();
  };
  /** `isSettled`: chosen from the different kinds in the files, so it goes to all of them, also when the tree shows it already. */
  const setKind = (key, kind, { isSettled = false } = {}) => {
    const { changedKinds } = draft;
    const [relation, other] = splitRelationId(key);
    const before = changedKinds.get(key);
    changeParents(
      () => {
        if (!isSettled && kind === kindOf(ix, id, relation, other)) changedKinds.delete(key);
        else changedKinds.set(key, kind);
      },
      () => {
        if (before) changedKinds.set(key, before);
        else changedKinds.delete(key);
      },
    );
  };
  const toggleRelation = (key) => {
    const { removedRelations, restoredRelations } = draft;
    const [relation, other] = splitRelationId(key);
    const removedKind = removedSince(app, id, relation).get(other);
    if (restoredRelations.delete(key)) drawRelations();
    else if (removedKind)
      changeParents(
        () => restoredRelations.set(key, removedKind),
        () => restoredRelations.delete(key),
      );
    else if (removedRelations.has(key))
      changeParents(
        () => removedRelations.delete(key),
        () => removedRelations.add(key),
      );
    else {
      removedRelations.add(key);
      draft.keptRelations.delete(key);
      drawRelations();
    }
  };

  /** Earlier changes in the card must already be in the tree, because the new relative may refer to them. */
  const addRelative = (relation) =>
    app.leaving(() => {
      const person = app.selected;
      const anchor = app.ix.byId.get(person);
      if (!anchor) return; // the card was accepted with a removal
      relativeDialog(app, {
        anchor,
        relation,
        files: ownFiles(app.data, anchor),
        onDone: (relative, files) => {
          commitRelative(app, person, relative, files);
          return app.reload();
        },
      });
    });
  const linkWith = (twin) => replaceDraft(linkedDraft(app, draft, twin));

  // ---- Events ----
  onButtons(el, {
    close: () => app.leaving(() => app.closeCard()),
    take: takeValue,
    life: takeLife,
    again: (_, button) => openAgain(button),
    takeKind: (value) => {
      const [relation, other, kind] = value.split(' ');
      setKind(relationId(relation, other), kind, { isSettled: true });
    },
    keepRelation: (key) => {
      if (!draft.keptRelations.delete(key)) draft.keptRelations.add(key);
      drawRelations();
    },
    removeEverywhere: () => {
      removeEverywhere(app.data, draft);
      drawRemoval();
    },
    restoreEverywhere: () => {
      draft.removeFrom.clear();
      drawRemoval();
    },
    add: addRelative,
    go: (other) => app.leaving(() => app.goTo(other)),
    toggleRelation,
    lockedRelation: (files) =>
      toast(
        tr`You cannot remove this relation, because it is in: ${files}. You have no rights to change it.`,
        'note',
      ),
    restorePerson: (other) => app.leaving(() => restorePerson(app, other)),
    gravePin: openGraveMap,
    removePhoto: fields.removePhoto,
    link: () => linkDialog(app, ix.byId.get(id), linkWith),
    joinTwin: () => {
      try {
        linkWith(chosenTwin(app, $('[data-twin]', el), draft));
      } catch (error) {
        toast(messageOf(error), 'bad');
      }
    },
    unlink: () => replaceDraft(unlinkedDraft(draft)),
  });
  form.onsubmit = (event) => {
    event.preventDefault();
    app.commit();
  };

  drawFiles();
  drawTwin();
  drawRemoval();
  drawRelations();
  drawChoices();
  if (isLocked)
    $$('input, textarea, button, drop-list', form)
      .filter((control) => !control.closest('[data-go], [data-close], help-tip'))
      .forEach((control) => control.setAttribute('disabled', ''));
}
