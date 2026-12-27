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

const shareButton = (file) =>
  html`<button class="pill round plain" data-share="${file.id}" ${tip(tr`Share`, file)}>
    ${icon('people')}
  </button>`;

const unlockButton = (file) =>
  html`<button class="pill round plain" data-unlock="${file.id}" ${tip(tr`Turn on editing`, file)}>
    ${icon('edit')}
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
const grip = (file, index) =>
  html`<button
    class="grip"
    data-grip
    aria-label="Move: ${file.name}. Up and down arrows change the order."
    title="Drag to change the order"
  >
    ${icon('grip')}<b>${index + 1}</b>
  </button>`;

export function fileRow(data, file, index) {
  const isMany = data.files.length > 1;
  const about = [
    peopleCount(file.count),
    file.canEdit ? tr`you can edit` : tr`view only`,
    isMany && file.count > 0 && !hasSharedPeople(data, index) && tr`no shared people`,
  ];
  return html`<li data-file="${file.id}">
    ${isMany && grip(file, index)}
    <div><b>${file.name}</b><small>${about.filter(Boolean).join(' · ')}</small></div>
    <span class="tools"
      >${file.issues.length > 0 && issuesButton(file)}${isMany && file.canEdit && copyButton(data, file, index)}${file.isPublic && unlockButton(file)}${file.canShare && shareButton(file)}${sheetLink(file, tr`Open the Google Sheet`)}${closeButton(file)}</span
    >
  </li>`;
}

export const lostRow = (file) =>
  html`<li>
    <div><b>${file.name}</b><small>${file.reason}</small></div>
    <span class="tools"
      >${!file.invalid && html`<button class="btn small quiet" data-ask="${file.id}">Ask for access</button><button class="btn small" data-join="${file.id}">Choose on Drive</button>`}${closeButton(file)}</span
    >
  </li>`;
