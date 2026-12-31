// Adding a child, a partner or a parent: first what the relation is, and then someone already in the tree, or a new person, whose card opens.
import { relations } from '../family/kin.js';
import { fullName } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { messageOf } from '../lib/errors.js';
import { dialog } from '../ui/dialog.js';
import { $, html, redraw } from '../ui/dom.js';
import { busy, showError } from '../ui/feedback.js';
import { commitRelative } from './commit.js';
import { openNew } from './new-draft.js';
import { connectPicker, personPicker } from './person-picker.js';
import {
  copiedNote,
  filesForExisting,
  firstAnswers,
  possiblePeople,
  relationFields,
  relationTo,
  relativeFrom,
  takeAnswer,
} from './relation-fields.js';
import { RELATIONS } from './relations.js';

export function addRelative(app, anchor, relation) {
  const about = relationTo(app, anchor, relation);
  const people = possiblePeople(app, about);
  const answers = firstAnswers(app, about);
  let chosen = null;
  const el = dialog(
    html`<h2>${tr`Add ${RELATIONS[relation].whom}`}</h2>
      <p class="muted">For: ${fullName(anchor)}</p>
      <form novalidate>
        <div class="fields" data-relation></div>
        ${people.length > 0 && personPicker(tr`Choose someone from the tree`)}
        <p class="hint" data-copied hidden></p>
        <div class="form-end">
          <div class="actions">
            <button type="button" class="btn" data-close>Cancel</button>
            <button class="btn primary" data-accept></button>
          </div>
        </div>
      </form>`,
    { isUnsaved: () => !!chosen },
  );
  const form = $('form', el);
  const section = $('[data-relation]', el);
  const relative = () => relativeFrom(app, about, answers, chosen?.id);
  const draw = () => {
    redraw(section, relationFields(app, about, answers, chosen));
    const note = $('[data-copied]', el);
    note.textContent = chosen
      ? copiedNote(app, about, relative(), filesForExisting(app, anchor, chosen))
      : '';
    note.hidden = !note.textContent;
    $('[data-accept]', el).textContent = chosen ? tr`Add this person` : tr`Add a new person`;
  };
  const kin = relations(app.ix, anchor.id);
  if (people.length)
    connectPicker($('.picker', el), {
      ix: app.ix,
      people,
      extraOf: (p) => kin.has(p.id) && tr`Now: ${kin.get(p.id)}`,
      onPick: (p) => {
        chosen = p;
        draw();
      },
    });
  form.addEventListener('change', ({ target }) => {
    if (!section.contains(target)) return;
    takeAnswer(answers, section, target);
    draw();
  });
  form.onsubmit = (event) => {
    event.preventDefault();
    if (!chosen) {
      el.close();
      openNew(app, about, answers);
      return;
    }
    busy(event.submitter, async () => {
      try {
        commitRelative(app, anchor.id, relative(), filesForExisting(app, anchor, chosen));
      } catch (error) {
        showError(el, messageOf(error));
        return;
      }
      el.close();
      await app.reload();
    });
  };
  draw();
}
