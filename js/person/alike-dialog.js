// The question on leaving a card that has just become similar to others in the tree: is it one of them?
import { tr } from '../i18n/i18n.js';
import { dialog } from '../ui/dialog.js';
import { $, $$, html } from '../ui/dom.js';
import { alikeTitle, choiceOfAlike } from './alike-note.js';

/** Resolves to { linkTo } with the ID of the one chosen, { isApart: true } when they are other people, or {} on the way back to the card. */
export const askIfSame = (app, people) =>
  new Promise((resolve) => {
    let answer = {};
    const el = dialog(
      html`<h2>${alikeTitle(people)}</h2>
        <p>
          ${
            people.length > 1
              ? tr`If one of them is the same person, click them to link. You will then choose the data that both will have.`
              : tr`If this is the same person, click them to link. You will then choose the data that both will have.`
          }
        </p>
        ${choiceOfAlike(app, people)}
        <div class="actions">
          <button class="btn" data-close>Back to editing</button>
          <button class="btn primary" data-apart>Do not link</button>
        </div>`,
    );
    const choose = (chosen) => {
      answer = chosen;
      el.close();
    };
    $$('[data-link]', el).forEach((button) => {
      button.onclick = () => choose({ linkTo: button.dataset.link });
    });
    $('[data-apart]', el).onclick = () => choose({ isApart: true });
    el.addEventListener('close', () => resolve(answer));
  });
