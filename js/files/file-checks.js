import { $$, html } from '../ui/dom.js';

/** A list of files to tick. `ticked`: IDs chosen at the start. */
export const fileChecks = (title, files, ticked = []) =>
  html`<fieldset class="box">
    <legend>${title}</legend>
    ${files.map(
      ({ id, name }) =>
        html`<label class="check"
          ><input type="checkbox" name="file" value="${id}" ${ticked.includes(id) && html`checked`} /><span
            >${name}</span
          ></label
        >`,
    )}
  </fieldset>`;

export const tickedIds = (form) => $$('[name=file]:checked', form).map((box) => box.value);
