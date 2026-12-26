// Changes to a copy of freshly read files. Files are referred to by their position on the list.
import { fullName } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { IDENTITY, isKnown, matchPeople } from './match.js';
import { copyOf, mergeTrees } from './merge.js';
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

  sync() {
    this.merged = mergeTrees(this.files, this.same);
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

  person(id) {
    const p = this.merged.byId.get(this.canon(id));
    if (!p) throw new Error(tr`This person is no longer in the tree. Someone may have removed them.`);
    return p;
  }

  copy(i, id) {
    return copyOf(this.files, this.merged, i, this.canon(id));
  }

  isIn(i, id) {
    return this.merged.local[i].has(this.canon(id));
  }

  emailOf(id) {
    const person = this.canon(id);
    return [...this.merged.accounts].find(([, x]) => x === person)?.[0] || '';
  }

  isRecognizable(id) {
    return !!this.emailOf(id) || isKnown(this.person(id));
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
    this.sync();
    return id;
  }

  /** Writes a person from another file into this one. Without `full` only the data the site recognises them by. */
  place(i, id, { full = false } = {}) {
    const p = this.person(id);
    const email = this.emailOf(id);
    if (!this.isRecognizable(id))
      throw new Error(
        tr`${fullName(p)}: this person has no e-mail address and no full first name, surname and full date of birth, so the site cannot recognise them in two files. Fill in this data first.`,
      );
    const identity = Object.fromEntries([...IDENTITY, 'sex'].map((k) => [k, p[k]]));
    const local = this.create(i, full ? p : identity, p.id);
    const { accounts } = this.edit(i);
    if (email && !accounts.some((a) => a.email === email)) accounts.push({ email, person: local });
    this.same.push([id, local]);
    this.sync();
    return local;
  }

  patch(i, id, patch) {
    const copy = this.copy(i, id);
    if (!copy) throw new Error(tr`This person is no longer in the file “${this.files[i].name}”.`);
    const tree = this.edit(i);
    tree.people = tree.people.map((p) => (p === copy ? cleanPerson({ ...p, ...patch }) : p));
    this.sync();
  }
}
