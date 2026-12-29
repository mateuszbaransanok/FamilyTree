// The back button of the browser returns to the places visited on the site: the same view, card and window as then.
// Editing has its own visits, from card to card. They are gone once it ends, so going back never leads into it.
import { readJson, tabStore, writeJson } from '../lib/storage.js';
import { $, $$ } from '../ui/dom.js';
import { reach } from './bring-back.js';
import { placeOf, showPlace } from './place.js';

const VISITS_KEY = 'familytree-visits';
const MAX_VISITS = 50;

/** Number → place. The browser keeps only the number, and this tab the rest. */
const visits = () => readJson(tabStore, VISITS_KEY) || {};
export const forgetVisits = () => tabStore.removeItem(VISITS_KEY);

let here = 0;
let editedFrom = null; // the visit where editing was turned on, null outside it
let left = null; // the place just before the changes of the open card went to the list to save
let isMoving = false; // one click may do several things, which together are one visit

/** `isLast`: whatever came after this place is gone, as in the browser. */
function keep(place, { isLast = false } = {}) {
  const kept = Object.entries(visits()).filter(([n]) => n > here - MAX_VISITS && !(isLast && n > here));
  const isEditing = editedFrom !== null && here > editedFrom;
  writeJson(tabStore, VISITS_KEY, { ...Object.fromEntries(kept), [here]: { ...place, isEditing } });
}

/** Without their places, the visits made while editing cannot be returned to. */
function forgetEditing() {
  const kept = Object.entries(visits()).filter(([, place]) => !place.isEditing);
  writeJson(tabStore, VISITS_KEY, Object.fromEntries(kept));
}

/** A new visit in the browser. Everything after the present one is gone. */
function moveOn() {
  here += 1;
  history.pushState({ visit: here, editedFrom }, '');
}

/** Whether there is a reason to go back: moving or zooming the tree is not one. */
const whatIsShown = ({ selected, hasCard, mode, scope, window }) =>
  JSON.stringify([selected, hasCard, mode, scope, window?.name, window?.state?.list]);

/** Runs a `change` of what is on the screen, so that the back button can undo it. */
export async function visit(app, change) {
  const before = !isMoving && (left || placeOf(app));
  if (!before) return change();
  isMoving = true;
  try {
    return await change();
  } finally {
    isMoving = false;
    const now = placeOf(app);
    if (now && whatIsShown(now) !== whatIsShown(before)) {
      keep(before, { isLast: true });
      moveOn();
    }
  }
}

const moveBy = (steps) =>
  new Promise((resolve) => {
    addEventListener('popstate', resolve, { once: true });
    history.go(steps);
  });

/** Runs `fn` when the card is right. Adding a removal to the list to save closes the card, so the place is noted before that. */
export async function leaveCard(app, fn) {
  const place = app.isEditing ? placeOf(app) : null;
  if (!(await app.commit())) return;
  left = place;
  try {
    await fn();
  } finally {
    left = null;
  }
}

export function startEditVisits() {
  editedFrom = here;
}

/** Editing has ended: the browser returns to the visit it started from, and what is on the screen now comes right after it. */
export async function endEditVisits(app) {
  if (editedFrom === null) return;
  const steps = editedFrom - here;
  here = editedFrom;
  editedFrom = null;
  if (steps) await moveBy(steps);
  forgetEditing();
  const [before, now] = [visits()[here], placeOf(app)];
  if (steps && before && now && whatIsShown(now) !== whatIsShown(before)) moveOn();
}

/** Going back closes a question or a form first, and asks about unsaved changes. */
async function finishFirst(app, form, to) {
  await moveBy(here - to);
  if (form) $('[data-close]', form)?.click();
  else if (await app.leaveEdit()) history.go(to - here); // the end of editing may have changed `here`
}

/** The place to show while editing. Someone removed opens with the removal in the card, as after a click on them. */
async function reachPlace(app, place) {
  const isRemoved = place.hasCard && app.removed.has(place.selected);
  return isRemoved ? { ...place, selected: await reach(app, place.selected) } : place;
}

/** The filter chosen on the map or in the statistics stays after going back from there. */
function withFilterOf({ group, scope, range }, place) {
  const isSame =
    JSON.stringify([group, scope, range]) === JSON.stringify([place.group, place.scope, place.range]);
  return isSame ? place : { ...place, group, scope, range, anchor: null };
}

async function move(app, to) {
  if (to === undefined || to === here || !app.tree) return;
  const top = $$('dialog[open]').at(-1);
  const form = top && !top.dataset.window && top;
  if (form || (app.isEditing && to < editedFrom)) {
    await finishFirst(app, form, to);
    return;
  }
  const now = placeOf(app); // before the card goes to the list to save, which may close it
  const place = visits()[to];
  const isGone = to > here && !place; // a visit from editing that has ended
  if (isGone || (app.isEditing && !(await app.commit()))) {
    history.go(here - to);
    return;
  }
  if (now) keep(now);
  const isLeavingWindow = to < here && now?.window;
  here = to;
  if (!place || String(place.files) !== String(app.store.visibleIds)) return; // other files, other people
  isMoving = true;
  try {
    const next = isLeavingWindow ? withFilterOf(now, place) : place;
    await showPlace(app, app.isEditing ? await reachPlace(app, next) : next);
  } finally {
    isMoving = false;
  }
}

/** Closing a window with the cross or Escape is a visit too. */
function followClosing(app, event) {
  const isClosing = event.type === 'cancel' || event.target.closest('[data-close]');
  if (!isClosing || !event.target.closest('dialog')?.dataset.window) return;
  visit(app, () => new Promise((resolve) => setTimeout(resolve)));
}

export function connectVisits(app) {
  here = history.state?.visit ?? Math.max(0, ...Object.keys(visits())) + 1;
  forgetEditing();
  const from = history.state?.editedFrom ?? null; // the page was refreshed while editing, which ended it
  if (from === null) history.replaceState({ visit: here }, '');
  else {
    history.go(from - here);
    here = from;
  }
  addEventListener('popstate', ({ state }) => move(app, state?.visit));
  for (const type of ['click', 'cancel'])
    document.addEventListener(type, (event) => followClosing(app, event), true);
}
