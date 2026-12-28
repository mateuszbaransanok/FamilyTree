import { unique } from '../lib/collections.js';
import { copyRelations } from './work-relations.js';

/** Copies people to a file together with their relationships to those already in it. `isAlone`: see `place`. */
export function copyTo(work, ids, i, { isAlone = false } = {}) {
  const missing = unique(ids.map((id) => work.canon(id))).filter((id) => !work.isIn(i, id));
  work.atOnce(() => missing.forEach((id) => work.place(i, id, { full: true, isAlone })));
  const copied = new Set(ids.map((id) => work.canon(id)));
  copyRelations(work, i, (a, b) => (copied.has(a) || copied.has(b)) && work.isIn(i, a) && work.isIn(i, b));
}
