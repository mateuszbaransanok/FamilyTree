// Surnames that change with the sex, and what a child's surname at birth most likely was.

const WITH_TWO_FORMS = /(s|c|dz)k[ia](?=$|[\s-])/g;

/** Kowalski → Kowalska and the other way round, also inside a double surname. The rest stays as it is. */
export function surnameFor(surname, sex) {
  const ending = { F: 'a', M: 'i' }[sex];
  return ending ? surname.replace(WITH_TWO_FORMS, `$1k${ending}`) : surname;
}

/** Of a child: always after the father, whose surname is not guessed from the mother. Empty when it is not known. */
export function surnameAfterFather(parents, sex) {
  const father = parents.find((p) => p.sex === 'M');
  const surname = father?.last_name || father?.birth_name || '';
  return sex === 'M' ? surname : surnameFor(surname, sex); // the son of Jan Laska is Laska too
}
