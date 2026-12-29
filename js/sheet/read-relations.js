import { coupleKind, kindsOf } from '../family/kinds.js';
import { coupleLink, pairKey, parentKey, parentLink } from '../family/links.js';
import { tr } from '../i18n/i18n.js';
import { lower } from '../lib/text.js';
import { RELATIONS } from './columns.js';

const NAMES = { parent: 'parent', couple: 'partner' };
const DEFAULT_KIND = { partner: 'marriage', parent: 'biological' };

/** A row reads from the left: "5, parent, 1" means that person 5 is a parent of person 1. */
function parseRow(row, idOf) {
  const name = lower(row[1]);
  const relation = RELATIONS.includes(name) ? NAMES[name] : undefined;
  const [a, b] = [idOf(row[0]), idOf(row[2])];
  const written = lower(row[3]) || DEFAULT_KIND[relation];
  const type = relation === 'partner' ? coupleKind(written) : written;
  const isKnown = relation && Object.hasOwn(kindsOf(relation), type);
  return { relation, a, b, kind: isKnown ? type : undefined, missing: a ? row[2] : row[0] };
}

function problemOf(row, { relation, a, b, kind, missing }, parentChild) {
  if (!relation) return tr`unknown relation “${row[1] ?? ''}”. Possible: ${RELATIONS.join(', ')}.`;
  if (!a || !b) return tr`there is no person with the id ${missing || tr`(empty)`}.`;
  if (a === b) return tr`the same person is on both sides.`;
  if (!kind) return tr`unknown type “${row[3]}”. Possible: ${Object.keys(kindsOf(relation)).join(', ')}.`;
  const others = parentChild.filter((l) => l.child_id === b && l.parent_id !== a && l.kind === 'biological');
  if (relation === 'parent' && kind === 'biological' && others.length > 1)
    return tr`this is a third biological parent of the same person. Change the type, e.g. to step or adoptive.`;
  return '';
}

export function readRelations(grid = [], idOf, note) {
  const parentChild = [];
  const partnerships = [];
  const badRelations = [];
  const relationExtras = new Map();
  const relationOrder = [];
  const [header = [], ...rows] = grid;
  rows.forEach((row, i) => {
    if (!row.some(lower)) return;
    const link = parseRow(row, idOf);
    const problem = problemOf(row, link, parentChild);
    if (problem) {
      badRelations.push(row);
      note(i + 2, problem);
      return;
    }
    const { relation, a, b, kind } = link;
    const key = relation === 'partner' ? pairKey(a, b) : parentKey(a, b);
    if (relationOrder.includes(key)) return;
    relationOrder.push(key);
    if (row.length > 4) relationExtras.set(key, row.slice(4));
    if (relation === 'partner') partnerships.push(coupleLink(a, b, kind));
    else parentChild.push(parentLink(a, b, kind));
  });
  return {
    parentChild,
    partnerships,
    keep: { badRelations, relationExtras, relationOrder, relationHeader: header.slice(4) },
  };
}
