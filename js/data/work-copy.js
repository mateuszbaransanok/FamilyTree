import { fullName } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { matchPeople } from './match.js';
import { copyRelations } from './work-relations.js';

/** Copies people to a file together with their relationships to those already in it. */
export function copyTo(work, ids, i) {
  for (const id of ids) if (!work.isIn(i, id)) work.place(i, id, { full: true });
  const copied = new Set(ids.map((id) => work.canon(id)));
  copyRelations(work, i, (a, b) => (copied.has(a) || copied.has(b)) && work.isIn(i, a) && work.isIn(i, b));
}

export function copyPeople(work, ids, fileId) {
  const i = work.fileIndex(fileId);
  copyTo(work, ids, i);
  const groups = matchPeople(work.files);
  const lost = ids.filter((id) => !groups.some((group) => group.includes(work.localId(i, id))));
  if (lost.length)
    throw new Error(
      tr`Nothing was copied, because someone else has the same data and the site could not tell them apart: ${lost.map((id) => fullName(work.person(id))).join(', ')}. Untick these people or link their entries first.`,
    );
}
