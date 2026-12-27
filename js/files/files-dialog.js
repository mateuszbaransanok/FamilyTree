import { tr } from '../i18n/i18n.js';
import { dialog } from '../ui/dialog.js';
import { $, $$, html, onButtons, put } from '../ui/dom.js';
import { busy, toast } from '../ui/feedback.js';
import { during } from '../ui/progress.js';
import { sortable } from '../ui/sortable.js';
import { askAccessDialog } from './ask-access-dialog.js';
import { copyDialog } from './copy-dialog.js';
import { copyLinkDialog } from './copy-link-dialog.js';
import { fileRows, lostRow } from './file-row.js';
import { issuesDialog } from './issues-dialog.js';
import { newFileDialog } from './new-file-dialog.js';
import { pickFiles } from './pick-files.js';
import { shareDialog } from './share-dialog.js';
import { unlockEditing } from './unlock-editing.js';

const content = (data, ids) =>
  html`<p class="muted">
      ${
        data.files.length + data.hidden.length > 1
          ? tr`The files make one tree together. When data differs, the file higher on the list wins. Drag the handle to change the order.`
          : tr`You can add more files and the site will show them together as one tree.`
      }
    </p>
    <ul class="list files">
      ${fileRows(data, ids)} ${data.lost.map(lostRow)}
    </ul>
    <div class="actions">
      <button class="btn" data-link>Copy link</button>
      <button class="btn" data-new>Create a new file</button>
      <button class="btn primary" data-pick>Add from Drive</button>
    </div>`;

/** The file may have been shared in the meantime. Being offline or signed out is not the same as having no access. */
async function isReadable(drive, id) {
  try {
    await drive.peek(id);
    return true;
  } catch (error) {
    if (error.offline || error.signedOut) throw error;
    return false;
  }
}

/** The only place to manage files: adding, creating, ordering, access, the sheet itself and removing from the list. */
export function filesDialog(app) {
  const { store } = app;
  const el = dialog(html`<h2>Files</h2>`, { className: 'wide', name: 'files' });
  const body = $('.dialog-body', el);
  const fileById = (id) => app.data.files.find((file) => file.id === id);

  const draw = () => {
    put(body, content(app.data, store.ids));
    sortable($('.files', body), (movedId) => busy(null, () => saveOrder(movedId)));
  };
  const refresh = async () => {
    app.remember();
    await app.reload();
    if (app.tree) draw();
    else el.close();
  };
  const saveOrder = async (movedId) => {
    store.reorder($$('[data-file]', body).map((row) => row.dataset.file));
    await refresh();
    if (movedId) $(`[data-file="${movedId}"] [data-grip]`, body)?.focus();
  };
  const add = async (ids) => {
    store.add(ids);
    await refresh();
  };

  const setHidden = async (id, isHidden) => {
    store.setHidden(id, isHidden);
    await refresh();
    $(`[data-file="${id}"] :is([data-hide], [data-show])`, body)?.focus();
  };

  const adding = (ids) => during(tr`Adding to the tree…`, () => add(ids));

  onButtons(body, {
    issues: (id) => issuesDialog(fileById(id)),
    copy: (id) => copyDialog(app, app.data.files.indexOf(fileById(id)), refresh),
    share: (id) => shareDialog(app, fileById(id)),
    unlock: (id, button) =>
      busy(button, async () => {
        if (await unlockEditing(app, [id])) toast(tr`You can edit this file now.`);
        draw();
      }),
    hide: (id, button) => busy(button, () => setHidden(id, true)),
    show: (id, button) => busy(button, () => setHidden(id, false)),
    link: () => copyLinkDialog(app.data.files, store.ids),
    off: (id, button) =>
      busy(button, async () => {
        if ([...app.data.files, ...app.data.hidden].every((file) => file.id === id)) {
          el.close();
          app.forget();
          return;
        }
        store.close(id);
        await refresh();
        toast(tr`Removed from the list. The file itself stays on Drive.`);
      }),
    ask: (id) => askAccessDialog([id], store.email),
    join: (id, button) =>
      busy(button, async () => {
        if ((await isReadable(store.drive, id)) || (await pickFiles(app, [id]))) await adding([id]);
      }),
    pick: (_, button) =>
      busy(button, async () => {
        const ids = await pickFiles(app);
        if (!ids) return;
        const added = ids.filter((id) => !store.ids.includes(id));
        if (added.length) await adding(added);
        else
          toast(
            ids.length > 1 ? tr`These files are already on the list.` : tr`This file is already on the list.`,
            'note',
          );
      }),
    new: () =>
      newFileDialog(async (name) => {
        await during(tr`Creating the file…`, async () => add([await store.create(name)]));
        toast(tr`Created. Add people with the plus next to the file or while editing a card.`);
      }),
  });
  draw();
}
