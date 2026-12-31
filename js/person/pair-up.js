import { FIELD_NAMES, copyField, equal, fieldOf, fillFrom, isMoreExact, valueOf } from '../data/fields.js';
import { PLAIN_IDENTITY, dateFits, surnameOf } from '../data/match.js';
import { joinNotes, numberOf } from '../data/tree-format.js';
import { unique } from '../lib/collections.js';
import { copiesOf, spotsOf, valueGroups } from './conflicts.js';

/** Identifying data in a view-only file cannot be changed, so it has to be accepted, unless ours only adds detail to it. */
function acceptIdentity(card, fixed) {
  for (const field of PLAIN_IDENTITY.map(fieldOf))
    if (valueOf(fixed, field) && !isMoreExact(field, valueOf(card, field), valueOf(fixed, field)))
      copyField(card, fixed, field);
  if (surnameOf(card) !== surnameOf(fixed)) card.birth_name = fixed.birth_name || fixed.last_name;
}

function mergedCard(data, p, q, hasSharedFile) {
  const card = {
    ...p,
    sources: unique([...p.sources, ...q.sources]).sort((a, b) => a - b),
    home: Math.min(p.home, q.home),
  };
  fillFrom(card, p, q);
  if (hasSharedFile) card.bio = joinNotes(p.bio, q.bio);
  const fixed = [p, q].find((x) => x.sources.some((i) => !data.files[i].canEdit));
  const hadBirthName = !!card.birth_name;
  if (fixed) acceptIdentity(card, fixed);
  return { card, hadBirthName };
}

/**
 * Two entries of one person to be settled while editing. `sharedFiles`: files that hold both entries,
 * `resolved`: fields that already have an answer, because otherwise the entries will not join, `toSettle`: fields someone has to
 * settle first, because one row keeps one value.
 */
export function pairUp(data, accounts, p, q) {
  const sharedFiles = p.sources.filter((i) => q.sources.includes(i));
  const { card, hadBirthName } = mergedCard(data, p, q, sharedFiles.length > 0);
  const copies = [p, q].flatMap((x) => copiesOf(data, x));
  const conflicts = new Map(
    FIELD_NAMES.filter((field) => field !== 'bio' || !sharedFiles.length)
      .map((field) => [field, valueGroups(data, card, copies, field)])
      // In one row a value fills the empty place.
      .map(([field, groups]) => [field, sharedFiles.length ? groups.filter((g) => g.value) : groups])
      .filter(([, groups]) => groups.length > 1),
  );
  const mustDecide = ['first_name', 'birth_name', 'birth_date'];
  if (!hadBirthName && surnameOf(p) !== surnameOf(q)) mustDecide.push('last_name');
  if (!dateFits(p, q, 'death_date')) mustDecide.push('death');
  if (p.sex && q.sex && p.sex !== q.sex) mustDecide.push('sex');

  const [mine, theirs] = [p, q].map((x) => accounts[x.id] || '');
  const numbersOf = (x) => copiesOf(data, x).map(({ copy }) => numberOf(copy.id));
  if (mine && theirs && !equal(mine, theirs)) {
    conflicts.set('account', [
      { value: mine, files: p.sources, spots: [spotsOf(data, p)], numbers: numbersOf(p) },
      { value: theirs, files: q.sources, spots: [spotsOf(data, q)], numbers: numbersOf(q) },
    ]);
  }
  const fields = [...conflicts.keys()];
  return {
    card,
    conflicts,
    sharedFiles,
    resolved: sharedFiles.length ? [] : fields.filter((field) => mustDecide.includes(field)),
    toSettle: sharedFiles.length ? fields : [],
    account: mine || theirs,
  };
}
