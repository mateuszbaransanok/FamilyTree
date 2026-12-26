import { tr } from '../i18n/i18n.js';
import { loadFile } from '../lib/load-file.js';

export const loadScript = (src) =>
  loadFile('script', { src }).catch(() => {
    throw new Error(
      tr`Could not connect to Google. Check your internet connection or turn off script blocking for this site.`,
    );
  });
