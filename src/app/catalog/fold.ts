/** One character folded: lower case, without accents, a dash or an underscore read as a space. */
export function foldCharacter(character: string): string {
  return character
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[-_]/g, ' ');
}

/** Lower case, without accents, dashes read as spaces: "Éditeur" and "jpg-to-png" become searchable. */
export function fold(text: string): string {
  return foldCharacter(text).replace(/\s+/g, ' ').trim();
}

/** The words of a query, folded; none for a blank query. */
export function queryWords(query: string): string[] {
  return fold(query)
    .split(' ')
    .filter((word) => word !== '');
}
