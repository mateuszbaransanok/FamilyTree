import { tr } from '../i18n/i18n.js';
import { sheetUrl } from '../sheet/tabs.js';
import { html } from '../ui/dom.js';
import { iconButton, iconLink } from '../ui/icon-button.js';
import { icon } from '../ui/icons.js';
import { inOneLine } from '../lib/text.js';

const PLURALS = new Intl.PluralRules('pl');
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

const hideButton = (file, isOnly) =>
  fileButton(
    'eye',
    isOnly
      ? tr`At least one file has to be visible`
      : tr`Hide. The file stays on the list, but it is not in the tree`,
    file,
    html`data-hide="${file.id}" ${isOnly && html`disabled`}`,
  );

const showButton = (file) =>
  fileButton('eyeOff', tr`Show in the tree again`, file, html`data-show="${file.id}"`);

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

function fileRow(data, file, isOnly) {
  const index = data.files.indexOf(file);
  const isInTree = index >= 0; // or it will be, once the window is closed
  const isMany = data.files.length > 1;
  const notes = [
    peopleCount(file.count),
    file.canEdit ? tr`you can edit` : tr`view only`,
    isMany && isInTree && file.count > 0 && !hasSharedPeople(data, index) && tr`no shared people`,
  ];
  return html`<li data-file="${file.id}">
    ${(isMany || data.hidden.length > 0) && grip(file)}
    <div><b>${file.name}</b><small>${inOneLine(...notes)}</small></div>
    <span class="tools"
      >${file.issues.length > 0 && issuesButton(file)}${sheetLink(file, tr`Open the Google Sheet`)}${hideButton(file, isOnly)}${removeButton(file)}</span
    >
  </li>`;
}

const hiddenRow = (file) =>
  html`<li class="hidden-file" data-file="${file.id}">
    ${grip(file)}
    <div><b>${file.name}</b><small>${peopleCount(file.count)} · ${tr`hidden`}</small></div>
    <span class="tools"
      >${sheetLink(file, tr`Open the Google Sheet`)}${showButton(file)}${removeButton(file)}</span
    >
  </li>`;

/** Visible and hidden files together, in the order of the list. `hidden`: IDs of those with the eye off. */
export function fileRows(data, ids, hidden) {
  const place = ({ id }) => ids.indexOf(id);
  const all = [...data.files, ...data.hidden].sort((a, b) => place(a) - place(b));
  const isOnly = all.filter(({ id }) => !hidden.has(id)).length === 1;
  return all.map((file) => (hidden.has(file.id) ? hiddenRow(file) : fileRow(data, file, isOnly)));
}

export const lostRow = (file) =>
  html`<li>
    <div><b>${file.name}</b><small>${file.reason}</small></div>
    <span class="tools"
      >${!file.invalid && html`<button class="btn small" data-join="${file.id}">Choose on Drive</button>`}${removeButton(file)}</span
    >
  </li>`;
