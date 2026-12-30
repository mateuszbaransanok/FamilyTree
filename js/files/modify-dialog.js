// Copying people between the files on the list, and removing them.
import { earlierSurname } from '../data/match.js';
import { isCopying, planCopy, planRemoval } from '../data/transfer-plan.js';
import { byName, knownName, nameWithYears } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { unique } from '../lib/collections.js';
import { fileNames } from '../person/conflicts.js';
import { connectNarrowing, narrowingFields, startingChoice } from '../person/narrowing.js';
import { saveUntilDone } from '../person/save.js';
import { peopleIn } from '../person/scope.js';
import { confirmDialog, dialog } from '../ui/dialog.js';
import { $, $$, html, put } from '../ui/dom.js';
import { busy, showError, toast } from '../ui/feedback.js';
import { checkField, formEnd, smallSwitch } from '../ui/form.js';
import { sortable } from '../ui/sortable.js';
import { grip } from './file-row.js';
import { peopleList } from './people-list.js';
import { aboutCopy, copySummary, peopleNames, removalSummary } from './transfer-summary.js';
import { inOneLine } from '../lib/text.js';

const ACTIONS = { copy: tr`Copy`, remove: tr`Remove` };

const content = html`<h2>Copy or remove people</h2>
  ${narrowingFields('', tr`Choose a person`)}
  <form>
    <div data-people></div>
    ${smallSwitch('action', tr`What to do`, Object.entries(ACTIONS), 'copy')}
    <div class="transfer" data-files></div>
    ${formEnd('', { name: 'go', disabled: true })}
  </form>`;

const listOf = (people, data) =>
  peopleList([...people].sort(byName), {
    noteOf: (p) =>
      inOneLine(earlierSurname(p) && knownName(p) && tr`born ${p.birth_name}`, fileNames(data, p.sources)),
  });

// ---- Files ----
const checkRow = (name, value, title, about, options) =>
  html`<li>${checkField(name, value, html`<b>${title}</b>`, about, options)}</li>`;

const sourceRow = (file, count, isOnly) =>
  html`<li data-file="${file.id}">
    ${!isOnly && grip(file)}
    <div><b>${file.name}</b><small>${tr`chosen: ${count}`}</small></div>
  </li>`;

/** Returns false when saving broke off and the user does not want to finish it. */
const save = async (store, run) => (await saveUntilDone(store, run, () => store.saveTransfer())) !== false;

/** Whom to start with. Not everyone, although the tree may show everyone around the marked people: here that would copy the whole family. */
const startingFilter = ({ filter }) => ({ ...filter, scope: filter.scope ?? 'chosen' });

const toggle = (set, value, isOn) => (isOn ? set.add(value) : set.delete(value));

/**
 * The two parts of the window below the people, one for each action. Each draws itself, follows its own fields (`change`)
 * and says what saving would do (`planned`). `shared`: what both need, made in modifyDialog.
 */
function copyPart({ data, form, choice, ids, sources, countIn, notesOf, drawButton, idsOf }) {
  /** Only the files that would change: [{ i, plan }]. */
  const copies = () =>
    data.files.flatMap((file, i) => {
      if (!file.canEdit || !ids().length) return [];
      const plan = planCopy(data, ids(), sources(), i);
      return isCopying(plan) ? [{ i, plan }] : [];
    });
  const canGo = () => copies().some(({ i }) => choice.to.has(i));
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
    drawButton(canGo());
  };
  const draw = () => {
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
  const planned = () => {
    const plans = copies().filter(({ i }) => choice.to.has(i));
    return {
      transfer: { ids: ids(), to: idsOf(plans.map(({ i }) => i)), order: idsOf(sources()) },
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
  };
  const change = {
    to: (value, checked) => {
      toggle(choice.to, Number(value), checked);
      drawButton(canGo());
    },
  };
  return { draw, change, planned };
}

function removePart({ data, form, choice, ids, isChosenIn, countIn, notesOf, drawButton, idsOf }) {
  const files = () => [...choice.from].filter((i) => isChosenIn(i));
  const removal = () => planRemoval(data, ids(), files(), (id) => !choice.apart.has(id));
  const canGo = (plan = removal()) => files().some((i) => plan.removedFrom(i).length);
  const connectingRow = ([id, { relatives, helper }]) =>
    checkRow(
      'stay',
      id,
      nameWithYears(data.byId.get(id)),
      inOneLine(
        tr`has relatives here: ${peopleNames(data, unique(relatives))}`,
        helper &&
          tr`${peopleNames(data, [helper])} will stay too, because the site recognises this person by them`,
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
    drawButton(canGo(plan));
  };
  const draw = () => {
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
  const planned = () => {
    const plan = removal();
    const stay = [...plan.connecting.keys()].filter((id) => !choice.apart.has(id));
    return {
      transfer: { ids: ids(), from: idsOf(files()), stay },
      question: [
        html`Remove people?
          <help-tip>You can restore the previous version in the sheet: File > Version history.</help-tip>`,
        removalSummary(data, files(), plan),
        tr`Remove`,
        { kind: 'danger' },
      ],
      done: tr`People removed.`,
    };
  };
  const change = {
    from: (value, checked) => {
      toggle(choice.from, Number(value), checked);
      drawConnecting();
    },
    stay: (value, checked) => {
      toggle(choice.apart, value, !checked);
      drawButton(canGo());
    },
  };
  return { draw, change, planned };
}

/**
 * The people chosen at first are those marked in the tree. The tree does not follow this choice.
 * `onDone` runs after every save. `start`: the choice from before copying, to go on with: after it one often removes the same people.
 */
export function modifyDialog(app, onDone, start = null) {
  const { store, tree, data, ix } = app;
  const el = dialog(content, { className: 'wide' });
  const form = $('form', el);
  const action = () => form.elements.action.value;

  /** Files as positions on the list. `order`: where the data comes from, `apart`: who does not stay although they connect the files. */
  const choice = {
    order: start?.order ?? data.files.map((_, i) => i),
    to: new Set(),
    from: new Set(),
    apart: new Set(),
  };
  let ids = [];

  const isChosenIn = (i) => ids.some((id) => data.byId.get(id).sources.includes(i));
  const shared = {
    data,
    form,
    choice,
    ids: () => ids,
    isChosenIn,
    countIn: (i) => ids.filter((id) => data.byId.get(id).sources.includes(i)).length,
    sources: () => choice.order.filter(isChosenIn),
    notesOf: (file) => [!file.canEdit && tr`view only`],
    idsOf: (list) => list.map((i) => data.files[i].id),
    drawButton: (canGo) => {
      const button = $('[data-go]', form);
      const isRemoving = action() === 'remove';
      button.textContent = ACTIONS[action()];
      button.classList.toggle('danger', isRemoving);
      button.classList.toggle('primary', !isRemoving);
      button.disabled = !canGo;
    },
  };
  const parts = { copy: copyPart(shared), remove: removePart(shared) };
  const part = () => parts[action()];
  const draw = () => {
    showError(form, '');
    $('[data-files]', form).hidden = !ids.length;
    if (ids.length) part().draw();
    else shared.drawButton(false);
  };

  // ---- People ----
  const filter = start?.filter ?? startingFilter(tree);
  const narrowing = startingChoice(ix, {
    ...filter,
    chosen: unique(filter.chosen.map((id) => data.canon(id))),
  });
  connectNarrowing($('.choice', el), ix, narrowing, {
    firstScope: 'chosen',
    onChange: () => {
      const covered = new Set(narrowing.chosen.length ? peopleIn(ix, narrowing) : []);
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

  form.onchange = ({ target }) => {
    const { name, value, checked } = target;
    showError(form, '');
    if (name === 'action') draw();
    else part().change[name]?.(value, checked);
  };

  // ---- Saving ----
  form.onsubmit = async (event) => {
    event.preventDefault();
    const button = event.submitter;
    const isCopy = action() === 'copy';
    const { transfer, question, done } = part().planned();
    if (!(await confirmDialog(...question))) return;
    await busy(button, async () => {
      const isDone = await save(store, () => store.transfer(transfer));
      el.close();
      await onDone();
      if (!isDone) return;
      toast(done);
      if (isCopy)
        modifyDialog(app, onDone, {
          filter: { ...narrowing },
          order: choice.order,
        });
    });
  };
}
