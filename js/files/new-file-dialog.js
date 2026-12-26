import { dialog } from '../ui/dialog.js';
import { $, html } from '../ui/dom.js';
import { busy } from '../ui/feedback.js';

/** Asks for the name of a new sheet. `onName` creates it. */
export function newFileDialog(onName) {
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
        <p class="hint">A sheet with this name will be created on your Drive.</p>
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
    el.close();
    busy(null, () => onName(name));
  };
}
