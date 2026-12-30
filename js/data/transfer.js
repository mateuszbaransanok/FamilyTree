// Copying many people between files, and removing them. What will change is planned in transfer-plan.js.
import { linkKey, renamedLink } from '../family/links.js';
import { unique } from '../lib/collections.js';
import { FIELDS } from './fields.js';
import { planCopy, planRemoval } from './transfer-plan.js';
import { copyTo } from './work-copy.js';
import { removeEntries } from './work-save.js';

/** The files being changed, in the form that plans are made from. */
const treeOf = (work) => ({
  ...work.merged,
  copy: (id, i) => work.copy(i, id),
  emailIn: (id, i) => {
    const local = work.merged.local[i].get(id);
    return work.files[i].tree.accounts.find((a) => a.person === local)?.email || '';
  },
});

const withoutId = (card) =>
  Object.fromEntries(
    Object.values(FIELDS)
      .flat()
      .map((key) => [key, card[key]]),
  );

function writeEmails(work, i, changes) {
  for (const { id, to } of changes.filter(({ field }) => field === 'account')) {
    const tree = work.edit(i);
    const person = work.localId(i, id);
    if (tree.accounts.some((a) => a.email === to)) continue; // someone else there has it
    tree.accounts = [...tree.accounts.filter((a) => a.person !== person), { email: to, person }];
  }
}

function writeKinds(work, i, rekinded) {
  if (!rekinded.length) return;
  const canon = (id) => work.canon(id);
  const kinds = new Map(rekinded.map(({ link, kind }) => [linkKey(renamedLink(link, canon)), kind]));
  const tree = work.edit(i);
  const countBiological = (child) =>
    tree.parentChild.filter((l) => l.child_id === child && l.kind === 'biological').length;
  for (const link of [...tree.parentChild, ...tree.partnerships]) {
    const kind = kinds.get(linkKey(renamedLink(link, canon)));
    const isTooMany = kind === 'biological' && link.child_id && countBiological(link.child_id) >= 2;
    if (kind && !isTooMany) link.kind = kind;
  }
}

function copyPeople(work, { ids, to, order }) {
  const files = order.map((id) => work.fileIndex(id));
  for (const i of to.map((id) => work.fileIndex(id))) {
    const people = unique(ids.map((id) => work.canon(id)));
    const { cards, changes, rekinded } = planCopy(treeOf(work), people, files, i);
    copyTo(work, people, i);
    work.atOnce(() => {
      cards.forEach((card, id) => work.patch(i, id, withoutId(card)));
      writeEmails(work, i, changes);
      writeKinds(work, i, rekinded);
    });
  }
  work.checkRecognised(
    unique(ids.map((id) => work.canon(id))).map((id) => {
      const person = work.person(id);
      return { person, entries: work.entriesOf(person).map((entry) => entry.id) };
    }),
    { isLenient: true }, // the question before copying names them
  );
}

function removePeople(work, { ids, from, stay }) {
  const people = unique(ids.map((id) => work.canon(id)));
  const kept = new Set(stay.map((id) => work.canon(id)));
  const files = from.map((id) => work.fileIndex(id));
  const { removedFrom } = planRemoval(treeOf(work), people, files, (id) => kept.has(id));
  const removed = files.map(removedFrom);
  // Also someone who is not chosen may have been recognised only by a relative who goes away.
  const isLeft = (id, i) => !removed[files.indexOf(i)]?.includes(id);
  const after = work.merged.people.flatMap((person) => {
    const entries = work.entriesOf(person).filter(({ i }) => isLeft(person.id, i));
    return entries.length > 1 ? [{ person, entries: entries.map((entry) => entry.id) }] : [];
  });
  files.forEach((i, at) => removeEntries(work, i, removed[at]));
  work.checkRecognised(after);
}

/**
 * Copies people to the files `to`, with the data from the files in `order`, or removes them from the files `from`, except those of `stay`
 * whom somebody left there needs. All files are given as IDs.
 */
export function transferPeople(work, transfer) {
  transfer.ids.forEach((id) => work.person(id)); // says when someone is no longer in the tree
  if (transfer.to) copyPeople(work, transfer);
  else removePeople(work, transfer);
}
