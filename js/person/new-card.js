// The card of someone being added: the same form as while editing, and the relatives come once they are in the tree.
import { fullName, knownName, lifespan } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { messageOf } from '../lib/errors.js';
import { inOneLine } from '../lib/text.js';
import { $, $$, html, onButtons, put, redraw } from '../ui/dom.js';
import { busy, showError } from '../ui/feedback.js';
import { checkField, warnField } from '../ui/form.js';
import { icon } from '../ui/icons.js';
import { addRelative } from './add-relative.js';
import { diesTooEarly, ownTexts } from './age-check.js';
import { cardTop, openPrevious } from './card-trail.js';
import { relativeChip } from './entry.js';
import { dropNew, fileIndexes, joinNew, newTwins } from './new-draft.js';
import { personFields, personHeader } from './person-fields.js';
import { personForm } from './person-form.js';
import { chosenParents, copiedNote, likelySurname, relativeFrom } from './relation-fields.js';
import { RELATIONS, closeRelatives, relationWord } from './relations.js';
import { chosenTwin, twinChoiceSection } from './twins.js';

const addButtons = html`<ul class="rel">
  ${Object.entries(RELATIONS).map(
    ([relation, { whom }]) =>
      html`<li>
        <button type="button" class="chip add" data-add="${relation}">
          <i>${icon('plus')}</i>Add ${whom}
        </button>
      </li>`,
  )}
</ul>`;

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

/** Whose relative it is, the same as on the card of anyone else. The relation can be changed there once the person is in the tree. */
function anchorSection({ about: { anchor, relation }, answers }) {
  const kind = relation === 'partner' ? answers.kind : answers.parentKind;
  const theirs = OPPOSITE[relation];
  return html`<section>
    <h3>${RELATIONS[theirs].title}</h3>
    <ul class="rel">
      <li>${relativeChip(anchor, inOneLine(relationWord(anchor.sex, theirs, kind), lifespan(anchor)))}</li>
    </ul>
  </section>`;
}

function content(app, draft) {
  const { about, values } = draft;
  const relatives = about ? [about.anchor.id, ...closeRelatives(app.ix, about.anchor.id)] : [];
  return html`<form novalidate>
    ${cardTop(app)}
    ${personHeader(draft, html`<h2 data-name>${knownName(values) ? fullName(values) : tr`New person`}</h2>`)}
    <div data-twin></div>
    ${personFields(app, draft, { relatives })}
    <div class="relations">${about && anchorSection(draft)} ${addButtons}</div>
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
  const inputs = $('form', el).elements;

  const drawCopied = () => {
    const note = $('[data-copied]', el);
    note.textContent = about ? copiedNote(app, about, relativeFrom(app, about, answers), [...files]) : '';
    note.hidden = !note.textContent;
  };
  let shownTwins = '';
  /** Drawn again only when other people fit, so that the choice among them stays. */
  const drawTwins = () => {
    const section = twinChoiceSection(app, newTwins(app, draft)) || '';
    if (String(section) !== shownTwins) redraw($('[data-twin]', el), section);
    shownTwins = String(section);
  };
  const drawDates = () => {
    for (const name of ['birth_date', 'death_date'])
      warnField(inputs[name], name === 'birth_date' || values.deceased ? ownTexts(values, name) : [], {
        isWrong: diesTooEarly(values),
      });
  };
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
    drawTwins();
    drawDates();
    app.showChanges();
  };
  const fields = personForm(el, app, draft, {
    isNew: true,
    files: () => [...files],
    parents: () => (about ? chosenParents(app, about, answers) : []),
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
    drop: () => {
      dropNew(app);
      app.showChanges();
    },
    joinTwin: () =>
      busy(null, async () => {
        try {
          await joinNew(
            app,
            chosenTwin(app, $('[data-twin]', el), { base: { sources: fileIndexes(app, draft) } }),
          );
        } catch (error) {
          showError(el, messageOf(error), inputs[error.field]);
        }
      }),
  });
  $('form', el).onsubmit = (event) => {
    event.preventDefault();
    app.commit();
  };
  drawCopied();
  drawTwins();
  drawDates();
}
