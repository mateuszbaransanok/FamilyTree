import { coupleLink, pairKey, parentKey } from '../family/links.js';
import { isDead } from '../family/names.js';
import { gravePinOf, showPin } from '../data/fields.js';
import { numberOf } from '../data/tree-format.js';
import { lower } from '../lib/text.js';
import {
  DEAD_WITHOUT_DATE,
  HEAD,
  PHOTO_KINDS,
  SEX_NAMES,
  TEXT_COLUMNS,
  arrangeColumns,
  isPeopleColumn,
} from './columns.js';
import { VERSION, trimGrid } from './tabs.js';

const CELL_LIMIT = 45000; // a cell holds 50,000 characters

const chunks = (text) =>
  Array.from({ length: Math.ceil(text.length / CELL_LIMIT) }, (_, i) =>
    text.slice(i * CELL_LIMIT, (i + 1) * CELL_LIMIT),
  );

/** Items from the `order` list in its order, new ones at the end. */
const inOrder = (list, order, keyOf) => {
  const rank = new Map(order.map((key, i) => [key, i]));
  const rankOf = (item) => rank.get(keyOf(item)) ?? order.length;
  return [...list].sort((a, b) => rankOf(a) - rankOf(b));
};

function assignNumbers(tree, known = new Map()) {
  const numbers = new Map();
  const taken = new Set();
  const assign = (id, number) => {
    if (!number || numbers.has(id) || taken.has(number)) return;
    numbers.set(id, number);
    taken.add(number);
  };
  tree.people.forEach((p) => assign(p.id, known.get(p.id)));
  tree.people.forEach((p) => assign(p.id, numberOf(p.id)));
  let last = Math.max(tree.last, ...taken, ...known.values());
  for (const p of tree.people) if (!numbers.has(p.id)) assign(p.id, ++last);
  return { numbers, last };
}

function personCells(p, number, email) {
  return {
    id: String(number),
    sex: SEX_NAMES[p.sex],
    birth_date: p.birth_date,
    death_date: p.death_date || (isDead(p) ? DEAD_WITHOUT_DATE : ''),
    email,
    grave_gps: showPin(gravePinOf(p)),
    ...Object.fromEntries(Object.entries(TEXT_COLUMNS).map(([field, column]) => [column, p[field]])),
  };
}

function peopleGrid(tree, keep, numbers) {
  const columns = arrangeColumns(keep);
  const emails = new Map(tree.accounts.map((a) => [a.person, a.email]));
  const rows = tree.people.map((p) => {
    const cells = personCells(p, numbers.get(p.id), emails.get(p.id));
    const unread = keep.unread?.get(p.id) || new Map();
    return columns.map(({ name, from }) =>
      isPeopleColumn(name) ? cells[lower(name)] || unread.get(lower(name)) : unread.get(from),
    );
  });
  return [columns.map((c) => c.name), ...rows];
}

function relationsGrid(tree, keep, numbers) {
  const row = (key, a, relation, b, kind) => ({
    key,
    cells: [numbers.get(a), relation, numbers.get(b), kind, ...(keep.relationExtras?.get(key) || [])],
  });
  const parents = tree.parentChild.map((l) =>
    row(parentKey(l.parent_id, l.child_id), l.parent_id, 'parent', l.child_id, l.kind),
  );
  const couples = tree.partnerships.map((l) => {
    const { a_id: a, b_id: b } = coupleLink(l.a_id, l.b_id, l.kind);
    const [first, second] = numbers.get(a) < numbers.get(b) ? [a, b] : [b, a];
    return row(pairKey(a, b), first, 'couple', second, l.kind);
  });
  return [
    [...HEAD.rels, ...(keep.relationHeader || [])],
    ...inOrder([...parents, ...couples], keep.relationOrder || [], (r) => r.key).map((r) => r.cells),
    ...(keep.badRelations || []),
  ];
}

/** New photos at the end, so that a save does not have to send all the earlier ones again. */
function photosGrid(tree, keep, numbers) {
  const rows = inOrder(tree.people, keep.photoOrder || [], (p) => p.id).flatMap((p) =>
    Object.entries(PHOTO_KINDS).flatMap(([field, kind]) =>
      chunks(p[field] || '').map((data, i) => [numbers.get(p.id), kind, i + 1, data]),
    ),
  );
  const byId = new Map(tree.people.map((p) => [p.id, p]));
  // An entry that is not understood stays until its person is removed or gets a new photo in its place.
  const isKept = ({ person, field }) => !person || (byId.has(person) && !byId.get(person)[field]);
  return [HEAD.photos, ...rows, ...(keep.badPhotos || []).filter(isKept).map(({ cells }) => cells)];
}

/**
 * `saves`: marks of the latest saves, by which the site knows a save that went through although no answer came.
 * `places`: where the towns are, so that nobody has to look them up again.
 */
function siteGrid(last, { saves = [], places = {} }) {
  const settings = {
    format: VERSION,
    last,
    ...(saves.length > 0 && { saves }),
    ...(Object.keys(places).length > 0 && { places }),
  };
  return [HEAD.site, ...chunks(JSON.stringify(settings)).map((data, i) => ['settings', i + 1, data])];
}

/** `keep` comes from the last read. Thanks to it a save does not erase what someone added or arranged in the sheet. */
export function toGrids(tree, keep = {}) {
  const { numbers, last } = assignNumbers(tree, keep.numbers);
  return {
    people: trimGrid(peopleGrid(tree, keep, numbers)),
    rels: trimGrid(relationsGrid(tree, keep, numbers)),
    photos: trimGrid(photosGrid(tree, keep, numbers)),
    site: trimGrid(siteGrid(last, keep)),
  };
}
