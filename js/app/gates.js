// Screens before the tree: sign-in, choosing files and an empty tree.
import { config } from '../config.js';
import { askAccessDialog } from '../files/ask-access-dialog.js';
import { newFileDialog } from '../files/new-file-dialog.js';
import { pickFiles } from '../files/pick-files.js';
import { lockedFiles, unlockEditing } from '../files/unlock-editing.js';
import { tr } from '../i18n/i18n.js';
import { relativeDialog } from '../person/relative-dialog.js';
import { $, html, onButtons, put } from '../ui/dom.js';
import { busy } from '../ui/feedback.js';
import { during } from '../ui/progress.js';
import { preferenceButtons } from './preferences.js';

function showGate(app, title, body, handlers = {}) {
  put(
    app.root,
    html`<main class="gate">
      <nav class="menu">${preferenceButtons()}</nav>
      <img class="logo" src="img/logo.svg" alt="" />
      <h1>${title}</h1>
      ${body}
    </main>`,
  );
  onButtons($('main', app.root), handlers);
  app.placeBackdrop();
}

const account = (email) =>
  html`<p class="account">
    <span class="mono">${email[0].toUpperCase()}</span><span><small>Signed in as</small><b>${email}</b></span>
  </p>`;

export function loginGate(app) {
  const { knownEmail } = app.store.drive;
  showGate(
    app,
    config.siteName,
    html`<p>
        Build a family tree together: people, photos, relationships and graves on a map. The tree is stored on
        your Google Drive.
      </p>
      <button class="btn primary" data-google>
        ${knownEmail ? tr`Continue as ${knownEmail}` : tr`Sign in with Google`}
      </button>
      ${knownEmail && html`<button class="btn quiet" data-other>Use another account</button>`}
      <p class="muted">This site can only see tree files, not the rest of your Drive.</p>
      <nav class="page-links muted">
        <a href="about.html">About the app</a><a href="privacy.html">Privacy policy</a>
      </nav>`,
    {
      google: (_, button) =>
        busy(button, async () => {
          await app.store.drive.signIn();
          await app.start();
        }),
      other: () => app.signOut(),
    },
  );
}

const linkedFilesPrompt = (count) =>
  count > 1
    ? tr`This tree (${count} files) is not open to everyone with the link. If it was shared with you, choose all its files on Drive once. If not, ask for access.`
    : tr`This tree is not open to everyone with the link. If it was shared with you, choose its file on Drive once. If not, ask for access.`;

const pickAndOpen = (app, button, only = []) =>
  busy(button, async () => {
    const ids = await pickFiles(app, only, { isWhole: true });
    if (ids) await app.openTree(ids);
  });

/** `ids`: files from a link that did not open: not shared, or shared by name but not picked here yet. */
function linkGate(app, ids) {
  showGate(
    app,
    tr`Tree from the link`,
    html`${account(app.store.email)}
      <p>${linkedFilesPrompt(ids.length)}</p>
      <div class="stack">
        <button class="btn primary" data-pick>Choose on Drive</button>
        <button class="btn" data-ask>Ask for access</button>
        <button class="btn quiet" data-other>Open or create another tree</button>
        <button class="btn quiet" data-out>Sign out</button>
      </div>`,
    {
      pick: (_, button) => pickAndOpen(app, button, ids),
      ask: () => askAccessDialog(ids, app.store.email),
      other: () => filesGate(app),
      out: () => app.signOut(),
    },
  );
}

/** Where to take the tree from. `fromLink`: see linkGate. */
export function filesGate(app, fromLink = []) {
  if (fromLink.length) {
    linkGate(app, fromLink);
    return;
  }
  const create = async (name) => {
    const id = await during(tr`Creating the file…`, () => app.store.create(name), { isWhole: true });
    await app.openTree([id]);
  };
  showGate(
    app,
    config.siteName,
    html`${account(app.store.email)}
      <div class="stack">
        <button class="btn primary" data-pick>Open files from Drive</button>
        <button class="btn" data-new>Create a new file</button>
        <button class="btn quiet" data-out>Sign out</button>
      </div>`,
    {
      pick: (_, button) => pickAndOpen(app, button),
      new: () => newFileDialog(create),
      out: () => app.signOut(),
    },
  );
}

export function emptyTreeGate(app) {
  const { canEdit } = app.access;
  const locked = canEdit ? [] : lockedFiles(app.data);
  const addMyself = () =>
    relativeDialog(app, {
      title: tr`Start with yourself`,
      isMe: true,
      onDone: async ({ person }) => {
        await app.store.addFirst(person);
        await app.reload();
      },
    });
  showGate(
    app,
    app.data.name,
    html`${account(app.store.email)}
      <p>
        ${
          canEdit
            ? tr`The tree is still empty. Start with yourself, then add your parents, partner and children.`
            : tr`This tree is still empty.`
        }
      </p>
      <div class="stack">
        ${canEdit && html`<button class="btn primary" data-first>Add yourself</button>`}
        ${locked.length > 0 && html`<button class="btn primary" data-unlock>Turn on editing</button>`}
        ${!canEdit && html`<button class="btn" data-back>Other files</button>`}
      </div>`,
    {
      first: addMyself,
      unlock: (_, button) => busy(button, () => unlockEditing(app, locked)),
      back: () => app.forget(),
    },
  );
}

export function errorGate(app, error) {
  showGate(
    app,
    tr`The tree could not be loaded`,
    html`<p>${error.message}</p>
      <button class="btn primary" data-again>Try again</button>`,
    { again: () => location.reload() },
  );
}
