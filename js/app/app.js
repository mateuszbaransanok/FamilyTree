import { config } from '../config.js';
import { Store } from '../data/store.js';
import { buildIndex } from '../family/family-index.js';
import { fullName } from '../family/names.js';
import { DriveFiles } from '../google/drive-files.js';
import { tr } from '../i18n/i18n.js';
import { appError } from '../lib/errors.js';
import { mapDialog } from '../map/map-dialog.js';
import { foundPlaces, learnPlaces } from '../map/places.js';
import { changeCount, commitDraft } from '../person/commit.js';
import { conflictCounts } from '../person/conflicts.js';
import { renderPanel } from '../person/panel.js';
import { confirmSave, writeChanges } from '../person/save.js';
import { statsDialog } from '../stats/stats-dialog.js';
import { backdrop } from '../tree/backdrop.js';
import { groupWith } from '../tree/picking.js';
import { avatar } from '../ui/avatar.js';
import { confirmDialog } from '../ui/dialog.js';
import { $, html, put } from '../ui/dom.js';
import { showError, toast } from '../ui/feedback.js';
import { during } from '../ui/progress.js';
import { drawEditBar } from './edit-bar.js';
import { emptyTreeGate, errorGate, filesGate, loginGate } from './gates.js';
import { drawLiveTree, homeOf } from './live-tree.js';
import { reopenWindow, restoreView } from './remembered-view.js';
import { filesToOpen, forgetEverything, forgetFiles, rememberFiles } from './session.js';
import { renderShell } from './shell.js';
import { recordChanges, startHistory } from './undo.js';

const withIndex = (data) => ({ data, ix: buildIndex(data) });

export class App {
  /** From this width the person card stays on the right. On a phone it slides up from the bottom. */
  wideScreen = matchMedia('(min-width:680px)');

  constructor(root) {
    this.root = root;
    const drive = new DriveFiles(config, (signIn) => this.askToSignIn(signIn));
    drive.foundPlaces = foundPlaces;
    this.store = new Store(drive);
    this.placeBackdrop = backdrop();
    this.reset();
    this.wideScreen.onchange = () => this.onWidthChange();
  }

  get isWide() {
    return this.wideScreen.matches;
  }

  /** Whose card opens when there is room for one and nobody is selected: mine, or the family founder when no card has my account. */
  get home() {
    return homeOf(this.data, this.ix);
  }

  get isCardPinned() {
    return this.isWide && !this.isCardClosed;
  }

  /** The sign-in expires after an hour. Google only opens its window after a click, hence the question. */
  async askToSignIn(signIn) {
    const refused = appError(tr`You need to sign in again.`, { signedOut: true });
    if (this.isStarting) throw refused; // the sign-in screen comes next
    const confirmed = await confirmDialog(
      tr`Sign in again`,
      tr`Your Google sign-in has expired. Your unsaved changes are still here.`,
      tr`Sign in`,
      { kind: 'primary' },
    );
    if (!confirmed) throw refused;
    await signIn();
  }

  // ---- Start and files ----
  reset() {
    this.tree = this.draft = this.selected = null;
    this.isCardClosed = this.isEditing = false;
    this.store.forgetEdits();
  }

  async run() {
    try {
      await this.store.init();
      await this.start();
    } catch (error) {
      console.error(error);
      errorGate(this, error);
    }
  }

  async start() {
    if (!this.store.email) {
      loginGate(this);
      return;
    }
    const { ids, hidden, fromLink, keepOrder } = filesToOpen();
    this.isStarting = ids.length > 0;
    if (!this.isStarting) {
      filesGate(this);
      return;
    }
    try {
      await this.openTree(ids, { keepOrder, hidden });
    } catch (error) {
      if (error.signedOut) {
        loginGate(this); // still starting, because replies about the other files may come later
        return;
      }
      if (!error.missing) throw error;
      filesGate(this, error.trashed || error.invalid ? [] : fromLink);
      if (error.invalid) toast(error.message, 'bad');
    }
    this.isStarting = false;
    reopenWindow(this);
  }

  async openTree(ids, options) {
    const message = [ids].flat().length > 1 ? tr`Opening the files…` : tr`Opening the file…`;
    await during(
      message,
      async () => {
        await this.store.open(ids, options);
        this.remember();
        this.reset();
        await this.reload();
      },
      { isWhole: true },
    );
    const { files, lost } = this.data;
    if (files.some((file) => file.issues.length))
      toast(tr`The sheet has entries to fix. See the list under the triangle in “Files”.`, 'note');
    else if (lost.length)
      toast(
        tr`Files not opened: ${lost.map((file) => file.name).join(', ')}. See the reason in “Files”.`,
        'note',
      );
  }

  remember() {
    rememberFiles(this.store);
  }

  /** Closes all files and returns to the first screen. */
  forget() {
    forgetFiles();
    this.reset();
    filesGate(this);
  }

  signOut() {
    this.tree = null; // so that its view is not saved any more
    forgetEverything();
    this.store.drive.signOut();
  }

  async askToSignOut() {
    const confirmed = await confirmDialog(
      tr`Sign out?`,
      tr`Signed in as ${this.store.email}. The site will forget your open files and their order, so you will choose them again next time. The sheets stay on Drive.`,
      tr`Sign out`,
    );
    if (confirmed) this.signOut();
  }

  // ---- Refreshing ----
  async reload() {
    const data = await this.store.load();
    this.data = data;
    data.files.forEach(({ places }) => learnPlaces(places));
    this.access = data.access;
    this.ix = buildIndex(data);
    this.conflictCounts = conflictCounts(data);
    this.before = this.store.steps.length ? withIndex(this.store.beforeEdits()) : null;
    if (!data.people.length) {
      this.tree = this.draft = this.selected = null;
      emptyTreeGate(this);
      return;
    }
    this.tree ??= renderShell(this);
    this.showAccount();
    this.refreshTree();
    this.refreshPanel();
    this.showChanges();
  }

  /** Brings what others have changed. Not while changes wait to be saved: the save reads fresh files by itself. */
  async refreshFiles() {
    if (!this.store.steps.length) await during(tr`Refreshing the files…`, () => this.reload());
  }

  /** The avatar that opens the menu, and the first row of that menu. */
  showAccount() {
    const { me, email } = this.access;
    const person = this.ix.byId.get(me);
    const face = person ? avatar(person) : html`<span class="mono">${email[0].toUpperCase()}</span>`;
    const action = person ? tr`Show me in the tree` : tr`Your account is not linked to anyone in the tree`;
    put($('.account .face', this.root), face);
    put(
      $('.me', this.root),
      html`${face}<span>${person ? fullName(person) : email}<small>${action}</small></span>`,
    );
  }

  /** A person may have got a new ID when their data moved to another file, or may be gone. */
  current(id) {
    const now = id && this.data.canon(id);
    return this.ix.byId.has(now) ? now : null;
  }

  refreshTree() {
    const { tree, ix } = this;
    this.selected = this.current(this.selected);
    if (!ix.byId.has(this.draft?.id)) this.draft = null;
    const isFirst = !tree.layout;
    drawLiveTree(this, { isReloaded: true });
    if (isFirst && !restoreView(this)) this.showEveryone();
  }

  refreshPanel() {
    if (this.selected) this.renderPanel();
    else if (this.isCardPinned) this.select(this.home);
    else this.closePanel();
  }

  onWidthChange() {
    if (!this.tree) return;
    if (this.draft || this.isCardPinned) this.select(this.selected || this.home);
    else this.closePanel();
  }

  // ---- Person card ----
  renderPanel() {
    if (this.selected && !this.panel.hidden) renderPanel(this.panel, this, this.selected);
  }

  select(id) {
    if (this.draft?.id !== id) this.draft = null;
    this.selected = id;
    this.panel.hidden = this.isCardClosed = false;
    this.renderPanel();
    this.panel.scrollTop = 0;
    this.tree.select(id);
  }

  /** A click on an avatar. A card that is only just appearing must not cover that person. */
  open(clicked) {
    const id = this.current(clicked);
    if (!id) return;
    const wasHidden = this.panel.hidden;
    this.select(id);
    if (wasHidden && this.isWide && !this.tree.view.fitted) this.tree.reveal(id);
  }

  /**
   * A click with Ctrl or Cmd, or a held finger, selects several people, without a card. Not while editing, which is
   * about one person.
   */
  selectMore(id, { isHeld = false } = {}) {
    if (this.isEditing) return false;
    const group = groupWith(this.tree, id, isHeld);
    const isPicking = isHeld || this.tree.isPicking;
    this.closePanel({ force: true });
    this.tree.selectGroup(group, isPicking);
    return true;
  }

  /** On a phone the card hides itself to reveal the tree. On a computer only the X button closes it (`force`). */
  closePanel({ force = false } = {}) {
    if (!this.panel || (this.isWide && !force)) return;
    this.isCardClosed = force;
    this.panel.hidden = true;
    this.draft = this.selected = null;
    this.tree.select(null);
  }

  // ---- Edit mode ----
  startEdit() {
    this.isEditing = true;
    if (this.tree.group.length) this.tree.select(null);
    startHistory(this);
    this.renderPanel();
    this.showChanges();
  }

  /** Waits until everything that happens on one click is done. */
  showChanges() {
    queueMicrotask(() => this.tree && this.drawChanges());
  }

  drawChanges() {
    if (this.isEditing) recordChanges(this);
    drawEditBar(this.editBar, this);
    drawLiveTree(this);
  }

  /** Adds the open card to the changes waiting to be saved. Returns false when something in it needs correcting. */
  async commit() {
    try {
      if (commitDraft(this)) await this.reload();
      return true;
    } catch (error) {
      if (this.panel.hidden) {
        this.panel.hidden = false;
        this.renderPanel();
      }
      const { elements } = $('form', this.panel);
      const input = error.field === 'files' ? $('[data-files] input', this.panel) : elements[error.field];
      showError(this.panel, error.message, input);
      return false;
    }
  }

  async leaving(fn) {
    if (await this.commit()) await fn();
  }

  /** Ends editing without saving. Returns false when the user wants to go back to the unsaved changes. */
  async leaveEdit() {
    if (!this.isEditing) return true;
    const count = changeCount(this);
    const confirmed =
      !count ||
      (await confirmDialog(
        tr`Discard changes?`,
        tr`Unsaved changes will be lost. Changes: ${count}.`,
        tr`Discard changes`,
        { back: tr`Keep editing` },
      ));
    if (!confirmed) return false;
    this.store.discardEdits();
    await this.endEdit();
    return true;
  }

  /** Files, language and account are changed outside edit mode. */
  async outsideEdit(fn) {
    if (await this.leaveEdit()) await fn();
  }

  /** One save for everyone who was changed. */
  async save() {
    if (!(await this.commit())) return;
    if (this.store.steps.length) {
      if (!(await confirmSave(this.store))) return;
      const renamed = await writeChanges(this.store);
      if (!renamed) return;
      this.selected = renamed.get(this.selected) ?? this.selected;
      this.tree.focus = renamed.get(this.tree.focus) ?? this.tree.focus;
    }
    await this.endEdit();
  }

  async endEdit() {
    this.draft = null;
    this.isEditing = false;
    await this.reload();
  }

  // ---- Moving around the tree ----
  /** `isNext`: to another place of the same person. On a phone the card would cover it, so it stays closed. */
  goTo(person, options) {
    const id = this.current(person);
    if (!id) return;
    if (options?.isNext && !this.isWide) {
      this.closePanel();
      this.tree.select(id);
    } else this.select(id);
    this.reveal(id, options);
  }

  reveal(id, options) {
    if (this.tree.reveal(id, options)) return;
    this.tree.setFocus(null); // someone outside a single-person tree is found by going back to the whole one
    if (!this.tree.reveal(id)) this.tree.setFocus(id);
  }

  /** Leaves the view alone when the whole tree is on the screen. */
  bringIntoView(id) {
    if (!this.tree.view.fitted || !this.tree.visibleIds().includes(id)) this.reveal(id);
  }

  /** Changes the root and shows that person's card. On a phone the card stays closed. */
  climb(person) {
    const id = this.current(person);
    if (!id) return;
    if (this.isCardPinned) this.select(id);
    else this.closePanel();
    this.tree.setFocus(id);
  }

  /** Everyone at once, with nobody selected: after signing in and after a click on the logo. */
  showEveryone() {
    this.closePanel({ force: true });
    this.tree.single = false;
    this.tree.setFocus(null);
    this.drawViewControls();
  }

  showMe() {
    const { me, email } = this.access;
    if (me) this.goTo(me, { isNext: true });
    else
      toast(
        tr`No card has the account ${email} yet. Open your card, choose “Edit” and enter this address in the basic details.`,
        'note',
      );
  }

  showStats() {
    statsDialog(this.ix, {
      selected: this.tree.group,
      onPerson: (id) => this.goTo(id),
    });
  }

  /** `id`: whom to start with, `field`: at which of their places. */
  showMap(id, field) {
    mapDialog(this.ix, {
      files: this.store.ids,
      selected: this.tree.group,
      focusId: id,
      field,
      onPerson: (x) => this.leaving(() => this.goTo(x)),
    });
  }
}
