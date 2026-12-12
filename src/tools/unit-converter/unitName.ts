/** First words that keep their capital inside a sentence: proper adjectives and acronyms. */
const PROPER = new Set(['British']);

/**
 * A unit name inside a sentence (« Valeur en mile », « Convertir en pied ») : the capital of
 * the list goes, unless the first word is an acronym or a proper word (CSS, PostScript, BTU).
 */
export function inSentence(name: string): string {
  const [first = ''] = name.split(' ');
  if (PROPER.has(first) || first.slice(1) !== first.slice(1).toLowerCase()) return name;
  return name.charAt(0).toLowerCase() + name.slice(1);
}
