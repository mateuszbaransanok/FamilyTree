// Someone whose account is on no card points to themselves in the tree, and their address is written on that card.
import { fullName, isDead } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { commitAccount } from '../person/commit.js';
import { connectPicker, personPicker } from '../person/person-picker.js';
import { writeChanges } from '../person/save.js';
import { dialog } from '../ui/dialog.js';
import { $, focusWithMouse, html } from '../ui/dom.js';
import { busy, toast } from '../ui/feedback.js';
import { formEnd } from '../ui/form.js';

/** The living without an account, in files I may edit. */
export const whoCanBeMe = ({ data, access }) =>
  data.people.filter((p) => access.editable.has(p.id) && !isDead(p) && !access.accounts[p.id]);

/** Outside edit mode it is saved at once. While editing it joins the other changes. Returns false when it was not saved. */
async function linkMe(app, p) {
  const { store, access } = app;
  commitAccount(app, p, access.email);
  if (app.isEditing) toast(tr`Added to the changes. Choose “Save” to keep it.`, 'note');
  else {
    try {
      const result = await writeChanges(store);
      if (!result) {
        store.discardEdits();
        return false;
      }
      if (result.isDiscarded || result.skipped.size) {
        await app.reload(); // some files may have the address already
        return false;
      }
    } catch (error) {
      store.discardEdits();
      throw error;
    }
  }
  await app.reload();
  return true;
}

export function whoAmIDialog(app) {
  const { email } = app.access;
  const people = whoCanBeMe(app);
  if (!people.length) {
    toast(
      tr`No card has the account ${email} yet. Ask someone who can edit your card to enter this address in the basic details.`,
      'note',
    );
    return;
  }
  const el = dialog(
    html`<h2>Who are you in the tree?</h2>
      <form novalidate>
        <p class="muted">
          Your address <b>${email}</b> will be written on the chosen card. The tree will then start with your
          family, and one click will move it to you.
        </p>
        ${personPicker(html`Find yourself <help-tip>The list has the living people without an account whose data you can edit.</help-tip>`)}
        ${formEnd(tr`This is me`, { name: 'me', disabled: true, hasError: false })}
      </form>`,
    { className: 'wide' },
  );
  let chosen = null;
  const button = $('[data-me]', el);
  const input = connectPicker($('.picker', el), {
    ix: app.ix,
    people,
    onPick: (p) => {
      chosen = p;
      button.disabled = !p;
      button.title = p ? fullName(p) : '';
    },
  });
  $('form', el).onsubmit = (event) => {
    event.preventDefault();
    if (!chosen) return;
    busy(button, async () => {
      if (!(await linkMe(app, chosen))) return;
      el.close();
      app.showMe();
    });
  };
  focusWithMouse(input);
}
