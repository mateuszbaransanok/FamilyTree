// The card in edit mode: every change goes to the draft, and after leaving the card to the list to save (commit.js).
import { PHOTO_FIELDS, parsePin, valueOf } from '../data/fields.js';
import { tr } from '../i18n/i18n.js';
import { $, $$, onButtons, onDoubleClick, put, redraw } from '../ui/dom.js';
import { showError, toast } from '../ui/feedback.js';
import { ageWarnings, yearWarnings } from './age-check.js';
import { commitRelative } from './commit.js';
import { conflictsOf } from './conflicts.js';
import {
  biologicalParentCount,
  linkedDraft,
  removeEverywhere,
  restoreEverywhere,
  unlinkedDraft,
} from './draft.js';
import { editForm } from './edit-form.js';
import { relationEditor } from './edit-relations.js';
import { filesSection, removalSection } from './files-section.js';
import { inputOf, toInput } from './labels.js';
import { linkDialog } from './link-dialog.js';
import { personForm } from './person-form.js';
import { relativeDialog } from './relative-dialog.js';
import { RELATIONS, kindOf, splitRelationId } from './relations.js';
import { removedSince } from './removed-relations.js';

const TOO_MANY_PARENTS = tr`There can be at most two biological parents. Change the type or remove one of them.`;

export function renderEdit(el, app) {
  const { ix, draft } = app;
  const { values, id, newPhotos, resolved } = draft;
  const conflicts = draft.link?.conflicts || conflictsOf(app.data, id);

  put(el, editForm(app, draft, conflicts));
  const form = $('form', el);
  const inputs = form.elements;

  // ---- Refreshing parts ----
  const drawFiles = () => {
    redraw($('[data-files]', el), filesSection(app.data, draft));
    redraw($('[data-removal]', el), removalSection(app.data, draft));
  };
  const drawAges = () => {
    const warnings = [...yearWarnings(values), ...ageWarnings(ix, id, draft)];
    const box = $('[data-ages]', el);
    box.hidden = !warnings.length;
    put(box, warnings);
  };
  const drawRelations = () => {
    redraw(
      $('[data-relations]', el),
      Object.keys(RELATIONS).map((relation) => relationEditor(app, draft, relation)),
    );
    drawAges();
  };
  const isTaken = (field, value) => {
    if (field !== 'account' && !resolved.has(field)) return false;
    const now = field === 'grave_pin' ? valueOf(values, field) : values[inputOf(field)];
    return now === toInput(field, value);
  };
  const drawChoices = () =>
    $$('[data-take]', el).forEach((button) => {
      const { take, index } = button.dataset;
      button.setAttribute('aria-pressed', isTaken(take, conflicts.get(take)[index].value));
    });
  const hideError = () => {
    $('.err', el).hidden = true;
  };
  const unresolve = (field) => {
    if (resolved.delete(field)) drawChoices();
  };
  const replaceDraft = (next) => {
    app.draft = next;
    renderEdit(el, app);
    app.showChanges();
    el.scrollTop = 0;
  };

  // ---- Fields ----
  const fields = personForm(el, app, draft, {
    parents: () => ix.biological(id).map((parent) => ix.byId.get(parent)),
    onChange: (field) => {
      hideError();
      unresolve(field);
      drawAges();
      app.showChanges();
    },
    onSelect: ({ value, checked, dataset: { saveTo, kind } }) => {
      if (kind) setKind(kind, value);
      if (!saveTo) return;
      if (checked) draft.saveTo.add(saveTo);
      else draft.saveTo.delete(saveTo);
      drawFiles();
      drawRelations();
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
    if (field === 'photo') drawFace();
    if (field === 'grave_photo') drawGravePhoto();
    if (field === 'death') {
      values.deceased = inputs.deceased.checked = true;
      drawDeath();
    }
    fields.drawInserts();
    if (field !== 'account') resolved.add(field);
    drawChoices();
    drawAges();
  };

  // ---- Relationships ----
  /** Changes the draft, and reverts it when there would be too many biological parents. */
  const changeParents = (change, undo) => {
    change();
    if (biologicalParentCount(ix, draft) > 2) {
      undo();
      toast(TOO_MANY_PARENTS, 'bad');
    }
    drawRelations();
  };
  const setKind = (key, kind) => {
    const { changedKinds } = draft;
    const [relation, other] = splitRelationId(key);
    const before = changedKinds.get(key);
    changeParents(
      () => {
        if (kind === kindOf(ix, id, relation, other)) changedKinds.delete(key);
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
  const addRelative = (relation) => {
    const saveTo = new Set(draft.saveTo);
    if (!saveTo.size) {
      showError(el, tr`Tick at least one file to save to.`);
      return;
    }
    app.leaving(() => {
      const person = app.selected;
      relativeDialog(app, {
        anchor: app.ix.byId.get(person),
        relation,
        files: [...saveTo],
        onDone: (relative, files) => {
          commitRelative(app, person, relative, new Set(files));
          return app.reload();
        },
      });
    });
  };

  // ---- Events ----
  onButtons(el, {
    close: () => app.leaving(() => app.closeCard()),
    accept: async () => {
      if (await app.commit()) $('.card-top > button', app.panel)?.focus();
    },
    take: takeValue,
    takeKind: (value) => {
      const [relation, other, kind] = value.split(' ');
      draft.changedKinds.set(`${relation} ${other}`, kind);
      drawRelations();
    },
    keepRelation: (key) => {
      if (!draft.keptRelations.delete(key)) draft.keptRelations.add(key);
      drawRelations();
    },
    removeFile: (file) => {
      draft.removeFrom.add(file);
      draft.saveTo.delete(file);
      drawFiles();
      drawRelations();
    },
    restoreFile: (file) => {
      draft.removeFrom.delete(file);
      draft.saveTo.add(file);
      drawFiles();
      drawRelations();
    },
    removeEverywhere: () => {
      removeEverywhere(app.data, draft);
      drawFiles();
      drawRelations();
    },
    restoreEverywhere: () => {
      restoreEverywhere(draft);
      drawFiles();
      drawRelations();
    },
    add: addRelative,
    go: onDoubleClick((other) => app.leaving(() => app.goTo(other))),
    insert: fields.insert,
    shareWith: fields.shareWith,
    toggleRelation,
    restorePerson: (other) => app.leaving(() => app.restorePerson(other)),
    gravePin: openGraveMap,
    link: () => linkDialog(app, ix.byId.get(id), (twin) => replaceDraft(linkedDraft(app, draft, twin))),
    unlink: () => replaceDraft(unlinkedDraft(draft)),
  });
  form.onsubmit = (event) => {
    event.preventDefault();
    app.commit();
  };

  drawFiles();
  drawRelations();
  drawChoices();
}
