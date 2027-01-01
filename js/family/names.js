import { tr } from '../i18n/i18n.js';
import { yearOf } from './dates.js';

const UNKNOWN = { M: tr`Unknown|male`, F: tr`Unknown|female` };

/** Empty when neither is known. */
export const knownName = (p) => [p.first_name, p.last_name].filter(Boolean).join(' ');
/** Of someone without a name: the birth surname, or that they are unknown. */
export const fullName = (p) =>
  knownName(p) || (p.birth_name ? tr`born ${p.birth_name}` : UNKNOWN[p.sex] || tr`Unknown person`);
export const byName = (a, b) => fullName(a).localeCompare(fullName(b), 'pl');
export const isDead = (p) => !!(p.deceased || p.death_date);

export function lifespan(p) {
  const born = yearOf(p.birth_date);
  const died = yearOf(p.death_date);
  if (!p.deceased && !died) return born ? tr`b. ${born}` : '';
  if (!born) return died ? tr`d. ${died}` : tr`deceased`;
  return `${born}–${died || '?'}`;
}

export const nameWithYears = (p) => {
  const years = lifespan(p);
  return years ? `${fullName(p)} (${years})` : fullName(p);
};
