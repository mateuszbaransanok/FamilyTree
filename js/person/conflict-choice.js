// What the files say about one field when they differ: a list to choose from. It goes with the field above it, and folds once the difference is settled.
import { tr } from '../i18n/i18n.js';
import { html } from '../ui/dom.js';

const optionRow = ({ attributes, content, note, link = '', isChosen = false }) =>
  html`<div class="option-row">
    <button type="button" class="answer" ${attributes} aria-pressed="${String(isChosen)}">
      <b>${content}</b><small>${note}</small></button
    >${link}
  </div>`;

/** The values to choose from, one under another: the value on the left, where it comes from on the right. */
export const choiceValues = (options) => html`<div class="values">${options.map(optionRow)}</div>`;

/**
 * `options`: [{ attributes, content, note, link, isChosen }]. `field`: whose list it is, `title`: for a list that stands on its own,
 * without a field above, `text`: what differs, when the values alone do not tell.
 */
export const conflictChoice = (label, options, { field = '', title = '', text = '' } = {}) =>
  html`<div
    class="answers ${title && 'alone'} ${options.some((option) => option.isChosen) && 'is-settled'}"
    role="group"
    aria-label="${tr`${label}: values from files`}"
    data-choice="${field}"
  >
    ${title && html`<b class="answers-title">${title}</b>`}
    <span class="answers-state">differs</span>
    <button type="button" class="again" data-again>Change the choice</button>
    ${text && html`<p>${text}</p>`} ${choiceValues(options)}
  </div>`;

/** A field together with the list for it, if there is one. */
export const withChoice = (field, choice) =>
  choice ? html`<div class="differs">${field}${choice}</div>` : field;
