import type { TextLanguage } from './Language';

const ENGLISH =
  'a about after again all also am an and any are as at be because been before being but by ' +
  'can could did do does doing down for from had has have having he her here hers him his how ' +
  'i if in into is it its just me more most my no nor not of off on once only or other our ' +
  'out over own same she should so some such than that the their them then there these they ' +
  'this those through to too under until up us very was we were what when where which while ' +
  'who whom why will with would you your yours';

/** French words as they are counted: without the elision, "l'" and "qu'" being off. */
const FRENCH =
  'a à afin ai aie ait alors après as au aucun aussi autre aux avait avec avoir bien c ça ce ' +
  'cela ces cet cette ceux chaque comme dans de des donc dont du elle elles en encore es est et ' +
  'été étaient était été être eu eux fait faire il ils je la le les leur leurs lui ma mais me ' +
  'même mes moi mon ne ni nos notre nous on ont ou où par pas peu plus pour puis qu que quel ' +
  'quelle qui sa sans se ses si son sont sous sur ta te tes toi ton tous tout toute toutes tu un ' +
  'une vos votre vous y';

const LISTS: Record<TextLanguage, ReadonlySet<string>> = {
  en: new Set(ENGLISH.split(' ')),
  fr: new Set(FRENCH.split(' ')),
};

/** Whether a word (as `WordToken.key` gives it) is one of the most common of the language. */
export function isStopWord(key: string, language: TextLanguage): boolean {
  return LISTS[language].has(key);
}
