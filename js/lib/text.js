export const clean = (value) => String(value ?? '').trim();
export const lower = (value) => clean(value).toLowerCase();

export const fold = (value) =>
  lower(value)
    .replace(/ł/g, 'l')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\s-]+/g, ' ')
    .trim();

/** Short notes in one line, without the empty ones. */
export const inOneLine = (...parts) => parts.filter(Boolean).join(' · ');
/** The names of files, e.g. on a list of where something is. */
export const namesOfFiles = (files) => files.map(({ name }) => name).join(', ');

export const shorten = (text, max = 90) => (text.length > max ? `${text.slice(0, max)}…` : text);

const MAX_EMAIL = 254;
/** The length goes first: on a very long text from a sheet the pattern alone would freeze the page. */
export const isEmail = (text) => text.length <= MAX_EMAIL && /^[^\s@]+@[^\s@?&=]+\.[^\s@?&=]+$/.test(text);

const NOT_IN_EMAIL = /[^a-z0-9.!#$%&'*+/=?^_`{|}~@-]/gi;
const NOT_IN_EMAILS = /[^a-z0-9.!#$%&'*+/=?^_`{|}~@\s,;-]/gi;

/** Only the characters an address may have. `isMany`: several addresses, so also what separates them. */
export const emailText = (text, isMany = false) => text.replace(isMany ? NOT_IN_EMAILS : NOT_IN_EMAIL, '');

/** Most people have an address in Gmail, so its ending may be left out: ola → ola@gmail.com. */
export function fullEmail(text) {
  const email = clean(text);
  return !email || /[@\s]/.test(email) ? email : `${email}@gmail.com`;
}

/** Encoded, so that an address from a sheet cannot add recipients or a text to the message. */
export const mailUrl = (email) => `mailto:${email.split('@').map(encodeURIComponent).join('@')}`;

export function matcher(query) {
  const words = fold(query).split(' ').filter(Boolean);
  return (text) => {
    const folded = fold(text);
    return words.every((word) => folded.includes(word));
  };
}
