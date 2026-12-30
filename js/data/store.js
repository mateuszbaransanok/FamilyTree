// One tree made of the open files. `drive` knows where the files come from.
import { isDead } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { unique } from '../lib/collections.js';
import { appError, messageOf } from '../lib/errors.js';
import { applyStep, repeatSteps, replay } from './edits.js';
import { copyOf, differences, mergeTrees, relationGaps } from './merge.js';
import { cleanTree, emptyTree } from './tree-format.js';
import { setAccount } from './work-account.js';
import { Work } from './work.js';

const MAX_TRIES = 3; // when others keep saving to the same file
const quoted = (files) => files.map((f) => tr`“${f.name}”`).join(', ');

/**
 * The files, in four groups:
 * - `shown`: the visible files on screen, with the changes of edit mode;
 * - `resting`: the hidden ones, as they were read, never read again while hidden;
 * - `files`: what the next `load` shows without reading, or null, and then it reads;
 * - `ready`: files read a moment ago, which that reading takes instead of reading them again.
 */
export class Store {
  constructor(drive) {
    this.drive = drive;
    this.names = new Map();
    this.ids = [];
    this.hidden = new Set(); // IDs of files on the list that are left out of the tree
    this.shown = [];
    this.resting = [];
    this.files = null;
    this.ready = [];
    this.forgetEdits();
  }

  get email() {
    return this.drive.email;
  }

  init() {
    return this.drive.init();
  }

  // ---- Open files ----
  /** `keepOrder`: this is a remembered set, so it keeps its order. `hidden`: files on the list, but not in the tree. */
  async open(ids, { keepOrder = false, hidden = [] } = {}) {
    this.ids = unique([ids].flat());
    this.hidden = new Set(hidden);
    this.shown = [];
    this.resting = [];
    this.names = new Map();
    await this.readAll({ sort: !keepOrder, ready: this.ready });
  }

  add(ids) {
    this.ids = unique([...this.ids, ...ids]);
    this.useShown();
  }

  close(id) {
    this.ids = this.ids.filter((x) => x !== id);
    this.hidden.delete(id);
    if (!this.visibleIds.length) this.showAll(); // something has to be in the tree
    this.useShown();
  }

  get visibleIds() {
    return this.ids.filter((id) => !this.hidden.has(id));
  }

  /** The file changes are written to: the first visible one that can be edited. Without it a change would end up somewhere else. */
  get mainFile() {
    return this.shown.find((f) => f.canEdit && this.ids.includes(f.id) && !this.hidden.has(f.id))?.id ?? null;
  }

  showAll() {
    this.hidden.clear();
    this.resting = [];
  }

  /** A hidden file stays on the list, but the tree is made as if it was not there. It comes back as it was read, so at once. */
  setHidden(id, isHidden) {
    if (isHidden) this.hidden.add(id);
    else this.hidden.delete(id);
    this.useShown();
  }

  reorder(ids) {
    this.ids = unique([...ids, ...this.ids]);
    this.useShown();
  }

  /** Changing the list needs no second read of the files already on screen. Saves always read fresh ones. */
  useShown() {
    this.ready = [...this.ready, ...this.shown, ...this.resting];
    this.files = null;
  }

  /** Checks newly chosen files before they join the list. */
  async check(ids) {
    const { files, failed } = await this.readFiles(ids);
    this.ready = files;
    return { good: files.map((f) => f.id), bad: failed };
  }

  create(name) {
    return this.drive.create(emptyTree(name));
  }

  // ---- Reading ----
  async readFile(id) {
    const { data, ...about } = await this.drive.read(id, ({ name }) => this.names.set(id, name));
    const tree = cleanTree(data);
    return { ...about, id, name: tree.name, tree };
  }

  /** Having no access to one file does not block the others. */
  async readFiles(ids, ready = []) {
    const results = await Promise.all(
      ids.map(
        (id) =>
          ready.find((file) => file.id === id) ||
          this.readFile(id).catch((error) => {
            if (error.offline || error.signedOut) throw error;
            return { id, error };
          }),
      ),
    );
    const failed = results
      .filter((r) => r.error)
      .map(({ id, error }) => ({
        id,
        error,
        name: this.names.get(id) || tr`Chosen file`,
        reason: messageOf(error),
        invalid: !!error.invalid,
      }));
    return { files: results.filter((r) => !r.error), failed };
  }

  /** `ready`: files read a moment ago, not to be read again. */
  async readAll({ sort = false, ready = [] } = {}) {
    this.ready = [];
    const isHidden = ({ id }) => this.hidden.has(id);
    const { mainFile } = this;
    const { files: all, failed } = await this.readFiles(this.ids, [
      ...ready,
      ...this.resting.filter(isHidden),
    ]);
    if (all.every(isHidden)) this.hidden.clear(); // the visible ones cannot be opened any more
    const files = all.filter((file) => !isHidden(file));
    const blocking = failed.find((f) => f.id === mainFile) || (!files.length && failed[0]);
    if (blocking) throw blocking.error;
    if (sort) {
      const hasMe = (f) => f.tree.accounts.some((a) => a.email === this.email);
      files.sort((a, b) => b.canEdit - a.canEdit || (a.canEdit && hasMe(b) - hasMe(a)));
      this.ids = unique([...files.map((f) => f.id), ...this.ids]);
    }
    this.lost = failed;
    this.resting = all.filter(isHidden);
    this.files = files;
    return files;
  }

  async load() {
    const files = this.files || (this.steps.length ? this.shown : await this.readAll({ ready: this.ready }));
    this.shown = files;
    this.files = null; // the next load reads fresh files
    return this.describe(files);
  }

  /** Every file on the list in its order, also the hidden ones, as they were read. */
  get everyFile() {
    const place = ({ id }) => this.ids.indexOf(id);
    return [...this.shown, ...this.resting].sort((a, b) => place(a) - place(b));
  }

  /** The tree of these files alone, no matter which ones are hidden. */
  describeOnly(ids) {
    return this.describe(this.everyFile.filter(({ id }) => ids.includes(id)));
  }

  describe(files) {
    const merged = mergeTrees(files);
    /** Addresses on the cards of living people. A hidden file is not in the merged tree. */
    const emailsOf = (tree) =>
      tree.accounts
        .filter(({ email, person }) => {
          const p = merged.byId.get(merged.accounts.get(email)) ?? tree.people.find((x) => x.id === person);
          return p && !isDead(p);
        })
        .map(({ email }) => email);
    const withoutTree = ({ tree, ...file }) => ({
      ...file,
      count: tree.people.length,
      emails: emailsOf(tree),
    });
    const canEditPerson = (p) => p.sources.some((i) => files[i].canEdit);
    return {
      ...merged,
      name: files[0].name,
      files: files.map(withoutTree),
      hidden: this.resting.map(withoutTree),
      lost: this.lost,
      differences: differences(files, merged),
      relationGaps: relationGaps(merged),
      copy: (id, i) => copyOf(files, merged, i, id),
      emailIn: (id, i) =>
        files[i].tree.accounts.find((a) => a.person === merged.local[i].get(id))?.email || '',
      access: {
        email: this.email,
        canEdit: files.some((f) => f.canEdit),
        me: merged.accounts.get(this.email) ?? null,
        editable: new Set(merged.people.filter(canEditPerson).map((p) => p.id)),
        accounts: Object.fromEntries([...merged.accounts].reverse().map(([email, id]) => [id, email])),
      },
    };
  }

  // ---- Changes ----
  /** Always on fresh files, so other people's changes stay. Returns what `fn` returns. */
  change(fn) {
    return this.untilUpToDate(() => this.changeOnce(fn));
  }

  /** Someone may save between our read and our save. Then everything starts again on fresh files. */
  async untilUpToDate(save, tries = MAX_TRIES) {
    try {
      return await save();
    } catch (error) {
      if (!error.isOutdated || tries <= 1) throw error;
      return this.untilUpToDate(save, tries - 1);
    }
  }

  async changeOnce(fn) {
    const work = new Work(await this.readAll());
    this.files = null; // after an error the next load reads fresh files
    const result = fn(work);
    for (const file of work.result()) await this.drive.write(file.id, file.tree);
    this.files = work.files;
    return result;
  }

  addFirst(person) {
    return this.change((work) => {
      if (work.merged.accounts.has(this.email)) return; // saved the last time, although no answer came
      const id = work.create(0, person);
      if (!person.deceased) setAccount(work, [0], id, this.email);
    });
  }

  /** Runs `fn` as if no file was hidden. Afterwards the same ones are hidden again. */
  async withEveryFile(fn) {
    const { hidden } = this;
    const [visible, rest] = [(file) => !hidden.has(file.id), (file) => hidden.has(file.id)];
    this.shown = this.everyFile;
    this.hidden = new Set();
    this.resting = [];
    try {
      return await fn();
    } finally {
      this.hidden = hidden;
      // Without `files` everything is read again, the hidden ones too.
      this.resting = this.files?.filter(rest) ?? [];
      this.files = this.files?.some(visible) ? this.files.filter(visible) : null;
      this.shown = this.shown.filter(visible);
    }
  }

  /** Copies or removes people outside edit mode, see `transferPeople`, also in hidden files. After an error with `isPartial`, `finishTransfer` tries again. */
  transfer(transfer) {
    return this.withEveryFile(async () => {
      this.edit(undefined, { transfer }, {});
      await this.saveTransfer();
    });
  }

  finishTransfer() {
    return this.withEveryFile(() => this.saveTransfer());
  }

  async saveTransfer() {
    try {
      await this.saveEdits();
    } catch (error) {
      if (!error.isPartial) {
        this.discardEdits();
        this.shown = this.files ?? this.shown;
      }
      throw error;
    }
  }

  // ---- Edit mode: changes wait in the browser for one shared save ----
  /** The people from before all the changes that wait to be saved. */
  beforeEdits() {
    return this.describe(this.steps[0].before);
  }

  /** The people as they would be after this change. */
  preview(id, card) {
    return this.describe(applyStep(this.shown, { id, card }).files);
  }

  /** `info` describes the change on the confirmation list. Returns the person's ID after the change. */
  edit(id, card, info) {
    const { files, saved, created } = applyStep(this.shown, { id, card });
    this.steps.push({ id, card, info, created, saved, before: this.shown });
    this.files = this.shown = files;
    return saved;
  }

  /** The changes that took someone out of the tree, each with the people from just before it. */
  removals() {
    return this.steps
      .filter((step) => step.card.onlyRemove && step.saved === undefined && !this.done.has(step))
      .map((step) => {
        step.peopleBefore ??= this.describe(step.before);
        return { step, before: step.peopleBefore };
      });
  }

  /** Takes back one change and leaves the later ones. Throws when they do not fit without it. */
  takeBack(step) {
    const at = this.steps.indexOf(step);
    const { files, steps } = repeatSteps(step.before, this.steps.slice(at + 1));
    this.restore([...this.steps.slice(0, at), ...steps], files);
  }

  /** Goes back or forward to another moment of editing. */
  restore(steps, files) {
    this.steps = [...steps];
    this.files = this.shown = files;
  }

  discardEdits() {
    const isPartlySaved = this.done.size > 0 || this.attempt?.saved.size > 0;
    this.files = isPartlySaved ? null : (this.steps[0]?.before ?? this.shown);
    this.forgetEdits();
  }

  forgetEdits() {
    this.steps = [];
    this.attempt = null; // the last save, when it did not get through whole
    this.done = new Set(); // changes that are already on Drive
    this.renamed = new Map(); // new IDs of the people from those changes
  }

  /**
   * Every changed file is written once. `forced`: changes that should replace someone else's, `skipped`: left out.
   * After an error it can be called again: what is already on Drive is not repeated.
   * Returns new IDs of people: old → new.
   */
  saveEdits(options) {
    return this.untilUpToDate(() => this.saveOnce(options));
  }

  async saveOnce({ forced, skipped = new Set() } = {}) {
    const fresh = await this.readAll();
    this.files = null; // after an error the screen keeps showing the changes from the browser
    if (await this.finishAttempt(fresh, forced, skipped)) return this.saveOnce({ forced, skipped });
    const steps = this.steps.filter((step) => !skipped.has(step) && !this.done.has(step));
    const { files, changed, renamed } = replay(fresh, steps, forced, this.renamed);
    await this.write(changed, { steps, renamed, before: fresh, saved: new Set() });
    this.files = files;
    this.forgetEdits();
    return renamed;
  }

  /** `attempt`: what is being saved: { steps, renamed, before: files without these changes, saved: IDs of files that have them }. */
  async write(changed, attempt) {
    const { saved } = attempt;
    const waiting = changed.filter((file) => !saved.has(file.id));
    for (const [n, file] of waiting.entries()) {
      try {
        await this.drive.write(file.id, file.tree);
        saved.add(file.id);
      } catch (error) {
        this.attempt = { ...attempt, unsure: { id: file.id, mark: error.mark } };
        if (!saved.size || error.isOutdated) throw error;
        const done = changed.filter(({ id }) => saved.has(id));
        throw appError(
          tr`Saved only to: ${quoted(done)}. Failed for: ${quoted(waiting.slice(n))}. ${messageOf(error)}`,
          { isPartial: true },
        );
      }
    }
  }

  /**
   * When the last save reached only some files, repeats its changes in the others. The files that have them take part as
   * they were before, so that nobody is added twice. Returns false when there was nothing to finish.
   */
  async finishAttempt(fresh, forced, skipped) {
    if (!this.attempt) return false;
    const { steps, before, saved, unsure, renamed: earlier } = this.attempt;
    if (unsure.mark && fresh.find(({ id }) => id === unsure.id)?.saves?.includes(unsure.mark))
      saved.add(unsure.id);
    if (!saved.size) {
      this.attempt = null;
      return false;
    }
    const start = fresh.map(
      (file) => (saved.has(file.id) && before.find(({ id }) => id === file.id)) || file,
    );
    const wanted = steps.filter((step) => !skipped.has(step));
    const { changed, renamed } = replay(start, wanted, forced, this.renamed);
    // Leaving a change out moves the numbers of the next new people, but not in the files that already have them.
    for (const [old, id] of earlier)
      if ([...saved].some((file) => id.endsWith(`-${file}`))) renamed.set(old, id);
    await this.write(changed, { steps, renamed, before: start, saved });
    steps.forEach((step) => this.done.add(step));
    this.renamed = renamed;
    this.attempt = null;
    return true;
  }
}
