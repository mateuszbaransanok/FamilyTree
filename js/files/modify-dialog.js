// Copying people between the files on the list, also those hidden in the tree, and removing them.
import { earlierSurname } from '../data/match.js';
import { isCopying, planCopy, planRemoval } from '../data/transfer-plan.js';
import { byName, knownName, nameWithYears } from '../family/names.js';
import { buildIndex } from '../family/family-index.js';
import { tr } from '../i18n/i18n.js';
import { unique } from '../lib/collections.js';
import { messageOf } from '../lib/errors.js';
import { fileNames } from '../person/conflicts.js';
import { connectNarrowing, narrowingFields, startingChoice } from '../person/narrowing.js';
import { confirmFinishing } from '../person/save.js';
import { peopleIn } from '../person/scope.js';
import { confirmDialog, dialog } from '../ui/dialog.js';
import { $, $$, html, put } from '../ui/dom.js';
import { busy, showError, toast } from '../ui/feedback.js';
import { smallSwitch } from '../ui/form.js';
import { during } from '../ui/progress.js';
import { sortable } from '../ui/sortable.js';
import { grip } from './file-row.js';
import { peopleList } from './people-list.js';
import { aboutCopy, copySummary, inOneLine, namesOf, removalSummary } from './transfer-summary.js';

const ACTIONS = { copy: tr`Copy`, remove: tr`Remove` };

const content = (hasHidden) =>
  html`<h2>Copy or remove people</h2>
    ${narrowingFields('', tr`Choose a person`)}
    <form>
      ${
        hasHidden &&
        html`<label class="switch"
          ><input type="checkbox" name="hidden" />Also people from the files hidden in the tree</label
        >`
      }
      <div data-people></div>
      ${smallSwitch('action', tr`What to do`, Object.entries(ACTIONS), 'copy')}
      <div class="transfer" data-files></div>
      <p class="err" role="alert" hidden></p>
      <div class="actions">
        <button type="button" class="btn" data-close>Cancel</button>
        <button class="btn primary" data-go disabled></button>
      </div>
    </form>`;

const listOf = (people, data) =>
  peopleList([...people].sort(byName), {
    noteOf: (p) =>
      [earlierSurname(p) && knownName(p) && tr`born ${p.birth_name}`, fileNames(data, p.sources)]
        .filter(Boolean)
        .join(' · '),
  });

// ---- Files ----
const checkRow = (name, value, title, about, { checked = false, disabled = false } = {}) =>
  html`<li>
    <label class="check"
      ><input
        type="checkbox"
        name="${name}"
        value="${value}"
        ${checked && html`checked`}
        ${disabled && html`disabled`}
      /><span><b>${title}</b><small>${about}</small></span></label
    >
  </li>`;

const sourceRow = (file, count, isOnly) =>
  html`<li data-file="${file.id}">
    ${!isOnly && grip(file)}
    <div><b>${file.name}</b><small>${tr`chosen: ${count}`}</small></div>
  </li>`;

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

/** Whom to start with. Not everyone, although the tree may show everyone around the marked people: here that would copy the whole family. */
const startingFilter = ({ filter }) => ({ ...filter, scope: filter.scope ?? 'chosen' });

/**
 * The people to choose from are at first those of the tree, and so are the marked people. The tree does not follow this choice.
 * `onDone` runs after every save. `start`: the choice from before copying, to go on with: after it one often removes the same people.
 */
export function modifyDialog(app, onDone, start = null) {
  const { store, tree } = app;
  const data = store.describeOnly(store.ids);
  const isHidden = ({ id }) => store.hidden.has(id);
  const el = dialog(content(data.files.some(isHidden)), { className: 'wide' });
  const form = $('form', el);
  const withHidden = form.elements.hidden;
  if (withHidden) withHidden.checked = !!start?.withHidden;
  const action = () => form.elements.action.value;

  /** Files as positions on the list. `order`: where the data comes from, `apart`: who does not stay although they connect the files. */
  const choice = {
    order: start?.order ?? data.files.map((_, i) => i),
    to: new Set(),
    from: new Set(),
    apart: new Set(),
  };
  let ids = [];
  let narrowing;

  const isChosenIn = (i) => ids.some((id) => data.byId.get(id).sources.includes(i));
  const countIn = (i) => ids.filter((id) => data.byId.get(id).sources.includes(i)).length;
  const sources = () =>
    choice.order.filter((i) => isChosenIn(i) && (withHidden?.checked || !isHidden(data.files[i])));
  const notesOf = (file) => [isHidden(file) && tr`hidden in the tree`, !file.canEdit && tr`view only`];

  // ---- Copying ----
  /** Only the files that would change: [{ i, plan }]. */
  const copies = () =>
    data.files.flatMap((file, i) => {
      if (!file.canEdit || !ids.length) return [];
      const plan = planCopy(data, ids, sources(), i);
      return isCopying(plan) ? [{ i, plan }] : [];
    });
  const drawTargets = () => {
    const possible = copies();
    put(
      $('[data-to]', form),
      possible.length
        ? possible.map(({ i, plan }) =>
            checkRow('to', i, data.files[i].name, inOneLine(...notesOf(data.files[i]), aboutCopy(plan)), {
              checked: choice.to.has(i),
            }),
          )
        : html`<li class="muted">The other files already have the same.</li>`,
    );
    drawButton(possible.some(({ i }) => choice.to.has(i)));
  };
  const drawCopying = () => {
    const from = sources();
    put(
      $('[data-files]', form),
      html`<section>
          <h3>
            From where
            ${from.length > 1 && html`<help-tip>The first file that knows something decides, and the next ones fill in the rest. Drag to change the order.</help-tip>`}
          </h3>
          <ul class="list files" data-from>
            ${from.map((i) => sourceRow(data.files[i], countIn(i), from.length === 1))}
          </ul>
        </section>
        <section>
          <h3>To where</h3>
          <ul class="list" data-to></ul>
        </section>`,
    );
    const list = $('[data-from]', form);
    sortable(list, () => {
      const moved = $$('[data-file]', list).map((row) =>
        data.files.findIndex(({ id }) => id === row.dataset.file),
      );
      const places = choice.order.flatMap((i, at) => (moved.includes(i) ? [at] : []));
      moved.forEach((i, at) => {
        choice.order[places[at]] = i;
      });
      drawTargets();
    });
    drawTargets();
  };

  // ---- Removing ----
  const files = () => [...choice.from].filter((i) => isChosenIn(i));
  const removal = () => planRemoval(data, ids, files(), (id) => !choice.apart.has(id));
  const connectingRow = ([id, { relatives, helper }]) =>
    checkRow(
      'stay',
      id,
      nameWithYears(data.byId.get(id)),
      inOneLine(
        tr`has relatives here: ${namesOf(data, unique(relatives))}`,
        helper &&
          tr`${namesOf(data, [helper])} will stay too, because the site recognises this person by them`,
      ),
      { checked: !choice.apart.has(id) },
    );
  const drawConnecting = () => {
    const plan = removal();
    put(
      $('[data-connecting]', form),
      plan.connecting.size > 0 &&
        html`<h3>
            Leave the people who connect the files
            <help-tip
              >They have relatives here who are not chosen. Without them in both files these relations will be
              lost.</help-tip
            >
          </h3>
          <ul class="list">
            ${[...plan.connecting].map(connectingRow)}
          </ul>`,
    );
    drawButton(files().some((i) => plan.removedFrom(i).length));
  };
  const drawRemoving = () => {
    const own = data.files.flatMap((file, i) => (isChosenIn(i) ? [i] : []));
    put(
      $('[data-files]', form),
      html`<section>
          <h3>From which files?</h3>
          <ul class="list">
            ${own.map((i) =>
              checkRow(
                'from',
                i,
                data.files[i].name,
                inOneLine(...notesOf(data.files[i]), tr`chosen: ${countIn(i)}`),
                { checked: choice.from.has(i), disabled: !data.files[i].canEdit },
              ),
            )}
          </ul>
        </section>
        <section data-connecting></section>`,
    );
    drawConnecting();
  };

  function drawButton(canGo) {
    const button = $('[data-go]', form);
    const isRemoving = action() === 'remove';
    button.textContent = isRemoving ? tr`Remove` : tr`Copy`;
    button.classList.toggle('danger', isRemoving);
    button.classList.toggle('primary', !isRemoving);
    button.disabled = !canGo;
  }
  const draw = () => {
    showError(form, '');
    $('[data-files]', form).hidden = !ids.length;
    if (!ids.length) drawButton(false);
    else if (action() === 'copy') drawCopying();
    else drawRemoving();
  };

  // ---- People ----
  /** Everything above the files again, for the people of the files to choose from. */
  const choosePeople = (filter) => {
    const shown = data.files.filter((file) => withHidden?.checked || !isHidden(file));
    const part = store.describeOnly(shown.map(({ id }) => id));
    const ix = buildIndex(part);
    const known = unique(filter.chosen.map((id) => idIn(part, data, id)).filter(Boolean));
    narrowing = startingChoice(ix, { ...filter, chosen: known });
    const box = document.createElement('div');
    put(box, narrowingFields('', tr`Choose a person`));
    $('.choice', el).replaceWith(box.firstElementChild);
    connectNarrowing($('.choice', el), ix, narrowing, {
      firstScope: 'chosen',
      onChange: () => {
        const covered = narrowing.chosen.length
          ? new Set([...peopleIn(ix, narrowing)].map((id) => data.canon(id)))
          : new Set();
        const people = data.people.filter(({ id }) => covered.has(id));
        ids = people.map(({ id }) => id);
        choice.apart.clear();
        put(
          $('[data-people]', form),
          ids.length
            ? listOf(people, data)
            : html`<p class="muted">Choose a person first, and then also their relatives, if you want.</p>`,
        );
        draw();
      },
    });
  };
  choosePeople(start?.filter ?? startingFilter(tree));

  const toggle = (set, value, isOn) => (isOn ? set.add(value) : set.delete(value));
  form.onchange = ({ target }) => {
    const { name, value, checked } = target;
    showError(form, '');
    if (name === 'hidden') choosePeople(narrowing);
    if (name === 'action') draw();
    if (name === 'to') {
      toggle(choice.to, Number(value), checked);
      drawButton(copies().some(({ i }) => choice.to.has(i)));
    }
    if (name === 'from') {
      toggle(choice.from, Number(value), checked);
      drawConnecting();
    }
    if (name === 'stay') {
      toggle(choice.apart, value, !checked);
      drawButton(files().some((i) => removal().removedFrom(i).length));
    }
  };

  // ---- Saving ----
  const idsOf = (list) => list.map((i) => data.files[i].id);
  function plannedCopy() {
    const plans = copies().filter(({ i }) => choice.to.has(i));
    return {
      transfer: { ids, to: idsOf(plans.map(({ i }) => i)), order: idsOf(sources()) },
      question: [
        html`Copy people?
          <help-tip
            >Nobody disappears from the other files. You can restore the previous version in the sheet: File >
            Version history.</help-tip
          >`,
        copySummary(data, plans),
        tr`Copy`,
        { kind: 'primary' },
      ],
      done: tr`Copied.`,
    };
  }
  function plannedRemoval() {
    const plan = removal();
    const stay = [...plan.connecting.keys()].filter((id) => !choice.apart.has(id));
    return {
      transfer: { ids, from: idsOf(files()), stay },
      question: [
        html`Remove people?
          <help-tip>You can restore the previous version in the sheet: File > Version history.</help-tip>`,
        removalSummary(data, files(), plan),
        tr`Remove`,
        { kind: 'danger' },
      ],
      done: tr`People removed.`,
    };
  }
  form.onsubmit = async (event) => {
    event.preventDefault();
    const button = event.submitter;
    const isCopy = action() === 'copy';
    const { transfer, question, done } = isCopy ? plannedCopy() : plannedRemoval();
    if (!(await confirmDialog(...question))) return;
    await busy(button, async () => {
      let isDone;
      try {
        isDone = await save(store, () => store.transfer(transfer));
      } catch (error) {
        showError(form, messageOf(error));
        return;
      }
      el.close();
      await onDone();
      if (!isDone) return;
      toast(done);
      if (isCopy)
        modifyDialog(app, onDone, {
          filter: { ...narrowing },
          order: choice.order,
          withHidden: withHidden?.checked,
        });
    });
  };
}
