import { FIELD_NAMES, copyField, equal, isMoreExact, lacks, valueOf } from '../data/fields.js';
import { surnameOf } from '../data/match.js';
import { joinNotes } from '../data/tree-format.js';
import { unique } from '../lib/collections.js';
import { copiesOf, spotsOf, valueGroups } from './conflicts.js';

/** Identifying data in a view-only file cannot be changed, so it has to be accepted, unless ours only adds detail to it. */
function acceptIdentity(card, fixed) {
  for (const field of ['first_name', 'birth_date', 'birth_place'])
    if (fixed[field] && !isMoreExact(field, card[field], fixed[field])) copyField(card, fixed, field);
  if (surnameOf(card) !== surnameOf(fixed)) card.maiden_name = fixed.maiden_name || fixed.last_name;
}

function mergedCard(data, p, q, hasSharedFile) {
  const card = {
    ...p,
    sources: unique([...p.sources, ...q.sources]).sort((a, b) => a - b),
    home: Math.min(p.home, q.home),
  };
  for (const field of FIELD_NAMES) {
    const other = valueOf(q, field);
    if (other && lacks(field, other, valueOf(p, field))) copyField(card, q, field);
  }
  if (hasSharedFile) card.bio = joinNotes(p.bio, q.bio);
  const fixed = [p, q].find((x) => x.sources.some((i) => !data.files[i].canEdit));
  const hadMaidenName = !!card.maiden_name;
  if (fixed) acceptIdentity(card, fixed);
  return { card, hadMaidenName };
}

/**
 * Two entries of one person to be settled while editing. `sharedFiles`: files that hold both entries,
 * `resolved`: fields to decide on now, because otherwise the entries will not join or one of the values will be lost.
 */
export function pairUp(data, accounts, p, q) {
  const sharedFiles = p.sources.filter((i) => q.sources.includes(i));
  const { card, hadMaidenName } = mergedCard(data, p, q, sharedFiles.length > 0);
  const copies = [p, q].flatMap((x) => copiesOf(data, x));
  const conflicts = new Map(
    FIELD_NAMES.filter((field) => field !== 'bio' || !sharedFiles.length)
      .map((field) => [field, valueGroups(data, card, copies, field)])
      .filter(([, groups]) => groups.length > 1),
  );
  const mustDecide = ['first_name', 'maiden_name', 'birth_date', 'birth_place'];
  if (!hadMaidenName && surnameOf(p) !== surnameOf(q)) mustDecide.push('last_name');
  const resolved = [...conflicts.keys()].filter(
    (field) => sharedFiles.length > 0 || mustDecide.includes(field),
  );

  const [mine, theirs] = [p, q].map((x) => accounts[x.id] || '');
  if (mine && theirs && !equal('account', mine, theirs))
    conflicts.set('account', [
      { value: mine, files: p.sources, spots: [spotsOf(data, p)] },
      { value: theirs, files: q.sources, spots: [spotsOf(data, q)] },
    ]);
  return { card, conflicts, sharedFiles, resolved, account: mine || theirs };
}
