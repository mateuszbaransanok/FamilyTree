import { config } from '../config.js';
import { Store } from '../data/store.js';
import { buildIndex } from '../family/family-index.js';
import { fullName } from '../family/names.js';
import { shareDialog } from '../files/share-dialog.js';
import { listFailures } from '../files/invites.js';
import { savedShares, sendShares } from '../files/share-on-save.js';
import { DriveFiles } from '../google/drive-files.js';
import { tr } from '../i18n/i18n.js';
import { appError, messageOf } from '../lib/errors.js';
import { foundPlaces, learnPlaces } from '../map/places.js';
import { acceptCard } from '../person/accept-card.js';
import { followCard, renameCards } from '../person/card-trail.js';
import { changeCount } from '../person/commit.js';
import { conflictCounts } from '../person/conflicts.js';
import { isDirty } from '../person/draft.js';
import { focusCard, focusGoesAlong, focusPerson, renderPanel } from '../person/panel.js';
import { removedPeople } from '../person/removed-people.js';
import { confirmSave, writeChanges } from '../person/save.js';
import { backdrop } from '../tree/backdrop.js';
import { avatar } from '../ui/avatar.js';
import { confirmDialog } from '../ui/dialog.js';
import { $, html, put } from '../ui/dom.js';
import { showError, toast } from '../ui/feedback.js';
import { during } from '../ui/progress.js';
import { reach } from './bring-back.js';
import { drawEditBar } from './edit-bar.js';
import { emptyTreeGate, errorGate, filesGate, loginGate } from './gates.js';
import { drawLiveTree } from './live-tree.js';
import { reopenWindow, restoreView } from './place.js';
import { confirmSignOut, filesToOpen, forgetEverything, forgetFiles, rememberFiles } from './session.js';
import { renderShell } from './shell.js';
import { isTyping } from './typing.js';
import { recordChanges, startHistory } from './undo.js';
import { confirmDiscard, endKeeping, findUnsaved, keepUnsaved } from './unsaved.js';
import { endEditVisits, leaveCard, startEditVisits, visit } from './visits.js';
import { whoAmIDialog } from './who-am-i.js';
import { namesOfFiles } from '../lib/text.js';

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
    // Filled in by other modules, named here so that this file says what an App holds.
    this.panel = this.editBar = null; // the person card and the bar of edit mode, shell.js
    this.drawViewControls = this.showWindow = null; // shell.js, windows.js
    this.live = null; // the tree as drawn, with the card being edited, live-tree.js
    this.history = this.action = this.typedIn = null; // undo.js, typing.js
    this.reset();
    this.wideScreen.onchange = () => this.onWidthChange();
  }

  get isWide() {
    return this.wideScreen.matches;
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
    this.trail = []; // the cards opened before this one, card-trail.js
    this.isCardClosed = this.isEditing = false;
    this.store.forgetEdits();
  }

  async run() {
    try {
      await this.store.init();
      await this.start();
    } catch (error) {
      errorGate(this, error);
    }
  }

  async start() {
    if (!this.store.email) {
      loginGate(this);
      return;
    }
    const ids = filesToOpen();
    this.isStarting = ids.length > 0;
    if (!this.isStarting) {
      filesGate(this);
      return;
    }
    try {
      await this.openTree(ids);
    } catch (error) {
      if (error.signedOut) {
        loginGate(this); // still starting, because replies about the other files may come later
        return;
      }
      if (!error.missing) throw error;
      filesGate(this);
      toast(error.message, 'bad');
    }
    this.isStarting = false;
    if (!(await findUnsaved(this))) reopenWindow(this);
  }

  async openTree(ids) {
    const message = [ids].flat().length > 1 ? tr`Opening the files…` : tr`Opening the file…`;
    await during(
      message,
      async () => {
        await this.store.open(ids);
        rememberFiles(this.store);
        this.reset();
        await this.reload();
      },
      { isWhole: true, again: () => location.reload() },
    );
    const { files, lost } = this.data;
    if (files.some((file) => file.issues.length))
      toast(tr`The sheet has entries to fix. See the list under the triangle in “Files”.`, 'note');
    else if (lost.length)
      toast(tr`Files not opened: ${namesOfFiles(lost)}. See the reason in “Files”.`, 'note');
  }

  /** Closes all files and returns to the first screen. */
  forget() {
    forgetFiles();
    this.reset();
    filesGate(this);
  }

  async signOut() {
    this.tree = null; // so that its view is not saved any more
    await forgetEverything();
    this.store.drive.signOut();
  }

  async askToSignOut() {
    if (await confirmSignOut(this.store.email)) this.signOut();
  }

  // ---- Refreshing ----
  /** `onRead`: runs before anything is drawn. */
  async reload({ onRead } = {}) {
    const data = await this.store.load({ linked: this.draft?.link?.ids });
    this.data = data;
    data.files.forEach(({ places }) => learnPlaces(places));
    this.access = data.access;
    this.ix = buildIndex(data);
    this.conflictCounts = conflictCounts(data); // in the saved data, for the card; app.live.conflicts has those with the draft
    this.before = this.store.steps.length ? withIndex(this.store.beforeEdits()) : null;
    this.removed = removedPeople(this.store, data);
    onRead?.();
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
    const action = person ? tr`Show me in the tree` : tr`Point to yourself in the tree`;
    put($('.account .face', this.root), face);
    put(
      $('.me', this.root),
      html`${face}<span>${person ? fullName(person) : email}<small>${action}</small></span>`,
    );
  }

  /** A person may have got a new ID when their data moved to another file, or may be gone. */
  current(id) {
    if (id && this.draft?.isNew && id === this.draft.id) return id;
    const now = id && this.data.canon(id);
    return this.ix.byId.has(now) ? now : null;
  }

  refreshTree() {
    const { tree, ix } = this;
    this.selected = this.current(this.selected);
    const isKept =
      this.draft?.isNew || (ix.byId.has(this.draft?.id) && (isDirty(this) || !!this.draft.split));
    if (!isKept) this.draft = null; // an untouched one would keep the old data, but separating starts untouched
    const isFirst = !tree.layout;
    drawLiveTree(this, { isReloaded: true });
    if (isFirst && !restoreView(this)) this.showStart();
  }

  refreshPanel() {
    if (this.selected) this.renderPanel();
    else this.closePanel();
  }

  onWidthChange() {
    if (!this.tree) return;
    if (this.selected && (this.draft || this.isCardPinned)) this.select(this.selected);
    else this.closePanel();
  }

  // ---- Person card ----
  renderPanel() {
    if (this.selected && !this.panel.hidden) renderPanel(this.panel, this, this.selected);
  }

  select(id, { isFocusMoving = focusGoesAlong(this.panel), isBack } = {}) {
    followCard(this, id, { isBack });
    if (this.draft?.id !== id) this.draft = null;
    this.selected = id;
    this.panel.hidden = this.isCardClosed = false;
    this.renderPanel();
    this.panel.scrollTop = 0;
    this.tree.select(id);
    if (isFocusMoving) focusCard(this.panel);
  }

  /**
   * A click on an avatar in the tree. The person is already in sight, so the tree keeps its zoom, and moves aside only when the
   * card that is just appearing would cover them. A person chosen elsewhere is brought closer by goTo().
   */
  open(clicked) {
    return visit(this, async () => {
      const id = await reach(this, clicked);
      if (!id) return;
      const wasHidden = this.panel.hidden;
      this.select(id);
      if (wasHidden && this.isWide) this.tree.keepClearOf(id, this.panel.getBoundingClientRect().left);
    });
  }

  /** On a phone the card hides itself to reveal the tree. On a computer only the X button closes it (`force`). */
  closePanel({ force = false } = {}) {
    if (!this.panel || (this.isWide && !force)) return;
    const { selected } = this;
    const hadFocus = this.panel.contains(document.activeElement);
    this.isCardClosed = force;
    this.trail = [];
    this.panel.hidden = true;
    this.draft = this.selected = null;
    this.tree.select(null);
    if (hadFocus) focusPerson(selected);
  }

  closeCard() {
    visit(this, () => this.closePanel({ force: true }));
  }

  // ---- Edit mode ----
  startEdit() {
    this.isEditing = true;
    startHistory(this);
    startEditVisits();
    this.renderPanel();
    this.tree?.drawCards(); // the people who may not be edited turn grey
    this.showChanges();
  }

  /** Waits until everything that happens on one click is done. */
  showChanges() {
    queueMicrotask(() => this.tree && this.drawChanges());
  }

  drawChanges() {
    if (this.isEditing) {
      recordChanges(this);
      keepUnsaved(this);
    }
    drawEditBar(this.editBar, this);
    if (!isTyping(this)) drawLiveTree(this);
  }

  /** Adds the open card to the changes waiting to be saved. Returns false when something in it needs correcting. */
  async commit() {
    try {
      return await acceptCard(this);
    } catch (error) {
      if (this.panel.hidden) {
        this.panel.hidden = false;
        this.renderPanel();
      }
      const { elements } = $('form', this.panel);
      showError(this.panel, messageOf(error), elements[error.field]);
      return false;
    }
  }

  async leaving(fn) {
    await leaveCard(this, fn);
  }

  /** Ends editing without saving. Returns false when the user wants to go back to the unsaved changes. */
  async leaveEdit() {
    if (!this.isEditing) return true;
    if (!(await confirmDiscard(changeCount(this)))) return false;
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
    const { steps } = this.store; // the save clears the list
    let shares = [];
    if (steps.length) {
      if (!(await confirmSave(this.store))) return;
      const result = await writeChanges(this.store);
      if (!result) return;
      renameCards(this, result.renamed);
      shares = savedShares(steps, result);
    }
    await this.endEdit();
    if (shares.length) await this.share(shares);
  }

  /** The changes are saved by now, so a failure here takes nothing back. */
  async share(shares) {
    try {
      const failed = await during(tr`Sharing…`, () => sendShares(this.store, this.data, shares));
      if (failed.length) throw new Error(listFailures(failed));
      toast(tr`Shared.`);
    } catch (error) {
      toast(tr`Changes are saved, but sharing failed: ${messageOf(error)}`, 'bad', {
        action: { label: tr`Share`, run: () => shareDialog(this) },
      });
    }
  }

  async endEdit() {
    this.draft = null;
    this.isEditing = false;
    await endKeeping();
    await this.reload();
    if (!this.selected) this.closePanel({ force: true }); // the open card was of someone who is gone now
    await endEditVisits(this);
  }

  // ---- Moving around the tree ----
  /** `isPlace`: it is about the place in the tree. On a phone the card would cover it, so it stays closed. `isFocusMoving`: the focus goes to the card. */
  goTo(person, { isPlace = false, isFocusMoving, isBack } = {}) {
    return visit(this, async () => {
      const id = await reach(this, person);
      if (!id) return;
      if (isPlace && !this.isWide) {
        this.closePanel();
        this.tree.select(id);
      } else this.select(id, { isFocusMoving, isBack });
      this.tree.reveal(id);
    });
  }

  /** Leaves the view alone when the whole tree is on the screen. */
  bringIntoView(id) {
    if (!this.tree.view.fitted || !this.tree.visibleIds().includes(id)) this.tree.reveal(id);
  }

  /** Everyone at once, with nobody selected: after signing in and after a click on the logo. */
  showEveryone() {
    this.closePanel({ force: true });
    this.tree.setGroup([]);
    this.tree.showAll();
    this.drawViewControls();
  }

  /** The first view of the files. On a phone the whole tree is too small to read, so it starts from the signed-in person, or from the founder when it is not known who that is. */
  showStart() {
    this.showEveryone();
    if (this.isWide || this.tree.view.isReadable) return;
    const me = this.current(this.access.me);
    if (me) this.tree.select(me);
    this.tree.reveal(me ?? this.tree.founder);
  }

  showMe() {
    if (this.access.me) this.goTo(this.access.me, { isPlace: true });
    else whoAmIDialog(this);
  }
}
