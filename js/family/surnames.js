// Surnames that change with the sex, and what a child's surname at birth most likely was.

const WITH_TWO_FORMS = /(s|c|dz)k[ia](?=$|[\s-])/g;

/** Kowalski → Kowalska and the other way round, also inside a double surname. The rest stays as it is. */
export function surnameFor(surname, sex) {
  const ending = { F: 'a', M: 'i' }[sex];
  return ending ? surname.replace(WITH_TWO_FORMS, `$1k${ending}`) : surname;
}

/** After the father, or after the mother when the father or his surname is not known. Returns { surname, parent } or null. */
export function surnameAfter(parents, sex) {
  const [parent] = parents
    .filter((p) => p.last_name || p.birth_name)
    .sort((a, b) => (b.sex === 'M') - (a.sex === 'M'));
  if (!parent) return null;
  const surname = parent.last_name || parent.birth_name;
  return { surname: parent.sex === sex ? surname : surnameFor(surname, sex), parent }; // the son of Jan Laska is Laska too
}
