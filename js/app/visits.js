// The back button of the browser returns to the places visited on the site: the same view, card and window as then.
// Editing is not a place, so going back never leads through it.
import { readJson, writeJson } from '../lib/storage.js';
import { $, $$ } from '../ui/dom.js';
import { placeOf, showPlace } from './place.js';

const VISITS_KEY = 'familytree-visits';
const MAX_VISITS = 50;

/** Number → place. The browser keeps only the number, and this tab the rest. */
const visits = () => readJson(sessionStorage, VISITS_KEY) || {};
export const forgetVisits = () => sessionStorage.removeItem(VISITS_KEY);

let here = 0;
let isMoving = false; // one click may do several things, which together are one visit

/** `isLast`: whatever came after this place is gone, as in the browser. */
function keep(place, { isLast = false } = {}) {
  const kept = Object.entries(visits()).filter(([n]) => n > here - MAX_VISITS && !(isLast && n > here));
  writeJson(sessionStorage, VISITS_KEY, { ...Object.fromEntries(kept), [here]: place });
}

/** Whether there is a reason to go back: moving or zooming the tree is not one. */
const whatIsShown = ({ selected, hasCard, mode, scope, focus, window }) =>
  JSON.stringify([selected, hasCard, mode, scope, focus, window?.name, window?.state?.list]);

/** Runs a `change` of what is on the screen, so that the back button can undo it. */
export async function visit(app, change) {
  const before = !isMoving && !app.isEditing && placeOf(app);
  if (!before) return change();
  isMoving = true;
  try {
    return await change();
  } finally {
    isMoving = false;
    const now = !app.isEditing && placeOf(app);
    if (now && whatIsShown(now) !== whatIsShown(before)) {
      keep(before, { isLast: true });
      here += 1;
      history.pushState({ visit: here }, '');
    }
  }
}

const moveBy = (steps) =>
  new Promise((resolve) => {
    addEventListener('popstate', resolve, { once: true });
    history.go(steps);
  });

/** Going back closes a question or a form first, and asks about unsaved changes. */
async function finishFirst(app, form, steps) {
  await moveBy(-steps);
  if (form) $('[data-close]', form)?.click();
  else if (await app.leaveEdit()) history.go(steps);
}

async function move(app, to) {
  if (to === undefined || to === here || !app.tree) return;
  const top = $$('dialog[open]').at(-1);
  const form = top && (app.isEditing || !top.dataset.window) && top;
  if (form || app.isEditing) {
    await finishFirst(app, form, to - here);
    return;
  }
  const now = placeOf(app);
  if (now) keep(now);
  here = to;
  app.remember(); // the address of that place may still have the files from then
  const place = visits()[to];
  if (!place || String(place.files) !== String(app.store.visibleIds)) return; // other files, other people
  isMoving = true;
  try {
    await showPlace(app, place);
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
  history.replaceState({ visit: here }, '');
  addEventListener('popstate', ({ state }) => move(app, state?.visit));
  for (const type of ['click', 'cancel'])
    document.addEventListener(type, (event) => followClosing(app, event), true);
}
