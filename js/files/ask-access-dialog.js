// Asking for access to someone else's file. Google takes such requests only on its own page, so we lead there.
import { tr } from '../i18n/i18n.js';
import { sheetUrl } from '../sheet/tabs.js';
import { dialog } from '../ui/dialog.js';
import { $, html, onButtons } from '../ui/dom.js';
import { toast } from '../ui/feedback.js';
import { selectOptions } from '../ui/form.js';
import { ROLE_OPTIONS } from './roles.js';

const messageFor = (role) =>
  role === 'writer'
    ? tr`Please let me view and edit our family tree.`
    : tr`Please let me view our family tree.`;

/** `ids`: Google does not reveal the names of files without access. */
export function askAccessDialog(ids, email) {
  const el = dialog(html`
    <h2>Ask for access</h2>
    <label
      >What would you like to do?<select data-role>
        ${selectOptions(ROLE_OPTIONS, 'reader')}
      </select></label
    >
    <p>
      The file will open on Google’s page. Choose “Request access” there and paste the message, which will
      already be copied. The owner decides. If the sheet opens at once, you already have access.
    </p>
    <p class="muted">Ask from the account ${email}. Once you get access, come back here.</p>
    <div class="actions">
      <button class="btn" data-close>Cancel</button>
      ${ids.map(
        (id, i) =>
          html`<button class="btn primary" data-ask="${id}">
            ${ids.length > 1 ? tr`Go to file ${i + 1}` : tr`Go to Google`}
          </button>`,
      )}
    </div>
  `);
  onButtons(el, {
    ask: (id) => {
      navigator.clipboard.writeText(messageFor($('[data-role]', el).value)).then(
        () => toast(tr`Message copied. Paste it on Google’s page.`),
        (error) => console.warn(error), // the request also works without a message
      );
      window.open(sheetUrl(id), '_blank', 'noopener');
    },
  });
}
