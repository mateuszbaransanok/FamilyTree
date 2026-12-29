// Screens before the tree: sign-in, choosing files and an empty tree.
import { config } from '../config.js';
import { newFileDialog } from '../files/new-file-dialog.js';
import { pickFiles } from '../files/pick-files.js';
import { tr } from '../i18n/i18n.js';
import { messageOf } from '../lib/errors.js';
import { relativeDialog } from '../person/relative-dialog.js';
import { $, html, onButtons, put } from '../ui/dom.js';
import { busy } from '../ui/feedback.js';
import { during } from '../ui/progress.js';
import { pageLinks } from './info-dialog.js';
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
      <div class="stack">
        <button class="btn primary" data-google>
          ${knownEmail ? tr`Continue as ${knownEmail}` : tr`Sign in with Google`}
        </button>
        ${knownEmail && html`<button class="btn" data-other>Use another account</button>`}
      </div>
      <p class="muted">This site can only see tree files, not the rest of your Drive.</p>
      ${pageLinks}`,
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

const pickAndOpen = (app, button) =>
  busy(button, async () => {
    const ids = await pickFiles(app, [], { isWhole: true });
    if (ids) await app.openTree(ids);
  });

/** Where to take the tree from. */
export function filesGate(app) {
  const newFile = {
    create: (name) => during(tr`Creating the file…`, () => app.store.create(name), { isWhole: true }),
    onCreated: (id) => app.openTree([id]),
  };
  showGate(
    app,
    config.siteName,
    html`${account(app.store.email)}
      <p>
        If someone has shared a tree with you, click “Open files from Drive” and tick its files under “Shared
        with me”. You do it once, later the tree opens by itself.
      </p>
      <div class="stack">
        <button class="btn primary" data-pick>Open files from Drive</button>
        <button class="btn" data-new>Create a new file</button>
        <button class="btn" data-out>Sign out</button>
      </div>`,
    {
      pick: (_, button) => pickAndOpen(app, button),
      new: () => newFileDialog(newFile),
      out: () => app.signOut(),
    },
  );
}

export function emptyTreeGate(app) {
  const { canEdit } = app.access;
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
        ${!canEdit && html`<button class="btn" data-back>Other files</button>`}
      </div>`,
    {
      first: addMyself,
      back: () => app.forget(),
    },
  );
}

export function errorGate(app, error) {
  showGate(
    app,
    tr`The tree could not be loaded`,
    html`<p>${messageOf(error)}</p>
      <button class="btn primary" data-again>Try again</button>`,
    { again: () => location.reload() },
  );
}
