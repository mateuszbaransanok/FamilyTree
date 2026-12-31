import { tr } from '../i18n/i18n.js';
import { dialog } from '../ui/dialog.js';
import { $, $$, html, onButtons, put } from '../ui/dom.js';
import { busy, toast } from '../ui/feedback.js';
import { icon } from '../ui/icons.js';
import { during } from '../ui/progress.js';
import { sortable } from '../ui/sortable.js';
import { fileRow, lostRow } from './file-row.js';
import { issuesDialog } from './issues-dialog.js';
import { modifyDialog } from './modify-dialog.js';
import { createFile, newFileDialog } from './new-file-dialog.js';
import { pickFiles } from './pick-files.js';
import { shareDialog } from './share-dialog.js';
import { rememberFiles } from '../app/session.js';

const canModify = ({ files }) => files.length > 1 && files.some((file) => file.canEdit);

/** Only then the window for sharing has any file to choose. */
const canShare = ({ files }) => files.some((file) => file.canShare);

const heading = (data) =>
  html`Files
    <help-tip
      >${
        data.files.length > 1
          ? tr`The files make one tree together. When data differs, the file higher on the list wins. Drag the handle to change the order.`
          : tr`You can add more files and the site will show them together as one tree.`
      }
      ${canModify(data) && tr`The arrows at the top move people between the files.`}</help-tip
    >`;

const toolButton = (name, iconName, label) =>
  html`<button class="icon" data-${name} title="${label}" aria-label="${label}">${icon(iconName)}</button>`;

/** Beside the cross: what one does with the people in the files, not with the list. */
const tools = (data) =>
  html`${canShare(data) && toolButton('share', 'addPerson', tr`Share`)}
  ${canModify(data) && toolButton('modify', 'swap', tr`Move people`)}`;

const content = (data) =>
  html`<ul class="list files">
      ${data.files.map((file) => fileRow(data, file))} ${data.lost.map(lostRow)}
    </ul>
    ${!canShare(data) && html`<p class="muted">To share the tree with someone, ask the owner of the file.</p>`}
    <div class="actions">
      <button class="btn" data-new>${icon('plus')}<span>Create a new file</span></button>
      <button class="btn primary" data-pick>${icon('folder')}<span>Add from Drive</span></button>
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
  const top = document.createElement('div');
  top.className = 'window-tools';
  $('h2', el).after(top);
  const fileById = (id) => app.data.files.find((file) => file.id === id);

  const draw = () => {
    put($('h2', el), heading(app.data));
    put(top, tools(app.data));
    put(body, content(app.data));
    sortable($('.files', body), (movedId) => busy(null, () => saveOrder(movedId)));
  };
  const refresh = async () => {
    rememberFiles(app.store);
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

  const adding = (ids) => during(tr`Adding to the tree…`, () => add(ids));

  onButtons(top, {
    share: () => shareDialog(app),
    modify: () => modifyDialog(app, refresh),
  });
  onButtons(body, {
    issues: (id) => issuesDialog(fileById(id)),
    off: (id, button) =>
      busy(button, async () => {
        if (app.data.files.every((file) => file.id === id)) {
          el.close();
          app.forget();
          return;
        }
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
          toast(tr`Created. Add people with “Move people” or while editing a card.`);
        },
      }),
  });
  draw();
}
