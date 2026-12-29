import { tr } from '../i18n/i18n.js';
import { commitNewPerson } from './commit.js';
import { relativeDialog } from './relative-dialog.js';

/** Adds someone with no relationships yet. They stand beside the tree until linked with someone. */
export function newPersonDialog(app) {
  const editable = app.data.files.filter((file) => file.canEdit);
  relativeDialog(app, {
    title: tr`New person`,
    files: editable.length === 1 ? [editable[0].id] : [], // nothing tells which of many
    onDone: async ({ person, sharing }, files) => {
      const id = commitNewPerson(app, person, files, sharing);
      app.draft = null;
      app.selected = id;
      await app.reload();
      app.goTo(id);
    },
  });
}
