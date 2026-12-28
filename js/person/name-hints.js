// A field with a name: while typing, it suggests the names already in the family.
import { surnameFor } from '../family/surnames.js';
import { clean, fold } from '../lib/text.js';
import { $, html, onButtons, put } from '../ui/dom.js';
import { connectList, showList } from '../ui/suggestions.js';

const MAX_HINTS = 5;

function namesOf(p, field, sex) {
  if (field !== 'first_name') return [p.last_name, p.birth_name].map((name) => surnameFor(clean(name), sex));
  const isOtherSex = sex && p.sex && p.sex !== sex;
  return isOtherSex ? [] : [clean(p.first_name)];
}

/** The most frequent first. `sex`: of the person being entered, if known. */
export function nameHints(people, field, typed, sex = '') {
  const start = fold(typed);
  if (!start) return [];
  const counts = new Map();
  for (const p of people)
    for (const name of new Set(namesOf(p, field, sex)))
      if (name) counts.set(name, (counts.get(name) || 0) + 1);
  return [...counts]
    .filter(([name]) => name !== clean(typed) && ` ${fold(name)}`.includes(` ${start}`))
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pl'))
    .slice(0, MAX_HINTS)
    .map(([name]) => name);
}

/** `root`: a field with a hintList next to it. `sexOf`: the sex entered so far. `onPick` gets the chosen name. */
export function connectNameField(root, { people, sexOf, onPick }) {
  const input = $('input', root);
  const list = $('[data-hints]', root);
  let hints = [];
  const hide = connectList(root, input, list);
  input.addEventListener('input', () => {
    hints = nameHints(people(), input.name, input.value, sexOf());
    put(
      list,
      hints.map(
        (name, i) => html`<li><button type="button" class="chip" data-hint="${i}">${name}</button></li>`,
      ),
    );
    if (hints.length) showList(list);
    else hide();
  });
  onButtons(list, {
    hint: (i) => {
      onPick(hints[i]);
      input.focus(); // before hiding, because the focus may be in the list
      hide();
    },
  });
}
