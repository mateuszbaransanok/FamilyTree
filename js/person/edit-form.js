import { warnBox } from '../ui/feedback.js';
import { fullName } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { html } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { placeUrl } from '../map/links.js';
import { parsePin } from '../data/fields.js';
import { conflictChoice } from './conflict-choice.js';
import { deathQuestions, hasExtraRows, namesAt } from './conflicts.js';
import { cardTop } from './card-trail.js';
import { LABELS, showSample } from './labels.js';
import { personFields, personHeader } from './person-fields.js';
import { closeRelatives } from './relations.js';

// ---- Different values from files ----
function groupNote({ data }, { base }, group) {
  const names = hasExtraRows(data, base) ? group.spots : namesAt(data, group.files);
  return names.length ? names.join(', ') : tr`several files`;
}

/** These lists have no field above them, only a button or the photo. */
const ALONE = ['photo', 'grave_photo', 'grave_pin'];
const NOTHING = {
  sex: tr`not given`,
  photo: tr`no photo`,
  grave_photo: tr`no photo`,
  grave_pin: tr`no location`,
};

/** Under the switch: whether someone is alive. The dates of death to choose from are under the date. */
function lifeChoice(app, draft, conflicts) {
  const { dead, isLifeUnclear } = deathQuestions(conflicts);
  if (!isLifeUnclear) return false;
  const alive = conflicts.get('death').filter((group) => !group.value);
  const option = (groups, life, content) => ({
    attributes: html`data-life="${life}"`,
    content,
    note: groupNote(app, draft, {
      files: groups.flatMap((group) => group.files),
      spots: groups.flatMap((group) => group.spots),
    }),
  });
  const options = [option(alive, 'alive', tr`alive`), option(dead, 'dead', tr`deceased|state`)];
  return conflictChoice(LABELS.deceased, conflicts.get('death')[0].value ? options.reverse() : options, {
    field: 'death',
  });
}

const mapLink = (pin) =>
  html`<a href="${placeUrl(parsePin(pin))}" target="_blank" rel="noopener">Map|place</a>`;

/** Each value with the file it comes from. */
const fieldChoice = (app, draft, conflicts) => (field) => {
  if (field === 'deceased') return lifeChoice(app, draft, conflicts);
  if (!conflicts.has(field) || (field === 'death' && !deathQuestions(conflicts).isDateUnclear)) return false;
  return conflictChoice(
    LABELS[field],
    conflicts
      .get(field)
      .map((group, i) => ({
        value: group.value,
        attributes: html`data-take="${field}" data-index="${i}"`,
        content: (!group.value && NOTHING[field]) || showSample(field, group.value),
        note: groupNote(app, draft, group),
        link: field === 'grave_pin' && group.value && mapLink(group.value),
      }))
      // Being alive is chosen under the switch.
      .filter(({ value }) => field !== 'death' || value),
    { field, title: ALONE.includes(field) && LABELS[field] },
  );
};

// ---- Parts of the form ----
export function editForm(app, draft, conflicts, isLocked) {
  const choice = fieldChoice(app, draft, conflicts);
  return html`<form novalidate>
    ${cardTop(app)}
    ${personHeader(draft, html`<h2 data-name>${fullName(draft.base)}</h2>`, { isInTree: true })}
    ${
      isLocked &&
      warnBox(tr`You may not edit any file with this person, so their card cannot be changed.`, 'info')
    }
    ${
      draft.link &&
      html`<button type="button" class="linked" data-cancel-link title="Undo linking">
        ${icon('link')}<span>Linking with: <b>${draft.link.name}</b></span
        >${icon('undo')}
      </button>`
    }
    ${
      draft.split &&
      html`<button type="button" class="linked" data-cancel-split title="Undo separating">
        ${icon('unlink')}<span
          >Only the entry in the file:
          <b>${draft.split.name}</b>
          ${draft.split.number !== undefined && html`<small>${tr`ID: ${draft.split.number}`}</small>`}</span
        >${icon('undo')}
      </button>`
    }
    <div class="warn" data-differences hidden></div>
    <div data-alike></div>
    ${choice('photo')} ${personFields(app, draft, { choice, relatives: closeRelatives(app.ix, draft.id) })}
    <div class="relations" data-relations></div>
    <section class="entries" data-files></section>
    <section class="removal" data-removal></section>
  </form>`;
}
