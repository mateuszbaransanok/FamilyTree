import { tr } from '../i18n/i18n.js';
import { commitNewPerson } from './commit.js';
import { relativeDialog } from './relative-dialog.js';

/** Adds someone with no relationships yet. They stand beside the tree until linked with someone. */
export function newPersonDialog(app) {
  const first = app.data.files.find((file) => file.canEdit);
  relativeDialog(app, {
    title: tr`New person`,
    files: [first.id],
    onDone: async ({ person }, files) => {
      const id = commitNewPerson(app, person, files);
      app.draft = null;
      app.selected = id;
      await app.reload();
      app.goTo(id);
    },
  });
}
