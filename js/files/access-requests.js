// People asking for access to a file: a part of the sharing dialog.
import { answerRequest, listRequests } from '../google/sharing.js';
import { tr } from '../i18n/i18n.js';
import { $, html, onButtons, put } from '../ui/dom.js';
import { busy, toast } from '../ui/feedback.js';
import { selectOptions } from '../ui/form.js';
import { ROLE_OPTIONS } from './roles.js';

const requestRow = ({ id, email, role, message }) =>
  html`<li data-request="${id}">
    <div><b>${email}</b>${message && html`<small>${message}</small>`}</div>
    <label
      ><select aria-label="Access for ${email}">
        ${selectOptions(ROLE_OPTIONS, role)}
      </select></label
    >
    <span class="tools">
      <button class="btn small quiet" data-deny="${id}">Decline</button>
      <button class="btn small primary" data-accept="${id}">Accept</button>
    </span>
  </li>`;

/** Fills `el`. `onAccepted` refreshes the list of people with access. */
export async function showRequests(el, drive, file, onAccepted) {
  const draw = async () => {
    // Sharing has to work even when Google does not give the requests.
    const requests = await listRequests(drive, file.id).catch((error) => {
      console.warn(error);
      return [];
    });
    put(
      el,
      requests.length > 0 &&
        html`<h3>Asking for access</h3>
          <ul class="list requests">
            ${requests.map(requestRow)}
          </ul>`,
    );
  };
  onButtons(el, {
    accept: (id, button) =>
      busy(button, async () => {
        const { value } = $('select', button.closest('li'));
        await answerRequest(drive, file.id, id, value);
        toast(tr`Access given.`);
        await Promise.all([draw(), onAccepted()]);
      }),
    deny: (id, button) =>
      busy(button, async () => {
        await answerRequest(drive, file.id, id, '');
        toast(tr`Request declined.`);
        await draw();
      }),
  });
  await draw();
}
