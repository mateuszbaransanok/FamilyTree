import { tr } from '../i18n/i18n.js';

const PARAM = 'tree';

export const treePath = (ids) => `?${PARAM}=${ids.map(encodeURIComponent).join(',')}`;
export const treeLink = (ids) => `${location.origin}${location.pathname}${treePath(ids)}`;
export const invitation = (ids) => tr`You are invited to our family tree. Open it here: ${treeLink(ids)}`;
export const idsFromLink = () =>
  (new URLSearchParams(location.search).get(PARAM) || '').split(',').filter(Boolean);
