// Moving and copying many people between files, and removing them.
import { fullName } from '../family/names.js';
import { pairKey, parentKey } from '../family/links.js';
import { tr } from '../i18n/i18n.js';
import { unique } from '../lib/collections.js';
import { isKnown, matchPeople } from './match.js';
import { fillGaps } from './merge.js';
import { copyTo } from './work-copy.js';
import { removeEntries } from './work-save.js';

const pairOf = (link) => ('parent_id' in link ? [link.parent_id, link.child_id] : [link.a_id, link.b_id]);
const linkKey = (link) => ('parent_id' in link ? parentKey : pairKey)(...pairOf(link));
const namesOf = (people) => people.map(fullName).join(', ');

export const stuckMessage = (people) =>
  tr`${namesOf(people)}: without a first name, surname and at least the year of birth, or an e-mail address, a person can only be in one file. Remove them from the files they are in now and add them to one.`;

/**
 * What happens to the relationships, which need both people in one file. `tree`: merged files, `from`, `to`: positions of the files,
 * `keeping`: those of `from` where relationships should be kept. Returns:
 * `keep`: file → chosen people related there to someone who does not move, so they are not removed from it,
 * `bring`: relatives of those who cannot be recognised in two files, and so cannot stay: the relatives get an entry in the new files,
 * `lost`: { pair, files, isIncomplete }: relationships that no file will have, `isIncomplete`: because neither person can be in two files,
 * `tied`: files where keeping relationships makes a difference, `stuck`: people without enough data to be in the files after this,
 * `gone`: without `to` people are only removed, and these are in no other file. Their relationships are not listed in `lost`.
 */
export function planTransfer(tree, ids, from, to, { keeping = from } = {}) {
  const { byId, accounts, holders, parentChild, partnerships } = tree;
  const chosen = new Set(ids);
  const withEmail = new Set(accounts.values());
  const isRecognizable = (id) => withEmail.has(id) || isKnown(byId.get(id));
  const isLeaving = (id) => byId.get(id).sources.every((i) => from.includes(i));
  const missesFile = (id) => to.some((i) => !byId.get(id).sources.includes(i));
  const isInNew = (id) => to.some((i) => byId.get(id).sources.includes(i));
  const plan = { keep: new Map(), bring: new Set(), lost: [], tied: new Set(), stuck: [], gone: new Set() };

  const cut = [...parentChild, ...partnerships]
    .map((link) => ({ pair: pairOf(link), files: holders.get(linkKey(link)) }))
    .filter(({ pair, files }) => pair.some((id) => chosen.has(id)) && files.every((i) => from.includes(i)));

  if (!to.length) {
    if (from.length) plan.gone = new Set(ids.filter(isLeaving));
    plan.lost = cut.filter(({ pair }) => !pair.some((id) => plan.gone.has(id)));
    return plan;
  }

  plan.stuck = ids.filter(
    (id) => !isRecognizable(id) && missesFile(id) && !(isLeaving(id) && to.length === 1),
  );
  for (const { pair, files } of cut) {
    if (pair.every((id) => chosen.has(id))) continue;
    const [inside, outside] = chosen.has(pair[0]) ? pair : [pair[1], pair[0]];
    const keepers = files.filter((i) => keeping.includes(i));
    const canStay = isRecognizable(inside);
    const canCome = isRecognizable(outside);
    if (missesFile(outside) && (canStay || canCome)) files.forEach((i) => plan.tied.add(i));
    if (!keepers.length) {
      if (!isInNew(outside)) plan.lost.push({ pair: [inside, outside], files });
    } else if (missesFile(outside)) {
      if (canStay) keepers.forEach((i) => plan.keep.set(i, (plan.keep.get(i) || new Set()).add(inside)));
      else if (canCome) plan.bring.add(outside);
      else plan.lost.push({ pair: [inside, outside], files, isIncomplete: true });
    }
  }
  return plan;
}

/** The entry with what only the other files know, or null when it lacks nothing. */
function completed(copy, person) {
  const fuller = { ...copy };
  fillGaps(fuller, person);
  return Object.keys(fuller).some((key) => fuller[key] !== copy[key]) ? fuller : null;
}

/**
 * What adding gives to the file `i` when people are already in it: `updated`: how many get data or an address
 * that their entry lacks, `related`: how many relationships are added between those who are there. `tree`: as from the store.
 */
export function gains(tree, ids, i) {
  const { byId, accounts, holders, parentChild, partnerships } = tree;
  const chosen = new Set(ids);
  const isIn = (id) => byId.get(id).sources.includes(i);
  const withEmail = new Set(accounts.values());
  const lacksSomething = (id) =>
    (withEmail.has(id) && !tree.emailIn(id, i)) || completed(tree.copy(id, i), byId.get(id));
  const isMissing = (link) =>
    pairOf(link).some((id) => chosen.has(id)) &&
    pairOf(link).every(isIn) &&
    !holders.get(linkKey(link)).includes(i);
  return {
    updated: ids.filter((id) => isIn(id) && lacksSomething(id)).length,
    related: [...parentChild, ...partnerships].filter(isMissing).length,
  };
}

/** Someone who is already in the new file gets there what only the others knew. Where they differ, nothing changes. */
function addMissing(work, i, id) {
  const copy = work.copy(i, id);
  const fuller = completed(copy, work.person(id));
  if (fuller) work.patch(i, id, fuller);
  const { accounts } = work.files[i].tree;
  const email = work.emailOf(id);
  if (email && !accounts.some((a) => a.email === email || a.person === copy.id))
    work.edit(i).accounts.push({ email, person: copy.id });
}

/** Everyone who is in several files has to be recognised there the next time the files are opened. */
function checkMatches(work, ids) {
  const groupOf = new Map(matchPeople(work.files).flatMap((group) => group.map((id) => [id, group])));
  const present = unique(ids.map((id) => work.canon(id))).filter((id) => work.merged.byId.has(id));
  const lost = present.filter((id) => {
    const copies = work.person(id).sources.map((i) => work.localId(i, id));
    return copies.length > 1 && !copies.every((copy) => groupOf.get(copies[0])?.includes(copy));
  });
  if (lost.length)
    throw new Error(
      tr`Nothing was changed, because someone else has the same data and the site could not tell them apart: ${namesOf(lost.map((id) => work.person(id)))}. Untick these people or link their entries first.`,
    );
}

/**
 * Adds people to the files `to` and removes them from the files `from`, both given as IDs of files. Without `from` it is copying, without `to` removing.
 * `keeping`: files from `from` where relationships should be kept, all of them when not given.
 * The new files are changed first, and so written first: when saving breaks off, someone is in two files rather than in none.
 */
export function transferPeople(work, { ids, from, to, keeping = from }) {
  const people = unique(ids.map((id) => work.canon(id)));
  people.forEach((id) => work.person(id)); // says when someone is no longer in the tree
  const [out, into, keepers] = [from, to, keeping].map((list) => list.map((id) => work.fileIndex(id)));
  const { keep, bring, stuck } = planTransfer(work.merged, people, out, into, { keeping: keepers });
  if (stuck.length) throw new Error(stuckMessage(stuck.map((id) => work.person(id))));
  for (const i of into) {
    const already = people.filter((id) => work.isIn(i, id));
    work.atOnce(() => already.forEach((id) => addMissing(work, i, id)));
    work.atOnce(() => bring.forEach((id) => work.localId(i, id)));
    copyTo(work, people, i, { isAlone: true });
  }
  for (const i of out)
    removeEntries(
      work,
      i,
      people.filter((id) => !keep.get(i)?.has(id)),
    );
  checkMatches(work, [...people, ...bring]);
}
