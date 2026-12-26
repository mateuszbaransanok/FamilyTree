// Copying a link that opens the chosen trees together.
import { tr } from '../i18n/i18n.js';
import { dialog } from '../ui/dialog.js';
import { $, html } from '../ui/dom.js';
import { busy, toast } from '../ui/feedback.js';
import { fileChecks, tickedIds } from './file-checks.js';
import { treeLink } from './links.js';

const content = (files, ticked) =>
  html`<h2>Copy link</h2>
    <form>
      ${fileChecks(tr`Files in the link`, files, ticked)}
      <p class="hint">
        The link alone gives no access to the files. You set that in “Share” next to each file.
      </p>
      <div class="actions">
        <button type="button" class="btn" data-close>Cancel</button>
        <button class="btn primary">Copy</button>
      </div>
    </form>`;

/** `ticked`: IDs of the files chosen at the start. */
export function copyLinkDialog(files, ticked) {
  const el = dialog(content(files, ticked));
  const form = $('form', el);
  form.onchange = () => {
    $('.primary', form).disabled = !tickedIds(form).length;
  };
  form.onsubmit = (event) => {
    event.preventDefault();
    busy(event.submitter, async () => {
      await navigator.clipboard.writeText(treeLink(tickedIds(form)));
      el.close();
      toast(tr`Link copied.`);
    });
  };
}
