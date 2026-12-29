// Moving and copying people between the files on the list, also those hidden in the tree, and removing them.
import { earlierSurname, isKnown } from '../data/match.js';
import { stuckMessage } from '../data/transfer.js';
import { byName, fullName, knownName } from '../family/names.js';
import { buildIndex } from '../family/family-index.js';
import { tr } from '../i18n/i18n.js';
import { unique } from '../lib/collections.js';
import { messageOf } from '../lib/errors.js';
import { fileNames } from '../person/conflicts.js';
import { connectNarrowing, narrowingFields, startingChoice } from '../person/narrowing.js';
import { confirmFinishing } from '../person/save.js';
import { peopleIn } from '../person/scope.js';
import { confirmDialog, dialog } from '../ui/dialog.js';
import { $, $$, html, onButtons, put } from '../ui/dom.js';
import { busy, showError, toast } from '../ui/feedback.js';
import { smallSwitch } from '../ui/form.js';
import { iconButton } from '../ui/icon-button.js';
import { during } from '../ui/progress.js';
import { peopleList } from './people-list.js';
import { decide, isChanged, sensibleActions } from './transfer-effects.js';

const ACTIONS = [
  ['', tr`No change`],
  ['from', tr`Remove from here`],
  ['to', tr`Add here`],
];

const fileChoice = (file, i) =>
  html`<li data-target="${i}">
    <span data-eye-of="${i}"></span>
    <div><b>${file.name}</b><small data-here></small></div>
    ${
      file.canEdit
        ? html`<div class="target-choice">
            ${smallSwitch(`file ${i}`, file.name, ACTIONS, '')}
            <label class="switch small" data-keep hidden
              ><input type="checkbox" name="keep" checked />Keep relations</label
            >
          </div>`
        : html`<span class="muted">view only</span>`
    }
  </li>`;

/** Whether the people of this file are among those to choose from. */
const eye = (file, i, isOn, isOnly) => {
  const title = isOn ? tr`Leave out the people of this file` : tr`Choose also from the people of this file`;
  return iconButton(
    isOn ? 'eye' : 'eyeOff',
    isOnly ? tr`At least one file has to be visible` : title,
    html`data-eye="${i}" aria-pressed="${String(isOn)}" ${isOnly && html`disabled`}`,
    { label: `${title}: ${file.name}` },
  );
};

const content = (data) =>
  html`<h2>Move, copy or remove people</h2>
    ${narrowingFields()}
    <form>
      <div data-people></div>
      <h3>Files</h3>
      <p class="hint">
        The eye says whose people you choose from. People can also be added to a file with the eye off.
      </p>
      <ul class="list targets">
        ${data.files.map(fileChoice)}
      </ul>
      <p class="err" role="alert" hidden></p>
      <div class="actions">
        <button type="button" class="btn" data-close>Cancel</button>
        <button class="btn primary" data-go disabled>Save</button>
      </div>
    </form>`;

const listOf = (people, data, access) =>
  peopleList([...people].sort(byName), {
    noteOf: (p) =>
      [earlierSurname(p) && knownName(p) && tr`born ${p.birth_name}`, fileNames(data, p.sources)]
        .filter(Boolean)
        .join(' · '),
    warningOf: (p) =>
      !isKnown(p) && !access.accounts[p.id] && tr`Incomplete data: can be moved, but not copied`,
  });

/** Always in the same order: how many people before and after, then what makes the difference. */
function aboutFile(effect) {
  const { ticked, added, relatives, updated, related, removed, stay, kept, lost } = effect;
  const [before, after] = [stay + removed, stay + added];
  return [
    before === after ? tr`people: ${before}` : tr`people: ${before} → ${after}`,
    !isChanged(effect) && ticked > 0 && tr`chosen: ${ticked}`,
    added > 0 && tr`added: ${added}`,
    relatives > 0 && tr`relatives among them: ${relatives}`,
    updated > 0 && tr`updated: ${updated}`,
    related > 0 && tr`added relations: ${related}`,
    removed > 0 && tr`removed: ${removed}`,
    kept > 0 && tr`staying because of relations: ${kept}`,
    lost > 0 && tr`relations to be lost: ${lost}`,
  ]
    .filter(Boolean)
    .join(' · ');
}

function summary(data, changes, { keep, bring, lost, gone }) {
  const name = (id) => fullName(data.byId.get(id));
  const names = (ids) => [...ids].map(name).join(', ');
  const staying = new Set([...keep.values()].flatMap((ids) => [...ids]));
  const pairsOf = (list) => list.map(({ pair }) => pair.map(name).join(' – ')).join(', ');
  const incomplete = lost.filter(({ isIncomplete }) => isIncomplete);
  const others = lost.filter(({ isIncomplete }) => !isIncomplete);
  return html`<ul class="plain">
      ${changes.map((change) => html`<li><b>${change.file.name}</b>: ${aboutFile(change)}</li>`)}
    </ul>
    ${
      changes.some(({ updated }) => updated) &&
      html`<p>
        An update fills in the data missing in the file. Where the files differ, it changes nothing.
      </p>`
    }
    ${bring.size > 0 && html`<p>Will also be in the new file, because their relative with incomplete data moves there: ${names(bring)}.</p>`}
    ${
      staying.size > 0 &&
      html`<p>
        Will be in the new file and also stay in the old one, because they have relations with people who do
        not move: ${names(staying)}.
      </p>`
    }
    ${
      incomplete.length > 0 &&
      html`<p class="warn">
        <span
          >These relations will be lost, because both people have incomplete data: ${pairsOf(incomplete)}. To
          keep them, move both people or fill in the year of birth of one of them.</span
        >
      </p>`
    }
    ${
      gone.size > 0 &&
      html`<p class="warn">
        <span>Will disappear from the tree together with their relations: ${names(gone)}.</span>
      </p>`
    }
    ${
      others.length > 0 &&
      html`<p class="warn"><span>These relations will be lost: ${pairsOf(others)}.</span></p>`
    }
    <p class="muted">You can restore the previous version in the sheet: File > Version history.</p>`;
}

function wordsFor(changes, to) {
  if (!to.length)
    return { title: tr`Remove people?`, action: tr`Remove`, done: tr`People removed.`, kind: 'danger' };
  if (changes.some(({ removed }) => removed))
    return { title: tr`Move people?`, action: tr`Move`, done: tr`People moved.` };
  return changes.some(({ added }) => added)
    ? { title: tr`Copy people?`, action: tr`Copy`, done: tr`People copied.` }
    : { title: tr`Update people?`, action: tr`Update`, done: tr`People updated.` };
}

/** Returns false when saving broke off and the user does not want to finish it. */
async function save(store, run) {
  try {
    await during(tr`Saving changes…`, run);
    return true;
  } catch (error) {
    if (!error.isPartial) throw error;
    if (await confirmFinishing(error)) return save(store, () => store.finishTransfer());
    store.discardEdits();
    return false;
  }
}

/** The ID of a person in another tree, made of other files, or undefined when they are not there. `every`: the tree of all files. */
function idIn(tree, every, id) {
  const person = every.byId.get(every.canon(id));
  return person?.sources
    .map((i) => tree.canon(every.local[i].get(person.id)))
    .find((other) => tree.byId.has(other));
}

/**
 * The filter and the files to choose people from are at first those of the tree. While the files stay the same, the tree follows the filter once the windows are closed.
 * `onDone` runs after every save.
 */
export function modifyDialog({ store, tree }, onDone) {
  const isInTree = ({ id }) => !store.hidden.has(id);
  const data = store.describeOnly(store.ids);
  const { access } = data;
  const eyes = data.files.map(isInTree);
  const el = dialog(content(data), { className: 'wide' });
  const form = $('form', el);
  const rows = $$('[data-target]', form);
  const filesTo = (action) =>
    rows.flatMap((row, i) => (row.querySelector('.seg :checked')?.value === action ? [i] : []));
  const wantsRelations = rows.map(() => true);
  const choice = (ids) =>
    decide(data, ids, { from: filesTo('from'), to: filesTo('to') }, (i) => wantsRelations[i]);
  /** The switch shows only by the files where it can be used and makes a difference. */
  const drawKeeping = ({ tied, canKeep, keeping }) =>
    rows.forEach((row, i) => {
      const line = $('[data-keep]', row);
      if (!line) return; // a view-only file
      line.hidden = !tied.has(i) || !canKeep.includes(i);
      $('input', line).checked = keeping.includes(i);
    });

  const wanted = rows.map(() => ''); // the last choices by hand
  /** A choice that makes no sense now goes back to “No change”, and returns when it does again. */
  const allow = (action, able) =>
    rows.forEach((row, i) => {
      const option = $(`[value="${action}"]`, row);
      if (!option) return; // a view-only file
      option.disabled = !able[i][action];
      if (wanted[i] === action) $(`[value="${option.disabled ? '' : action}"]`, row).checked = true;
    });
  const draw = (ids) => {
    const able = sensibleActions(data, ids);
    allow('from', able);
    allow('to', able);
    const now = choice(ids);
    drawKeeping(now);
    now.effects.forEach((effect, i) => {
      const isHidden = !isInTree(effect.file);
      $('[data-here]', rows[i]).textContent = [isHidden && tr`hidden in the tree`, aboutFile(effect)]
        .filter(Boolean)
        .join(' · ');
    });
    $('[data-go]', form).disabled = !now.effects.some(isChanged);
  };
  let part; // the tree of the files with the eye on
  let ix;
  let narrowing;
  const chosen = () => {
    const covered = new Set([...peopleIn(ix, narrowing)].map((id) => data.canon(id)));
    return data.people.map(({ id }) => id).filter((id) => covered.has(id));
  };
  const drawEyes = () =>
    data.files.forEach((file, i) => {
      const isOnly = eyes[i] && eyes.filter(Boolean).length === 1;
      put($(`[data-eye-of="${i}"]`, form), eye(file, i, eyes[i], isOnly));
    });
  /** Everything above the files again, for the people of the files with the eye on. */
  const choosePeople = (filter) => {
    part = store.describeOnly(data.files.filter((_, i) => eyes[i]).map(({ id }) => id));
    ix = buildIndex(part);
    const known = unique(filter.chosen.map((id) => idIn(part, data, id)).filter(Boolean));
    narrowing = startingChoice(ix, { ...filter, chosen: known });
    const box = document.createElement('div');
    put(box, narrowingFields());
    $('.choice', el).replaceWith(box.firstElementChild);
    drawEyes();
    connectNarrowing($('.choice', el), ix, narrowing, {
      onFilter: (next) => {
        if (data.files.every((file, i) => eyes[i] === isInTree(file)))
          tree.setFilter(next, { isLater: true });
      },
      onChange: () => {
        const ids = chosen();
        const people = ids.map((id) => data.byId.get(id));
        put($('[data-people]', form), listOf(people, data, access));
        showError(form, '');
        draw(ids);
      },
    });
  };
  choosePeople(tree.filter);
  onButtons($('.targets', form), {
    eye: (i) => {
      eyes[i] = !eyes[i];
      choosePeople(narrowing);
      $(`[data-eye="${i}"]`, form).focus();
    },
  });
  $('.targets', form).onchange = ({ target }) => {
    const i = target.closest('[data-target]').dataset.target;
    if (target.name === 'keep') wantsRelations[i] = target.checked;
    else wanted[i] = target.value;
    showError(form, '');
    draw(chosen());
  };

  form.onsubmit = async (event) => {
    event.preventDefault();
    const button = event.submitter;
    const ids = chosen();
    const { from, to, keeping, plan, effects } = choice(ids);
    const changes = effects.filter(isChanged);
    const stuck = plan.stuck.map((id) => data.byId.get(id));
    const problem = stuck.length ? stuckMessage(stuck) : '';
    showError(form, problem);
    if (problem) return;
    const { title, action, done, kind = 'primary' } = wordsFor(changes, to);
    if (!(await confirmDialog(title, summary(data, changes, plan), action, { kind }))) return;
    await busy(button, async () => {
      const idsOf = (list) => list.map((i) => data.files[i].id);
      let isDone;
      try {
        isDone = await save(store, () =>
          store.transfer({ ids, from: idsOf(from), to: idsOf(to), keeping: idsOf(keeping) }),
        );
      } catch (error) {
        showError(form, messageOf(error));
        return;
      }
      el.close();
      await onDone();
      if (isDone) toast(done);
    });
  };
}
