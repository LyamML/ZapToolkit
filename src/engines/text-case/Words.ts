/** What a character is for the purpose of cutting words. */
type Kind = 'upper' | 'lower' | 'digit' | 'other';

function kindOf(character: string): Kind {
  if (/\p{Lu}|\p{Lt}/u.test(character)) return 'upper';
  // Marks stay with their letter; letters without case (CJK, Hebrew…) never start a new word.
  if (/[\p{L}\p{M}]/u.test(character)) return 'lower';
  if (/\p{N}/u.test(character)) return 'digit';
  return 'other';
}

/**
 * Cuts a text into the words an identifier is made of, in the case they were written:
 * a separator (anything but a letter or a digit) ends a word, and so does a hump
 * (`helloWorld`), or the end of an acronym (`XMLHttp` → `XML`, `Http`). Digits stay with the
 * letters before them (`base64`, `utf8`), and a capital after them starts a word.
 */
export function splitWords(text: string): string[] {
  const characters = Array.from(text.normalize('NFC'));
  const kinds = characters.map(kindOf);
  const words: string[] = [];
  let word = '';
  characters.forEach((character, index) => {
    const kind = kinds[index];
    if (kind === 'other') {
      if (word !== '') words.push(word);
      word = '';
      return;
    }
    const before = kinds[index - 1];
    const after = kinds[index + 1];
    const hump = kind === 'upper' && (before === 'lower' || before === 'digit');
    const acronymEnd = kind === 'upper' && before === 'upper' && after === 'lower';
    if (word !== '' && (hump || acronymEnd)) {
      words.push(word);
      word = '';
    }
    word += character;
  });
  if (word !== '') words.push(word);
  return words;
}
