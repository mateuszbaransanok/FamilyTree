// Two people linked by hand. Files keep nothing about it, so after the change their data have to be the same, or else they would fall apart.
import { fullName, isDead } from '../family/names.js';
import { linkEnds } from '../family/links.js';
import { tr } from '../i18n/i18n.js';
import { appError } from '../lib/errors.js';
import { unique } from '../lib/collections.js';
import { IDENTITY, canBeSame, matchPeople } from './match.js';

/** From here on they are one person, with the rows of both. */
export function linkPeople(work, ids) {
  const [a, b] = ids.map((id) => work.person(id).id);
  const areRelated = [...work.merged.parentChild, ...work.merged.partnerships].some((link) =>
    [a, b].every((id) => linkEnds(link).includes(id)),
  );
  if (areRelated)
    throw new Error(tr`These people are a parent and a child or a couple, so they cannot be one person.`);
  work.same.push([a, b]);
  work.sync();
}

/** In one file a name or a date fills the empty place in the other row, as nobody was asked about it. Whether someone is alive was asked, so a date of death goes only to someone deceased. */
function fillIdentity(work, i, id) {
  const rows = work.copiesOf(id).filter(({ file }) => file === i);
  if (rows.length < 2) return;
  const isAlive = rows.some(({ copy }) => !isDead(copy));
  const patch = IDENTITY.filter((key) => key !== 'death_date' || !isAlive).flatMap((key) => {
    const values = unique(rows.map(({ copy }) => copy[key]));
    const [value, ...others] = values.filter(Boolean);
    return value && !others.length && values.length > 1 ? [[key, value]] : [];
  });
  if (patch.length) work.patch(i, id, Object.fromEntries(patch));
}

/** At the end of the change. `isApart`: the error is about data that still differ. */
export function checkLinked(work, id) {
  const person = work.person(id);
  person.sources.filter((i) => work.files[i].canEdit).forEach((i) => fillIdentity(work, i, id));
  const copies = work.copiesOf(id);
  const isOne = (group) => copies.every(({ copy }) => group.includes(copy.id));
  if (copies.length < 2 || matchPeople(work.files).some(isOne)) return;
  const own = copies.find(({ file }) => work.files[file].canEdit)?.copy;
  const locked = copies.find(({ file, copy }) => !work.files[file].canEdit && !(own && canBeSame(own, copy)));
  if (locked)
    throw appError(
      tr`You can only view the file “${work.files[locked.file].name}”, so choose the first name, surname and dates that it has.`,
      { isApart: true },
    );
  if (copies.every(({ copy }) => canBeSame(copies[0].copy, copy)))
    throw appError(
      tr`${fullName(person)}: too little is known to link these people. Enter the first name, surname and date of birth.`,
      { isApart: true },
    );
  throw appError(tr`Choose the first name, surname and dates that both will have.`, { isApart: true });
}
