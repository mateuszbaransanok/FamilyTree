// When someone else saved the same data while you were editing: everyone it concerns, each difference with your
// version and the one in the file now, to choose from. The version from the file leaves your change of it out.
import { FIELDS, valueOf } from '../data/fields.js';
import { tr } from '../i18n/i18n.js';
import { groupBy } from '../lib/collections.js';
import { dialog } from '../ui/dialog.js';
import { $, $$, html } from '../ui/dom.js';
import { personLine } from './entry.js';
import { LABELS, showSample, sourced } from './labels.js';

const SIDES = { mine: () => tr`Your version`, theirs: () => tr`Now in the file` };

const fieldOfKey = (key) => Object.keys(FIELDS).find((field) => FIELDS[field].includes(key)) ?? key;

/** The fields that differ in one change, from `replay`: [{ field, keys, mine, theirs }]. */
export function clashFields({ step, clash, now }) {
  const mine = { ...now, ...step.card.patch };
  return [...groupBy(clash, fieldOfKey)].map(([field, keys]) => ({
    field,
    keys,
    mine: valueOf(mine, field),
    theirs: valueOf(now, field),
  }));
}

const shown = (field, value) => (value ? showSample(field, value) : html`<i>empty</i>`);

const row = (field, values, id) =>
  html`<div class="clash-row" role="group" aria-label="${LABELS[field] ?? field}">
    <small>${LABELS[field] ?? field}</small>
    <div class="choose">
      ${Object.keys(SIDES).map(
        (side) =>
          html`<button
            type="button"
            class="pill value"
            data-row="${id}"
            data-side="${side}"
            aria-pressed="${String(side === 'mine')}"
          >
            <span>${sourced(SIDES[side](), shown(field, values[side]))}</span>
          </button>`,
      )}
    </div>
  </div>`;

const personPart = (person, rows) =>
  html`<section class="clash">
    <div class="clash-who">${personLine(person, tr`Differences: ${rows.length}`)}</div>
    ${rows.map(({ field, values, id }) => row(field, values, id))}
  </section>`;

/** Returns null to go back to editing, or for each change the keys that stay as the other person saved them. */
export function chooseVersions(clashes) {
  const rows = clashes.flatMap((clash, c) =>
    clashFields(clash).map((fields, f) => ({ ...fields, values: fields, clash, id: `${c}-${f}` })),
  );
  const people = [...groupBy(rows, (r) => r.clash.now.id).values()];
  return new Promise((resolve) => {
    let decided = null;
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
        <div class="clashes">${people.map((list) => personPart(list[0].clash.now, list))}</div>
        <div class="actions">
          <button class="btn" data-close>Keep editing</button>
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
    $('[data-yes]', el).onclick = () => {
      const isTheirs = (id) => $(`[data-row="${id}"][data-side="theirs"]`, el).ariaPressed === 'true';
      decided = new Map(clashes.map(({ step }) => [step, new Set()]));
      rows
        .filter(({ id }) => isTheirs(id))
        .forEach(({ clash, keys }) => keys.forEach((key) => decided.get(clash.step).add(key)));
      el.close();
    };
    el.addEventListener('close', () => resolve(decided));
  });
}
