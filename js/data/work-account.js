import { buildIndex } from '../family/family-index.js';
import { fullName } from '../family/names.js';
import { tr } from '../i18n/i18n.js';

function checkOwner(work, files, id, owner, email) {
  const p = work.person(owner);
  const shared = p.sources.find((i) => files.includes(i) || work.person(id).sources.includes(i));
  if (shared !== undefined)
    throw new Error(
      tr`The address ${email} already belongs to ${fullName(p)} in the file “${work.files[shared].name}”. If it is the same person, link them while editing.`,
    );
  const ix = buildIndex(work.merged);
  if (ix.descendants(id).has(owner) || ix.descendants(owner).has(id) || ix.mates(id).includes(owner))
    throw new Error(
      tr`The address ${email} already belongs to ${fullName(p)}, who is an ancestor, descendant or partner of this person.`,
    );
}

/** `files`: where the address should be, `skip`: files the change must not touch. A view-only file keeps its address. The address of someone in another file joins the two. */
export function setAccount(work, files, personId, email, skip = []) {
  if (email) work.rematch(); // someone just added may be the owner
  const id = work.canon(personId);
  const owner = email ? work.merged.accounts.get(email) : undefined;
  const joinsOther = owner !== undefined && owner !== id;
  if (joinsOther) checkOwner(work, files, id, owner, email);

  const isMine = (account) => work.canon(account.person) === id;
  work.files.forEach(({ tree, canEdit }, i) => {
    if (!canEdit || skip.includes(i) || !tree.accounts.some(isMine)) return;
    const edited = work.edit(i);
    edited.accounts = edited.accounts.filter((a) => !isMine(a));
  });
  if (email)
    for (const i of files) {
      const person = work.localId(i, id);
      work.edit(i).accounts.push({ email, person });
    }
  if (joinsOther) work.same.push([id, owner]);
  work.sync();
}
