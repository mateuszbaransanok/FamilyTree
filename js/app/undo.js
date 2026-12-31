// Connects the history of changes with the tree and the card.
import { copyDraft } from '../person/draft.js';
import { reach } from './bring-back.js';
import { EditHistory, stateOf } from './edit-history.js';
import { changedPlaces, showChange } from './show-change.js';

export function startHistory(app) {
  app.history = new EditHistory(app.store.shown);
}

/** Notes where one action ends and the next one begins. Typing in a field lasts until the field is left. */
export function followActions(el, app) {
  const follow = ({ type, target }) => {
    const goesOn = type !== 'click' && app.action?.target === target && !app.action.isDone;
    if (!goesOn) app.action = { target };
    app.action.isDone = type === 'change';
  };
  for (const type of ['input', 'change', 'click']) {
    el.addEventListener(type, follow, true);
    el.addEventListener(type, () => app.showChanges());
  }
}

export const recordChanges = (app) => app.history.record(stateOf(app), app.action);

/** Shows the state with the person it is about. On a phone the card would cover the tree, so it stays closed. */
async function show(app, { steps, files, draft, about, between }) {
  const hasPerson = (id) => files.some(({ tree }) => tree.people.some((p) => p.id === id));
  const before = app.selected;
  app.store.restore(steps, files);
  app.draft = draft && copyDraft(draft);
  app.selected = draft?.id ?? about.find(hasPerson) ?? null;
  if (app.isWide) app.panel.hidden = app.isCardClosed = false;
  await app.reload();
  if (!app.selected) app.closePanel({ force: true });
  if (!draft && !app.panel.hidden && app.removed.has(about[0])) {
    const id = await reach(app, about[0]);
    if (id) app.select(id);
  }
  if (app.selected !== before) app.panel.scrollTop = 0;
  if (app.selected) app.bringIntoView(app.selected);
  showChange(app.panel, changedPlaces(between, app.data.canon));
}

export const undo = (app) => show(app, app.history.undo());
export const redo = (app) => show(app, app.history.redo());
