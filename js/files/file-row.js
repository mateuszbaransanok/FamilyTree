import { tr } from '../i18n/i18n.js';
import { sheetUrl } from '../sheet/tabs.js';
import { html } from '../ui/dom.js';
import { icon } from '../ui/icons.js';

const PLURALS = new Intl.PluralRules('pl');
const PEOPLE_WORDS = {
  one: tr`person`,
  few: tr`people`,
  many: tr`people|five or more`,
  other: tr`people|five or more`,
};
export const peopleCount = (n) => `${n} ${PEOPLE_WORDS[PLURALS.select(n)]}`;

/** People from the other files who are not in this one yet. */
export const peopleOutside = (data, index) => data.people.filter((p) => !p.sources.includes(index));

const hasSharedPeople = (data, index) =>
  data.people.some((p) => p.sources.length > 1 && p.sources.includes(index));

// ---- Icon-only buttons ----
const tip = (text, file) => html`title="${text}" aria-label="${text}: ${file.name}"`;

export const sheetLink = (file, label) =>
  html`<a
    class="pill round plain"
    href="${sheetUrl(file.id)}"
    target="_blank"
    rel="noopener"
    ${tip(label, file)}
    >${icon('table')}</a
  >`;

const closeButton = (file) =>
  html`<button
    class="pill round plain"
    data-off="${file.id}"
    ${tip(tr`Remove from the list. The file stays on Drive`, file)}
  >
    ${icon('close')}
  </button>`;

const issuesButton = (file) =>
  html`<button
    class="pill round plain"
    data-issues="${file.id}"
    ${tip(tr`Sheet entries to fix (${file.issues.length})`, file)}
  >
    ${icon('warn')}
  </button>`;

function hideButton(file, isOnly) {
  const label = isOnly
    ? tr`At least one file has to be visible`
    : tr`Hide. The file stays on the list, but it is not in the tree`;
  return html`<button
    class="pill round plain"
    data-hide="${file.id}"
    ${isOnly && html`disabled`}
    ${tip(label, file)}
  >
    ${icon('eye')}
  </button>`;
}

const showButton = (file) =>
  html`<button class="pill round plain" data-show="${file.id}" ${tip(tr`Show in the tree again`, file)}>
    ${icon('eyeOff')}
  </button>`;

function copyButton(data, file, index) {
  const canCopy = peopleOutside(data, index).length > 0;
  const label = canCopy
    ? tr`Copy people here from other files`
    : tr`Everyone from the other files is already here`;
  return html`<button
    class="pill round plain"
    data-copy="${file.id}"
    ${!canCopy && html`disabled`}
    ${tip(label, file)}
  >
    ${icon('plus')}
  </button>`;
}

// ---- Rows ----
const grip = (file) =>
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
  const about = [
    peopleCount(file.count),
    file.canEdit ? tr`you can edit` : tr`view only`,
    isMany && isInTree && file.count > 0 && !hasSharedPeople(data, index) && tr`no shared people`,
  ];
  return html`<li data-file="${file.id}">
    ${(isMany || data.hidden.length > 0) && grip(file)}
    <div><b>${file.name}</b><small>${about.filter(Boolean).join(' · ')}</small></div>
    <span class="tools"
      >${file.issues.length > 0 && issuesButton(file)}${isMany && isInTree && file.canEdit && copyButton(data, file, index)}${sheetLink(file, tr`Open the Google Sheet`)}${hideButton(file, isOnly)}${closeButton(file)}</span
    >
  </li>`;
}

const hiddenRow = (file) =>
  html`<li class="hidden-file" data-file="${file.id}">
    ${grip(file)}
    <div><b>${file.name}</b><small>${peopleCount(file.count)} · ${tr`hidden`}</small></div>
    <span class="tools"
      >${sheetLink(file, tr`Open the Google Sheet`)}${showButton(file)}${closeButton(file)}</span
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
      >${!file.invalid && html`<button class="btn small" data-join="${file.id}">Choose on Drive</button>`}${closeButton(file)}</span
    >
  </li>`;
