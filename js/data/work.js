// Changes to a copy of freshly read files. Files are referred to by their position on the list.
import { fullName } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { isKnown, matchPeople } from './match.js';
import { copiesIn, copyOf, mergeTrees } from './merge.js';
import { cleanPerson, numberOf, personId } from './tree-format.js';

/** Every row is a new object, but the long texts of photos stay shared, which makes the copy quick. */
const copyTree = (tree) =>
  Object.fromEntries(
    Object.entries(tree).map(([key, value]) => [
      key,
      Array.isArray(value) ? value.map((row) => ({ ...row })) : value,
    ]),
  );

export class Work {
  constructor(files) {
    this.files = files.map((f) => ({ ...f, tree: copyTree(f.tree) }));
    this.touched = new Set();
    this.created = []; // { id, file, source }: `source` is the person copied from another file
    this.same = matchPeople(files); // once at the start, so that correcting a name during a save loses nobody
    this.sync();
  }

  /** For many different people at once: they are joined into one tree only at the end. */
  atOnce(fn) {
    this.isWaiting = true;
    try {
      fn();
    } finally {
      this.isWaiting = false;
    }
    this.sync();
  }

  sync() {
    if (this.isWaiting) return;
    this.merged = mergeTrees(this.files, this.same);
  }

  /** After a change someone may have become the same as another entry. */
  rematch() {
    this.same.push(...matchPeople(this.files));
    this.sync();
  }

  result() {
    return [...this.touched].map((i) => this.files[i]);
  }

  // ---- Files ----
  fileIndex(fileId) {
    const i = this.files.findIndex((f) => f.id === fileId);
    if (i < 0) throw new Error(tr`One of the files is no longer open. Refresh the page.`);
    return i;
  }

  edit(i) {
    const { canEdit, name, tree } = this.files[i];
    if (!canEdit) throw new Error(tr`You can only view the file “${name}”, so this cannot be saved.`);
    this.touched.add(i);
    return tree;
  }

  // ---- People ----
  /** Once added to a higher file, a person has a different ID. */
  canon(id) {
    return this.merged.canon(id);
  }

  has(id) {
    return this.merged.byId.has(this.canon(id));
  }

  person(id) {
    const p = this.merged.byId.get(this.canon(id));
    if (!p) throw new Error(tr`This person is no longer in the tree. Someone may have removed them.`);
    return p;
  }

  copy(i, id) {
    return copyOf(this.files, this.merged, i, this.canon(id));
  }

  copiesOf(id) {
    return copiesIn(this.files, this.merged, this.person(id));
  }

  emailIn(id, i) {
    const rows = this.merged.rows[i].get(this.canon(id)) || [];
    return this.files[i].tree.accounts.find((a) => rows.includes(a.person))?.email || '';
  }

  isIn(i, id) {
    return this.merged.local[i].has(this.canon(id));
  }

  emailOf(id) {
    const person = this.canon(id);
    return [...this.merged.accounts].find(([, x]) => x === person)?.[0] || '';
  }

  /** The person's ID in a given file. Anyone missing is added, so that a relationship has someone to point to. */
  localId(i, id) {
    return this.merged.local[i].get(this.canon(id)) || this.place(i, id);
  }

  create(i, person, source) {
    const tree = this.edit(i);
    const number = Math.max(tree.last, ...tree.people.map((p) => numberOf(p.id) || 0)) + 1;
    const id = personId(number, this.files[i].id);
    tree.last = number;
    tree.people.push(cleanPerson({ ...person, id }));
    this.created.push({ id, file: this.files[i].id, source });
    if (source || !isKnown(person)) this.sync();
    else this.rematch();
    return id;
  }

  /** Writes a person from another file into this one. Whether the site will recognise them there is checked at the end of the change: see checkRecognised. */
  place(i, id) {
    const p = this.person(id);
    const email = this.emailOf(id);
    const local = this.create(i, p, p.id);
    const { accounts } = this.edit(i);
    if (email && !accounts.some((a) => a.email === email)) accounts.push({ email, person: local });
    this.same.push([id, local]);
    this.sync();
    return local;
  }

  /** The entries of a person: [{ i, id }]. */
  entriesOf({ id, sources }) {
    return sources.flatMap((i) => this.merged.rows[i].get(id).map((row) => ({ i, id: row })));
  }

  /**
   * `people`: [{ person, entries }] with IDs of the entries. Files keep nothing that would join these, so the address, the data or
   * a relative has to tell that they are one person. `isLenient`: someone too little is known about may stay two people,
   * and only a mix-up with someone else is refused.
   */
  checkRecognised(people, { isLenient = false } = {}) {
    const groupOf = new Map(matchPeople(this.files).flatMap((group) => group.map((id) => [id, group])));
    const lost = people
      .filter(({ entries: [first, ...others] }) => others.some((id) => !groupOf.get(first)?.includes(id)))
      .map(({ person }) => person);
    const emails = new Set(this.files.flatMap(({ tree }) => tree.accounts.map((a) => this.canon(a.person))));
    const unknown = lost.filter((p) => !isKnown(p) && !emails.has(this.canon(p.id)));
    const known = lost.filter((p) => !unknown.includes(p));
    if (unknown.length && !isLenient)
      throw new Error(
        tr`${unknown.map(fullName).join(', ')}: too little is known to recognise this person in two files. Fill in the first name, surname, and at least the year of birth or death, or the e-mail address, or choose only one file.`,
      );
    if (known.length)
      throw new Error(
        tr`Nothing was changed, because someone else has the same data and the site could not tell them apart: ${known.map(fullName).join(', ')}. Untick these people or correct their data first.`,
      );
  }

  /** All the entries of the person in this file get the same. */
  /** Only one entry of a file, whoever it turns out to be afterwards. */
  patchRow(i, row, patch) {
    const tree = this.edit(i);
    if (!tree.people.some((p) => p.id === row))
      throw new Error(tr`This person is no longer in the file “${this.files[i].name}”.`);
    tree.people = tree.people.map((p) => (p.id === row ? cleanPerson({ ...p, ...patch }) : p));
    this.sync();
  }

  patch(i, id, patch) {
    const rows = this.merged.rows[i].get(this.canon(id));
    if (!rows) throw new Error(tr`This person is no longer in the file “${this.files[i].name}”.`);
    const tree = this.edit(i);
    tree.people = tree.people.map((p) => (rows.includes(p.id) ? cleanPerson({ ...p, ...patch }) : p));
    this.sync();
  }
}
