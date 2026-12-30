import { dialog } from '../ui/dialog.js';
import { tr } from '../i18n/i18n.js';
import { $, html } from '../ui/dom.js';
import { busy, toast } from '../ui/feedback.js';
import { formEnd } from '../ui/form.js';
import { during } from '../ui/progress.js';

/** Creates a file while the page waits. Returns its ID. */
export async function createFile(store, name, options) {
  const id = await during(tr`Creating the file…`, () => store.create(name), options);
  if (store.openSharing.has(id))
    toast(
      tr`The file is created, but Google did not stop its editors from sharing it. Turn it off on Google Drive: Share → ⚙.`,
      'bad',
    );
  return id;
}

/** Asks for the name of a new file. `create(name)`: when it fails, the name stays in the window. `onCreated` gets what it returns. */
export function newFileDialog({ create, onCreated }) {
  const el = dialog(
    html`<h2>New file</h2>
      <form>
        <label
          >Name <help-tip>A file with this name will be created on your Drive.</help-tip
          ><input name="name" required maxlength="60" autocomplete="off" placeholder="e.g. The Smith family"
        /></label>

        ${formEnd(tr`Create`, { hasError: false })}
      </form>`,
  );
  $('form', el).onsubmit = (event) => {
    event.preventDefault();
    const name = event.target.elements.name.value.trim();
    if (!name) return;
    busy(event.submitter, async () => {
      const created = await create(name);
      el.close();
      await onCreated(created);
    });
  };
}
