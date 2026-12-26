import { tr } from '../i18n/i18n.js';
import { yearOf } from './dates.js';

export const fullName = (p) => [p.first_name, p.last_name].filter(Boolean).join(' ');
export const byName = (a, b) => fullName(a).localeCompare(fullName(b), 'pl');
export const isDead = (p) => !!(p.deceased || p.death_date);

export function lifespan(p) {
  const born = yearOf(p.birth_date);
  const died = yearOf(p.death_date);
  if (!p.deceased && !died) return born ? tr`b. ${born}` : '';
  return born || died ? `${born || '?'}–${died || '?'}` : tr`deceased`;
}

export const nameWithYears = (p) => {
  const years = lifespan(p);
  return years ? `${fullName(p)} (${years})` : fullName(p);
};
