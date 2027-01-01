import { lang, tr } from '../i18n/i18n.js';
import { sheetUrl } from '../sheet/tabs.js';
import { html } from '../ui/dom.js';
import { iconButton, iconLink } from '../ui/icon-button.js';
import { icon } from '../ui/icons.js';
import { inOneLine } from '../lib/text.js';

const PLURALS = new Intl.PluralRules(lang);
const PEOPLE_WORDS = {
  one: tr`person`,
  few: tr`people`,
  many: tr`people|five or more`,
  other: tr`people|five or more`,
};
const peopleCount = (n) => `${n} ${PEOPLE_WORDS[PLURALS.select(n)]}`;

const hasSharedPeople = (data, index) =>
  data.people.some((p) => p.sources.length > 1 && p.sources.includes(index));

// ---- Icon-only buttons ----
const about = (text, file) => ({ label: `${text}: ${file.name}` });
const fileButton = (name, text, file, attributes) => iconButton(name, text, attributes, about(text, file));

export const sheetLink = (file, label) => iconLink('table', label, sheetUrl(file.id), about(label, file));

const removeButton = (file) =>
  fileButton('trash', tr`Remove from the list. The file stays on Drive`, file, html`data-off="${file.id}"`);

const issuesButton = (file) =>
  fileButton('warn', tr`Sheet entries to fix (${file.issues.length})`, file, html`data-issues="${file.id}"`);

// ---- Rows ----
export const grip = (file) =>
  html`<button
    class="grip"
    data-grip
    aria-label="Move: ${file.name}. Up and down arrows change the order."
    title="Drag to change the order"
  >
    ${icon('grip')}
  </button>`;

export function fileRow(data, file) {
  const index = data.files.indexOf(file);
  const isMany = data.files.length > 1;
  const notes = [
    peopleCount(file.count),
    file.canEdit ? tr`you can edit` : tr`view only`,
    isMany && file.count > 0 && !hasSharedPeople(data, index) && tr`no shared people`,
  ];
  return html`<li data-file="${file.id}">
    ${isMany && grip(file)}
    <div><b>${file.name}</b><small>${inOneLine(...notes)}</small></div>
    <span class="tools"
      >${file.issues.length > 0 && issuesButton(file)}${sheetLink(file, tr`Open the Google Sheet`)}${removeButton(file)}</span
    >
  </li>`;
}

/** A file that cannot be opened, mostly because the access to it was taken away. */
export const lostRow = (file) =>
  html`<li>
    <div><b>${file.name}</b><small>${file.reason}</small></div>
    <span class="tools">${sheetLink(file, tr`Open the Google Sheet`)}${removeButton(file)}</span>
  </li>`;
