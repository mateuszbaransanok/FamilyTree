import { tr } from '../i18n/i18n.js';

export const ROLE_NAMES = { owner: tr`owner`, writer: tr`can edit`, reader: tr`can view` };
export const ROLE_OPTIONS = [
  ['writer', tr`View and edit`],
  ['reader', tr`View only`],
];
