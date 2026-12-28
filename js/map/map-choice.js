// The filters of the map, kept in the browser.
import { readJson, writeJson } from '../lib/storage.js';
import { DEFAULT_SCOPE, takeSelected } from '../person/narrowing.js';
import { peopleIn } from '../person/scope.js';

const CHOICE_KEY = 'familytree-map-filters';
export const DEFAULTS = { place: 'last' };

/** `tree`: which files it is about, because the same ID can be someone else in another tree. `selected`: the people selected in the tree who were already taken into account. */
export const saveChoice = ({ tree, chosen, scope, place, selected }) =>
  writeJson(localStorage, CHOICE_KEY, { tree, chosen, scope, place, selected });

export const forgetChoice = () => localStorage.removeItem(CHOICE_KEY);

/** People newly selected in the tree replace those chosen before. `focusId`: who has to be on the map, whatever was chosen; that alone is not saved. */
export function startingChoice(ix, { files, selected, focusId }) {
  const tree = [...files].sort().join();
  const saved = readJson(localStorage, CHOICE_KEY);
  const choice = { scope: DEFAULT_SCOPE, ...DEFAULTS, ...saved, tree };
  const isSameTree = saved?.tree === tree;
  choice.chosen = isSameTree ? saved.chosen : [];
  choice.selected = (isSameTree && saved.selected) || '';
  takeSelected(choice, ix, focusId ? [] : selected);
  if (!focusId) {
    saveChoice(choice);
    return choice;
  }
  if (!peopleIn(ix, choice.chosen, choice.scope).has(focusId)) choice.chosen = [];
  return { ...choice, ...DEFAULTS };
}
