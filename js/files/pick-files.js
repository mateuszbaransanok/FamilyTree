import { tr } from '../i18n/i18n.js';
import { dialog, withoutDialogs } from '../ui/dialog.js';
import { html } from '../ui/dom.js';
import { during } from '../ui/progress.js';
import { sheetLink } from './file-row.js';

const invalidFiles = (bad, hasGood) =>
  html`<h2>${bad.length > 1 ? tr`These files cannot be opened` : tr`This file cannot be opened`}</h2>
    <ul class="list files">
      ${bad.map(
        (file) =>
          html`<li>
            <div><b>${file.name}</b><small>${file.reason}</small></div>
            <span class="tools">${sheetLink(file, tr`Open on Drive`)}</span>
          </li>`,
      )}
    </ul>
    <p class="muted">
      ${hasGood ? tr`The other chosen files are fine.` : tr`Nothing was added.`} A tree sheet has a people tab
      with first_name and last_name columns. The easiest way to make one is the “Create a new file” button on
      this site.
    </p>
    <div class="actions"><button class="btn primary" data-close>Done</button></div>`;

/** The Google picker. Returns the IDs of files that are trees, or null. Says what is wrong with the others. */
export async function pickFiles({ store }, only = [], { isWhole = false } = {}) {
  await store.drive.preparePicker(); // may take a while, so the dialog stays until then
  const picked = await withoutDialogs(() => store.drive.pick(only));
  if (!picked) return null;
  const { good, bad } = await during(tr`Checking the chosen files…`, () => store.check(picked), { isWhole });
  if (bad.length) dialog(invalidFiles(bad, good.length > 0));
  return good.length ? good : null;
}
