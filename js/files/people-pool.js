import { nameWithYears } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { matcher } from '../lib/text.js';
import { $, $$, html } from '../ui/dom.js';
import { icon } from '../ui/icons.js';

/** The explanation shows on hover. */
const warning = (text) =>
  html`<span class="warning" role="img" title="${text}" aria-label="${text}">${icon('warn')}</span>`;

/** A list of people to tick. `noteOf`: a side note, `warningOf`: what to watch out for, if anything. */
export const peoplePool = (people, { noteOf, warningOf }) =>
  html`<div class="pool-tools">
      <input
        name="find"
        type="search"
        autocomplete="off"
        placeholder="Name, year or file"
        aria-label="Name, year or file"
      />
      <label class="switch branch-switch"><input type="checkbox" name="branch" />Together with family</label>
    </div>
    <div class="pool">
      <label class="check every"><input type="checkbox" data-every /><span></span></label>
      ${people.map(
        (p) =>
          html`<label class="check"
            ><input type="checkbox" value="${p.id}" data-one /><span
              >${nameWithYears(p)}<small>${noteOf(p)}</small></span
            >${warningOf(p) && warning(warningOf(p))}</label
          >`,
      )}
    </div>`;

/** Returns a function that gives the IDs of the ticked people. The branch of someone ticked is ticked too, but cannot be clicked. */
export function connectPool(form, { branchOf, nameOf, onChange }) {
  const { find, branch } = form.elements;
  const every = $('[data-every]', form);
  const boxes = $$('[data-one]', form);
  const rowOf = (box) => box.closest('label');
  const listed = () => boxes.filter((box) => !rowOf(box).hidden);
  const picked = new Set(); // by hand, without the branches
  const chosen = () => boxes.filter((box) => box.checked).map((box) => box.value);

  const update = () => {
    const addedWith = new Map(); // ID → names of the people whose branch they are in
    if (branch.checked)
      for (const id of picked)
        for (const x of branchOf(id)) addedWith.set(x, [...(addedWith.get(x) || []), nameOf(id)]);
    boxes.forEach((box) => {
      box.disabled = addedWith.has(box.value) && !picked.has(box.value);
      box.checked = box.disabled || picked.has(box.value);
      rowOf(box).title = box.disabled ? tr`Ticked together with: ${addedWith.get(box.value).join(', ')}` : '';
    });
    const now = listed();
    const checked = now.filter((box) => box.checked).length;
    every.checked = checked > 0 && checked === now.length;
    every.indeterminate = checked > 0 && checked < now.length;
    every.disabled = now.every((box) => box.disabled);
    const label = find.value.trim() ? tr`Tick everyone found` : tr`Tick everyone`;
    every.nextElementSibling.textContent = `${label} (${now.length})`;
    onChange(chosen());
  };

  /** Only what the list shows counts, unlike in other searches: everyone found can be ticked at once, and then removed. */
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
  branch.onchange = update;
  $('.pool', form).onchange = ({ target }) => {
    const { checked } = target;
    for (const { value } of target === every ? listed() : [target])
      if (checked) picked.add(value);
      else picked.delete(value);
    update();
  };
  update();
  return chosen;
}
