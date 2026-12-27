// The filters of the map, kept in the browser.
import { readJson, writeJson } from '../lib/storage.js';
import { takeSelected } from '../person/narrowing.js';
import { peopleIn } from '../person/scope.js';

const CHOICE_KEY = 'familytree-map-filters';
let lastSelected = '';

/** `tree`: which files it is about, because the same ID can be someone else in another tree. */
export const saveChoice = ({ tree, chosen, scope, place }) =>
  writeJson(localStorage, CHOICE_KEY, { tree, chosen, scope, place });

export const forgetChoice = () => localStorage.removeItem(CHOICE_KEY);

/** People newly selected in the tree replace those chosen before. `focusId`: who has to be on the map, whatever was chosen; that alone is not saved. */
export function startingChoice(ix, { files, selected, focusId }) {
  const tree = [...files].sort().join();
  const saved = readJson(localStorage, CHOICE_KEY);
  const choice = { scope: 'descendants', place: 'last', ...saved, tree, selected: lastSelected };
  choice.chosen = saved?.tree === tree ? saved.chosen : [];
  takeSelected(choice, ix, focusId ? [] : selected);
  if (!focusId) {
    lastSelected = choice.selected;
    saveChoice(choice);
    return choice;
  }
  if (!peopleIn(ix, choice.chosen, choice.scope).has(focusId)) choice.chosen = [];
  return { ...choice, place: 'last' };
}
