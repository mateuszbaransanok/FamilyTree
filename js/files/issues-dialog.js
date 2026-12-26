import { sheetUrl } from '../sheet/tabs.js';
import { dialog } from '../ui/dialog.js';
import { html } from '../ui/dom.js';

const MAX_SHOWN = 50;

/** What the site could not read from the sheet and where to correct it. */
export const issuesDialog = ({ id, name, issues }) =>
  dialog(
    html`<h2>Entries to fix</h2>
      <p class="muted">${name}</p>
      <ul class="list">
        ${issues.slice(0, MAX_SHOWN).map(
          (issue) =>
            html`<li>
              <div><b>${issue.text}</b><small>${issue.tab}, row ${issue.row}</small></div>
            </li>`,
        )}
      </ul>
      <div class="actions">
        <a class="btn primary" href="${sheetUrl(id)}" target="_blank" rel="noopener">Open the Google Sheet</a>
      </div>`,
  );
