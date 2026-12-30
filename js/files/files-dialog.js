import { tr } from '../i18n/i18n.js';
import { dialog } from '../ui/dialog.js';
import { $, $$, html, onButtons, put } from '../ui/dom.js';
import { busy, toast } from '../ui/feedback.js';
import { during } from '../ui/progress.js';
import { sortable } from '../ui/sortable.js';
import { fileRows, lostRow } from './file-row.js';
import { issuesDialog } from './issues-dialog.js';
import { modifyDialog } from './modify-dialog.js';
import { createFile, newFileDialog } from './new-file-dialog.js';
import { pickFiles } from './pick-files.js';
import { shareDialog } from './share-dialog.js';
import { rememberFiles } from '../app/session.js';

/** Hidden files count too: the eye is only about what the tree shows. */
const canModify = (data) => {
  const files = [...data.files, ...data.hidden];
  return files.length > 1 && files.some((file) => file.canEdit);
};

/** Only then the window for sharing has any file to choose. */
const canShare = (data) => [...data.files, ...data.hidden].some((file) => file.canShare);

const heading = (data) =>
  html`Files
    <help-tip
      >${
        data.files.length + data.hidden.length > 1
          ? tr`The files make one tree together. When data differs, the file higher on the list wins. Drag the handle to change the order.`
          : tr`You can add more files and the site will show them together as one tree.`
      }</help-tip
    >`;

const content = (data, ids, hidden) =>
  html`<ul class="list files">
      ${fileRows(data, ids, hidden)} ${data.lost.map(lostRow)}
    </ul>
    ${!canShare(data) && html`<p class="muted">To share the tree with someone, ask the owner of the file.</p>`}
    <div class="actions">
      ${canShare(data) && html`<button class="btn" data-share>Share</button>`}
      ${canModify(data) && html`<button class="btn" data-modify>Copy or remove</button>`}
      <button class="btn" data-new>Create a new file</button>
      <button class="btn" data-pick>Add from Drive</button>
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

  /** What the eyes show. The tree follows when the window is closed, so that every click works at once. */
  let hidden = new Set(store.hidden);
  const changedEyes = () => store.ids.filter((id) => hidden.has(id) !== store.hidden.has(id));

  const draw = () => {
    put($('h2', el), heading(app.data));
    put(body, content(app.data, store.ids, hidden));
    sortable($('.files', body), (movedId) => busy(null, () => saveOrder(movedId)));
  };
  const refresh = async () => {
    changedEyes().forEach((id) => store.setHidden(id, hidden.has(id)));
    rememberFiles(app.store);
    await app.reload();
    hidden = new Set(store.hidden);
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

  /** For windows that work on the files of the tree. */
  const withEyes = (button, fn) =>
    busy(button, async () => {
      if (changedEyes().length) await refresh();
      fn();
    });
  const setHidden = (id, isHidden) => {
    if (isHidden) hidden.add(id);
    else hidden.delete(id);
    draw();
    $(`[data-file="${id}"] :is([data-hide], [data-show])`, body)?.focus();
  };

  const adding = (ids) => during(tr`Adding to the tree…`, () => add(ids));

  onButtons(body, {
    issues: (id) => issuesDialog(fileById(id)),
    modify: (_, button) => withEyes(button, () => modifyDialog(app, refresh)),
    share: (_, button) => withEyes(button, () => shareDialog(app)),
    hide: (id) => setHidden(id, true),
    show: (id) => setHidden(id, false),
    off: (id, button) =>
      busy(button, async () => {
        if ([...app.data.files, ...app.data.hidden].every((file) => file.id === id)) {
          hidden = new Set(store.hidden);
          el.close();
          app.forget();
          return;
        }
        hidden.delete(id);
        if (store.ids.every((x) => x === id || hidden.has(x))) hidden.clear(); // something has to be in the tree
        store.close(id);
        await refresh();
        toast(tr`Removed from the list. The file itself stays on Drive.`);
      }),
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
      newFileDialog({
        create: (name) => createFile(store, name),
        onCreated: async (id) => {
          await adding([id]);
          toast(tr`Created. Add people with “Copy or remove” or while editing a card.`);
        },
      }),
  });
  el.addEventListener('close', () => {
    if (changedEyes().length) busy(null, refresh);
  });
  draw();
}
