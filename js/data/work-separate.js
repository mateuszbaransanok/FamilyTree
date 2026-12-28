// Different data in some of the files make two people out of one. Each of them then keeps the whole family the card had.
import { parentKey, pairKey } from '../family/links.js';
import { matchPeople } from './match.js';
import { copyRelations } from './work-relations.js';

/** The files whose entries of this person stay joined with the one in file `i`. Null when that one now joins someone else, who has a family of their own. */
function sideOf(work, id, i, groups) {
  const { sources } = work.person(id);
  const idIn = (file) => work.copy(file, id).id;
  const group = groups.find((ids) => ids.includes(idIn(i))) ?? [idIn(i)];
  const side = sources.filter((file) => group.includes(idIn(file)));
  return side.length === group.length ? side : null;
}

/** Writes to file `i` the relationships that no file of this side has. */
function fillFamily(work, id, i, side, { holders, skipped }) {
  const fits = (x) => work.isIn(i, x) || work.isRecognizable(x);
  const isMissing = (key) => holders.has(key) && !holders.get(key).some((file) => side.includes(file));
  const hasOtherParents = (child) => skipped.some((link) => link.file === i && link.child === child);
  copyRelations(
    work,
    i,
    (a, b) =>
      (a === id || b === id) &&
      fits(a) &&
      fits(b) &&
      (isMissing(pairKey(a, b)) || (isMissing(parentKey(a, b)) && !hasOtherParents(b))),
  );
}

/**
 * Call it after the data has changed and before the relationships do. `at`: the changed files, `leaving`: those the person is being removed from.
 * The other files get the missing relationships too, when they may be edited, because a person copied there earlier may have come without a family.
 * Relatives the site could not recognise in two files stay only where they are. Returns the ID of the entry that has separated, if any.
 */
export function keepFamily(work, personId, at, leaving = []) {
  const id = work.canon(personId);
  const groups = matchPeople(work.files);
  const { sources } = work.person(id);
  const sides = new Map(sources.map((i) => [i, sideOf(work, id, i, groups)]));
  const changed = sides.get(at[0]);
  if (!changed || !sources.some((i) => !changed.includes(i) && !leaving.includes(i))) return undefined;

  const before = work.merged;
  for (const [i, side] of sides) {
    const isOpen = at.includes(i) || (!changed.includes(i) && work.files[i].canEdit);
    if (side && isOpen && !leaving.includes(i)) fillFamily(work, id, i, side, before);
  }
  return work.copy(at[0], id).id;
}
