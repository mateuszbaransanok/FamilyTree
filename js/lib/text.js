export const clean = (value) => String(value ?? '').trim();
export const lower = (value) => clean(value).toLowerCase();

export const fold = (value) =>
  lower(value)
    .replace(/ł/g, 'l')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\s-]+/g, ' ')
    .trim();

export const shorten = (text, max = 90) => (text.length > max ? `${text.slice(0, max)}…` : text);

export const isEmail = (text) => /^\S+@\S+\.\S+$/.test(text);

export function matcher(query) {
  const words = fold(query).split(' ').filter(Boolean);
  return (text) => {
    const folded = fold(text);
    return words.every((word) => folded.includes(word));
  };
}
