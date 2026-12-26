import { lang } from './i18n.js';

const GENITIVE = {
  mąż: 'męża',
  żona: 'żony',
  małżonek: 'małżonka',
  partner: 'partnera',
  partnerka: 'partnerki',
  ojciec: 'ojca',
  matka: 'matki',
  rodzic: 'rodzica',
  ojczym: 'ojczyma',
  macocha: 'macochy',
  syn: 'syna',
  córka: 'córki',
  dziecko: 'dziecka',
  wychowanek: 'wychowanka',
  wychowanka: 'wychowanki',
  pasierb: 'pasierba',
  pasierbica: 'pasierbicy',
  wnuk: 'wnuka',
  wnuczka: 'wnuczki',
  wnuczę: 'wnuczęcia',
  dziadek: 'dziadka',
  babcia: 'babci',
  przodek: 'przodka',
  brat: 'brata',
  siostra: 'siostry',
  rodzeństwo: 'rodzeństwa',
  wujek: 'wujka',
  ciocia: 'cioci',
  kuzyn: 'kuzyna',
  kuzynka: 'kuzynki',
  bratanek: 'bratanka',
  bratanica: 'bratanicy',
  siostrzeniec: 'siostrzeńca',
  siostrzenica: 'siostrzenicy',
  zięć: 'zięcia',
  synowa: 'synowej',
  bratowa: 'bratowej',
  szwagier: 'szwagra',
  szwagierka: 'szwagierki',
  teść: 'teścia',
  teściowa: 'teściowej',
};

const inflectAdjective = (word) =>
  word
    .replace(/ni$/, 'niego')
    .replace(/nia$/, 'niej')
    .replace(/y$/, 'ego')
    .replace(/([^i])a$/, '$1ej');

const inflect = (word) => {
  const [, prefix, core] = /^((?:pra)*)(.+)$/.exec(word);
  if (GENITIVE[core]) return prefix + GENITIVE[core];
  const isAdjective = /^(adopcyjn|zastępcz|przyrodn|cioteczn|był)(y|i|a)$/.test(word);
  return isAdjective ? inflectAdjective(word) : word;
};

/** "wife" and "brother" give "brother’s wife", and in Polish "żona brata". */
export const kinOf = (word, whose) =>
  lang === 'pl' ? `${word} ${whose.split(' ').map(inflect).join(' ')}` : `${whose}’s ${word}`;
