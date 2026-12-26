import { lower } from '../lib/text.js';

export const HEAD = {
  people: [
    'id',
    'email',
    'first_name',
    'last_name',
    'maiden_name',
    'sex',
    'birth_date',
    'birth_place',
    'death_date',
    'residence',
    'burial_place',
    'grave_gps',
    'note',
  ],
  rels: ['person_id', 'relation', 'related_person_id', 'type'],
  photos: ['person_id', 'kind', 'part', 'data'],
  site: ['key', 'part', 'data'],
};
export const TEXT_COLUMNS = {
  first_name: 'first_name',
  last_name: 'last_name',
  maiden_name: 'maiden_name',
  birth_place: 'birth_place',
  address: 'residence',
  cemetery: 'burial_place',
  bio: 'note',
};
export const PHOTO_KINDS = { photo: 'person', grave_photo: 'grave' };

export const isPeopleColumn = (name) => HEAD.people.includes(lower(name));

// ---- Values in the sheet, the same as in its drop-down lists ----
export const SEX_NAMES = { M: 'male', F: 'female' };
export const SEX = { male: 'M', female: 'F' };
export const DEAD_WITHOUT_DATE = '?';
export const RELATIONS = ['parent', 'couple'];

// ---- Order ----
/** Columns to write: { name, from }, where `from` is the position in the sheet, or null for a missing one that takes its place. */
export function arrangeColumns({ header = [] } = {}) {
  const columns = header.map((name, from) => ({ name, from }));
  const indexOf = (name) => columns.findIndex((c) => lower(c.name) === name);
  HEAD.people.forEach((name, order) => {
    if (indexOf(name) >= 0) return;
    const previous = HEAD.people.slice(0, order).findLast((other) => indexOf(other) >= 0);
    columns.splice(previous ? indexOf(previous) + 1 : 0, 0, { name, from: null });
  });
  return columns;
}

/** Added columns start at the end and move to their places, so that the others keep their formatting. */
export function columnMoves({ header = [] }, columns) {
  const places = columns.flatMap(({ from }, to) => (from === null ? [to] : []));
  return places.map((to, i) => ({ from: header.length + i, to })).filter(({ from, to }) => from !== to);
}
