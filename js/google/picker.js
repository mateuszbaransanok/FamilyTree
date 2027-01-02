import { lang, tr } from '../i18n/i18n.js';
import { SHEET_MIME } from './drive-api.js';
import { html } from '../ui/dom.js';
import { busy } from '../ui/feedback.js';
import { icon } from '../ui/icons.js';
import { loadScript } from './load-script.js';

export async function preparePicker() {
  await loadScript('https://apis.google.com/js/api.js');
  await new Promise((resolve) => gapi.load('picker', resolve));
}

/**
 * Google shows the picker on its own page inside ours, and there it needs Google's cookies. A phone browser gives them only for a
 * while after a tap on Google's page, and without them the picker says it cannot reach the account. A bar above it says who is
 * signed in, and a click on it lets the person choose the account again, a tap on Google's page, which opens the picker anew.
 */
const renewBar = (email, face) => {
  document.body.insertAdjacentHTML(
    'beforeend',
    String(
      html`<button class="toast picker-help" type="button" title="Sign in again">
        ${face || html`<span class="mono">${email[0].toUpperCase()}</span>`}
        <span><small>Signed in as</small><b>${email}</b></span>
        ${icon('refresh')}
      </button>`,
    ),
  );
  return document.body.lastElementChild;
};

/** The Google picker. Picking a file gives the site access to it. `renew` gives a new token for `email`. Returns a list of IDs, or null when cancelled. */
export async function pickSheets(config, { token, email, face }, only, renew) {
  await preparePicker();
  const { Action, DocsView, DocsViewMode, Feature, PickerBuilder } = google.picker;
  const sheets = () => new DocsView().setMimeTypes(SHEET_MIME).setMode(DocsViewMode.LIST);
  const views = () =>
    only.length
      ? [new DocsView().setFileIds(only.join(','))]
      : [
          sheets().setOwnedByMe(true),
          sheets()
            .setOwnedByMe(false)
            .setLabel(tr`Shared with me`),
          sheets()
            .setIncludeFolders(true)
            .setLabel(tr`Folders`),
        ];
  const bar = renewBar(email, face);
  let picker;
  const open = (withToken) => {
    const builder = new PickerBuilder()
      .setAppId(config.googleClientId.split('-')[0])
      .setDeveloperKey(config.googleApiKey)
      .setOAuthToken(withToken)
      .setLocale(lang)
      .setTitle(tr`Select tree files (one or more)`)
      .enableFeature(Feature.MULTISELECT_ENABLED);
    views().forEach((view) => builder.addView(view));
    return builder;
  };
  try {
    return await new Promise((resolve) => {
      const show = (withToken) => {
        picker = open(withToken)
          .setCallback(({ action, docs }) => {
            if (action === Action.PICKED) resolve(docs.map((doc) => doc.id));
            if (action === Action.CANCEL) resolve(null);
          })
          .build();
        picker.setVisible(true);
      };
      bar.addEventListener('click', () =>
        busy(bar, async () => {
          const fresh = await renew();
          picker.dispose();
          show(fresh);
        }),
      );
      show(token);
    });
  } finally {
    bar.remove();
    picker?.dispose();
  }
}
