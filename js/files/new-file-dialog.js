import { dialog } from '../ui/dialog.js';
import { $, html } from '../ui/dom.js';
import { busy } from '../ui/feedback.js';

/** Asks for the name of a new file. `create(name)`: when it fails, the name stays in the window. `onCreated` gets what it returns. */
export function newFileDialog({ create, onCreated }) {
  const el = dialog(
    html`<h2>New file</h2>
      <form>
        <label
          >Name<input
            name="name"
            required
            maxlength="60"
            autocomplete="off"
            placeholder="e.g. The Smith family"
        /></label>
        <p class="hint">A file with this name will be created on your Drive.</p>
        <div class="actions">
          <button type="button" class="btn" data-close>Cancel</button>
          <button class="btn primary">Create</button>
        </div>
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
