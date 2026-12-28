import { lang, tr } from '../i18n/i18n.js';
import { SHEET_MIME } from './drive-api.js';
import { loadScript } from './load-script.js';

export async function preparePicker() {
  await loadScript('https://apis.google.com/js/api.js');
  await new Promise((resolve) => gapi.load('picker', resolve));
}

/** The Google picker. Picking a file gives the site access to it. Returns a list of IDs, or null when cancelled. */
export async function pickSheets(config, token, only) {
  await preparePicker();
  const { Action, DocsView, DocsViewMode, Feature, PickerBuilder } = google.picker;
  const sheets = () => new DocsView().setMimeTypes(SHEET_MIME).setMode(DocsViewMode.LIST);
  const views = only.length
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
  return new Promise((resolve) => {
    const builder = new PickerBuilder()
      .setAppId(config.googleClientId.split('-')[0])
      .setDeveloperKey(config.googleApiKey)
      .setOAuthToken(token)
      .setLocale(lang)
      .setTitle(tr`Select tree files (one or more)`)
      .enableFeature(Feature.MULTISELECT_ENABLED)
      .setCallback(({ action, docs }) => {
        if (action === Action.PICKED) resolve(docs.map((doc) => doc.id));
        if (action === Action.CANCEL) resolve(null);
      });
    views.forEach((view) => builder.addView(view));
    builder.build().setVisible(true);
  });
}
