// When someone else saved the same data while you were editing: everyone it concerns, each difference with your
// version and the one in the file now, to choose from. The version from the file leaves your change of it out.
import { fieldOf, valueOf } from '../data/fields.js';
import { tr } from '../i18n/i18n.js';
import { groupBy } from '../lib/collections.js';
import { answerOf, dialog } from '../ui/dialog.js';
import { $, $$, html } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { personLine } from './entry.js';
import { choiceValues } from './conflict-choice.js';
import { LABELS, showSample } from './labels.js';

const SIDES = { mine: () => tr`Your version`, theirs: () => tr`Now in the file` };

/** The fields that differ in one change, from `replay`: [{ field, keys, mine, theirs }]. */
function clashFields({ step, clash, now }) {
  const mine = { ...now, ...step.card.patch };
  return [...groupBy(clash, fieldOf)].map(([field, keys]) => ({
    field,
    keys,
    mine: valueOf(mine, field),
    theirs: valueOf(now, field),
  }));
}

const row = (field, values, id) =>
  html`<li>
    <small>${LABELS[field] ?? field}</small>
    ${choiceValues(
      Object.entries(SIDES).map(([side, note]) => ({
        attributes: html`data-row="${id}" data-side="${side}"`,
        content: showSample(field, values[side]),
        note: note(),
        isChosen: side === 'mine',
      })),
    )}
  </li>`;

/** Like a person in the summary of changes, see summary.js. */
const personPart = (person, rows) =>
  html`<details class="change" open>
    <summary>
      ${personLine(person, tr`Differences: ${rows.length}`)}
      <i class="state-mark differs-mark">${icon('warn')}</i>
    </summary>
    <div>
      <ul class="list diff clash">
        ${rows.map(({ field, values, id }) => row(field, values, id))}
      </ul>
    </div>
  </details>`;

/** Returns null to go back to editing, or for each change the keys that stay as the other person saved them. */
export function chooseVersions(clashes) {
  const rows = clashes.flatMap((clash, c) =>
    clashFields(clash).map((fields, f) => ({ ...fields, values: fields, clash, id: `${c}-${f}` })),
  );
  const people = [...groupBy(rows, (r) => r.clash.now.id).values()];
  const el = dialog(
    html`<h2>Someone changed the same data</h2>
      <p class="muted">
        While you were editing, someone else saved other values in the same places. Choose which one to keep
        for each.
      </p>
      <div class="clash-all">
        <span>Everywhere:</span>
        <button type="button" class="btn small" data-all="mine">Your version</button>
        <button type="button" class="btn small" data-all="theirs">Now in the file</button>
      </div>
      <div class="changes">${people.map((list) => personPart(list[0].clash.now, list))}</div>
      <div class="actions">
        <button class="btn" data-close>Back to editing</button>
        <button class="btn primary" data-yes>Save</button>
      </div>`,
    { className: 'wide' },
  );
  const pick = (id, side) =>
    $$(`[data-row="${id}"]`, el).forEach((button) =>
      button.setAttribute('aria-pressed', String(button.dataset.side === side)),
    );
  el.addEventListener('click', ({ target }) => {
    const button = target.closest('button');
    if (button?.dataset.row) pick(button.dataset.row, button.dataset.side);
    if (button?.dataset.all) rows.forEach(({ id }) => pick(id, button.dataset.all));
  });
  const decided = () => {
    const isTheirs = (id) => $(`[data-row="${id}"][data-side="theirs"]`, el).ariaPressed === 'true';
    const theirs = new Map(clashes.map(({ step }) => [step, new Set()]));
    rows
      .filter(({ id }) => isTheirs(id))
      .forEach(({ clash, keys }) => keys.forEach((key) => theirs.get(clash.step).add(key)));
    return theirs;
  };
  return answerOf(el, { yes: decided });
}
