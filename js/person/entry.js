// Someone on a list, the same everywhere. Three sizes: in the card and other panels the name and years (personLine), in searches also the family (personFound), and where one entry is chosen also the files (personChoice).
import { bornAs } from '../data/match.js';
import { numberOf } from '../data/tree-format.js';
import { coupleWord } from '../family/kin.js';
import { fullName, lifespan } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { avatar } from '../ui/avatar.js';
import { html } from '../ui/dom.js';
import { relationWord } from './relations.js';

/** Someone on a list: the photo, the `name` and below it the `notes`, each on its own line. */
export const personRow = (p, name, ...notes) =>
  html`${avatar(p)}<span>${name}${notes.filter(Boolean).map((note) => html`<small>${note}</small>`)}</span>`;

/** `parts` in one line, with a dot between them. They may hold markup. */
const joined = (...parts) => parts.filter(Boolean).map((part, i) => html`${i > 0 && ' · '}${part}`);

/** The name, and below it the years with `note`, such as the number of changes. */
export const personLine = (p, note) => personRow(p, fullName(p), joined(lifespan(p), note));

// ---- Family ----
const firstName = (p) => p.first_name?.split(' ')[0] || fullName(p);

/** Whose child someone is: the word and the first names of the parents. Without parents in the tree, whose partner, or whose parent. */
function kinOf(ix, p) {
  const name = (id) => firstName(ix.byId.get(id));
  const biological = ix.biological(p.id);
  const parents = biological.length ? biological : ix.parents(p.id);
  if (parents.length) {
    const word = relationWord(p.sex, 'child', ix.parentKind(parents[0], p.id));
    const [a, b] = parents.map(name);
    return `${word}: ${b ? tr`${a} and ${b}` : a}`;
  }
  const [partner] = ix.partners(p.id);
  if (partner) return `${coupleWord(ix, partner, p.id)}: ${name(partner)}`;
  const [child] = ix.children(p.id);
  return child ? `${relationWord(p.sex, 'parent', ix.parentKind(p.id, child))}: ${name(child)}` : '';
}

/** E.g. daughter: Edward and Wanda, born Jawor: the parents, and the birth surname when it is not the one in the name. */
export const familyLine = (ix, p) => [kinOf(ix, p), bornAs(p)].filter(Boolean).join(', ');

// ---- Files ----
/** Where the person is written: the files, with the ID of the entry where a file has more than one. Nothing with a single file open. */
export function whereLine(data, p) {
  const entries = data.copiesOf(p);
  const count = (i) => entries.filter(({ file }) => file === i).length;
  if (data.files.length < 2 && entries.length < 2) return '';
  return entries
    .map(({ file, copy }) =>
      count(file) > 1
        ? `${data.files[file].name} · ID: ${numberOf(copy.id) ?? copy.id}`
        : data.files[file].name,
    )
    .filter((text, i, all) => all.indexOf(text) === i)
    .join(', ');
}

// ---- The three sizes ----
/** In searches. `extra`: lines that only this place needs. */
export const personFound = (ix, p, ...extra) =>
  personRow(p, fullName(p), lifespan(p), familyLine(ix, p), ...extra);

/** Where one entry is chosen. `where`: instead of the files, e.g. one entry of them. */
export const personChoice = ({ ix, data }, p, where = whereLine(data, p), ...extra) =>
  personFound(ix, p, where, ...extra);

/** A relative on the card, when viewing and editing. One click leads to them, and the back button of the browser returns. `note`: the relation and the years. */
export const relativeChip = (p, note) =>
  html`<button type="button" class="chip" data-go="${p.id}" title="Go to this person">
    ${personRow(p, fullName(p), note)}
  </button>`;
