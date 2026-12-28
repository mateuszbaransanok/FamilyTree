import { tr } from '../i18n/i18n.js';

export const ROLE_OPTIONS = [
  ['writer', tr`View and edit`],
  ['reader', tr`View only`],
];
/** Next to a file of one person. */
export const ACCESS_OPTIONS = [...ROLE_OPTIONS, ['', tr`No access`]];
/** In the middle of a sentence. */
export const roleName = (role) => Object.fromEntries(ROLE_OPTIONS)[role].toLowerCase();
