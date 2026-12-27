import { nameWithYears } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { matcher } from '../lib/text.js';
import { $, $$, html } from '../ui/dom.js';
import { toast } from '../ui/feedback.js';
import { selectOptions } from '../ui/form.js';

/** A list of people to tick. `noteOf`: a side note, `blockedOf`: why a person cannot be chosen. */
export const peoplePool = (people, { noteOf, blockedOf }) =>
  html`<div class="grid">
      <label>Search<input name="find" type="search" autocomplete="off" /></label>
      <label
        >Tick the branch of<select name="branch">
          <option value="">Choose…</option>
          ${selectOptions(people.map((p) => [p.id, nameWithYears(p)]))}
        </select></label
      >
    </div>
    <div class="pool">
      <label class="check every"><input type="checkbox" data-every /><span></span></label>
      ${people.map((p) => {
        const blocked = blockedOf(p);
        return html`<label class="check"
          ><input type="checkbox" value="${p.id}" data-one ${blocked && html`disabled`} /><span
            >${nameWithYears(p)}<small>${blocked || noteOf(p)}</small></span
          ></label
        >`;
      })}
    </div>`;

/** Returns a function that gives the IDs of the ticked people. */
export function connectPool(form, { branchOf, onChange }) {
  const { find, branch } = form.elements;
  const every = $('[data-every]', form);
  const boxes = $$('[data-one]', form);
  const available = boxes.filter((box) => !box.disabled);
  const rowOf = (box) => box.closest('label');
  const listed = () => available.filter((box) => !rowOf(box).hidden);
  const chosen = () => available.filter((box) => box.checked).map((box) => box.value);

  const update = () => {
    const now = listed();
    const checked = now.filter((box) => box.checked).length;
    every.checked = checked > 0 && checked === now.length;
    every.indeterminate = checked > 0 && checked < now.length;
    every.disabled = !now.length;
    const label = find.value.trim() ? tr`Tick everyone found` : tr`Tick everyone`;
    every.nextElementSibling.textContent = `${label} (${now.length})`;
    onChange(chosen().length, available.length);
  };

  find.oninput = () => {
    const matches = matcher(find.value);
    boxes.forEach((box) => {
      rowOf(box).hidden = !matches(rowOf(box).textContent);
    });
    update();
  };
  find.onkeydown = (event) => {
    if (event.key === 'Enter') event.preventDefault();
  };
  branch.onchange = () => {
    if (!branch.value) return;
    const ids = branchOf(branch.value);
    available
      .filter((box) => ids.has(box.value))
      .forEach((box) => {
        box.checked = true;
      });
    branch.value = '';
    update();
    if (!ids.size) toast(tr`This person has no descendants in this file.`, 'note');
  };
  $('.pool', form).onchange = ({ target }) => {
    if (target === every)
      listed().forEach((box) => {
        box.checked = every.checked;
      });
    update();
  };
  update();
  return chosen;
}
