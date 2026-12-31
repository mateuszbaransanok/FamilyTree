// The card of someone being added: the same form as while editing, and the relatives come once they are in the tree.
import { fullName, knownName, lifespan } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { inOneLine } from '../lib/text.js';
import { $, $$, html, onButtons, put, redraw } from '../ui/dom.js';
import { showError } from '../ui/feedback.js';
import { checkField } from '../ui/form.js';
import { icon } from '../ui/icons.js';
import { addRelative } from './add-relative.js';
import { ownTexts } from './age-check.js';
import { alikeNote } from './alike-note.js';
import { cardTop, openPrevious } from './card-trail.js';
import { relationSection } from './edit-relations.js';
import { relativeChip } from './entry.js';
import { dropNew, likeNew } from './new-draft.js';
import { personFields, personHeader } from './person-fields.js';
import { personForm } from './person-form.js';
import { chosenParents, copiedNote, likelySurname, relativeFrom } from './relation-fields.js';
import { RELATIONS, closeRelatives, relationWord } from './relations.js';

/** Shown only when there is a choice. */
function fileSection({ data }, { files }) {
  const editable = data.files.filter((file) => file.canEdit);
  return (
    editable.length > 1 &&
    html`<section class="entries">
      <h3>Saved in files</h3>
      <div>
        ${editable.map(({ id, name }) => checkField('files', id, name, '', { checked: files.has(id) }))}
      </div>
    </section>`
  );
}

const OPPOSITE = { child: 'parent', partner: 'partner', parent: 'child' };

/** Relatives from the window before the card: { child, partner, parent }, each a list of [ID, kind]. The relations can be changed once the person is in the tree. */
export function newRelatives(app, { about, answers }) {
  const lists = { child: [], partner: [], parent: [] };
  if (!about) return lists;
  const { relation, other, otherKind, spouse, kind, parentKind, children } = relativeFrom(
    app,
    about,
    answers,
  );
  lists[OPPOSITE[relation]].push([about.anchor.id, relation === 'partner' ? kind : parentKind]);
  if (other) lists.parent.push([other, otherKind]);
  if (spouse) lists.partner.push([spouse, kind]);
  lists.child.push(...children.map((id) => [id, relation === 'parent' ? parentKind : 'biological']));
  return lists;
}

/** The same sections as on the card of anyone else. */
function relationSections(app, draft) {
  const lists = newRelatives(app, draft);
  const row = (relation, [id, kind]) => {
    const p = app.ix.byId.get(id);
    return html`<li>${relativeChip(p, inOneLine(relationWord(p.sex, relation, kind), lifespan(p)))}</li>`;
  };
  return Object.keys(RELATIONS).map((relation) =>
    relationSection(
      relation,
      lists[relation].map((entry) => row(relation, entry)),
    ),
  );
}

function content(app, draft) {
  const { about, values } = draft;
  const relatives = about ? [about.anchor.id, ...closeRelatives(app.ix, about.anchor.id)] : [];
  return html`<form novalidate>
    ${cardTop(app)}
    ${personHeader(draft, html`<h2 data-name>${knownName(values) ? fullName(values) : tr`New person`}</h2>`)}
    <div data-alike></div>
    ${personFields(app, draft, { relatives })}
    <div class="relations">${relationSections(app, draft)}</div>
    ${fileSection(app, draft)}
    <p class="hint" data-copied hidden></p>
    <section class="removal">
      <button type="button" class="btn danger" data-drop>${icon('trash')}<span>Remove person</span></button>
    </section>
  </form>`;
}

export function renderNew(el, app) {
  const { draft } = app;
  const { about, answers, values, filled, files } = draft;
  put(el, content(app, draft));

  const drawCopied = () => {
    const note = $('[data-copied]', el);
    note.textContent = about ? copiedNote(app, about, relativeFrom(app, about, answers), [...files]) : '';
    note.hidden = !note.textContent;
  };
  /** The window on leaving the card asks about those only alike. */
  const drawAlike = () =>
    redraw($('[data-alike]', el), alikeNote(app, { ...likeNew(app, draft), alike: [] }));
  /** The surname follows the relatives and the sex, until someone types their own. */
  const fillSurname = () => {
    if (!about || values.last_name !== filled.last_name) return;
    const surname = likelySurname(app, about, answers, values.sex);
    if (surname === filled.last_name) return;
    filled.last_name = surname;
    fields.setText('last_name', surname);
  };
  const update = () => {
    showError(el, '');
    fillSurname();
    drawAlike();
    fields.drawDates();
    app.showChanges();
  };
  const fields = personForm(el, app, draft, {
    isNew: true,
    files: () => [...files],
    parents: () => (about ? chosenParents(app, about, answers) : []),
    dateTexts: () => ({
      birth_date: ownTexts(values, 'birth_date'),
      death_date: values.deceased ? ownTexts(values, 'death_date') : [],
    }),
    onChange: update,
    onSelect: ({ name }) => {
      if (name !== 'files') return;
      files.clear();
      $$('[name="files"]:checked', el).forEach(({ value }) => files.add(value));
      fields.drawShare();
      drawCopied();
      update();
    },
  });

  onButtons(el, {
    close: () => app.leaving(() => app.closeCard()),
    previous: () => openPrevious(app),
    /** They have to be in the tree before someone else can be their relative. */
    add: (relation) =>
      app.leaving(() => {
        const anchor = app.ix.byId.get(app.selected);
        if (anchor) addRelative(app, anchor, relation);
      }),
    go: (other) => app.leaving(() => app.goTo(other)),
    gravePin: fields.openGraveMap,
    removePhoto: fields.removePhoto,
    drop: () => dropNew(app),
  });
  $('form', el).onsubmit = (event) => {
    event.preventDefault();
    app.commit();
  };
  drawCopied();
  drawAlike();
  fields.drawDates();
}
