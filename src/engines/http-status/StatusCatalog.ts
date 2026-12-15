import { classOf, type Bilingual, type HttpStatus, type StatusClass } from './HttpStatus';

export interface StatusFilter {
  readonly cls?: StatusClass;
}

/** What a word found in a field is worth, best first. */
const SCORE = { code: 100, codePrefix: 60, phrase: 40, phrasePrefix: 30, keyword: 20, text: 5 };

/** Lower case, no accent: « Redirection » and « redirection » are one word. */
function fold(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

function wordsOf(text: string): string[] {
  return fold(text)
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word !== '');
}

interface Indexed {
  readonly status: HttpStatus;
  readonly phrase: readonly string[];
  readonly keywords: readonly string[];
  readonly text: readonly string[];
}

function bestOf(token: string, entry: Indexed): number {
  const { code } = entry.status;
  let best = 0;
  if (/^\d+$/.test(token)) {
    if (String(code) === token) best = SCORE.code;
    else if (String(code).startsWith(token)) best = SCORE.codePrefix;
  }
  const consider = (words: readonly string[], exact: number, prefix: number): void => {
    for (const word of words) {
      if (word === token) best = Math.max(best, exact);
      else if (word.startsWith(token)) best = Math.max(best, prefix);
    }
  };
  consider(entry.phrase, SCORE.phrase, SCORE.phrasePrefix);
  consider(entry.keywords, SCORE.keyword, SCORE.keyword);
  consider(entry.text, SCORE.text, SCORE.text);
  return best;
}

const unofficialRank = (status: HttpStatus): number => (status.kind === 'unofficial' ? 1 : 0);

function checkTranslations(code: number, field: string, value: Bilingual): void {
  for (const language of ['en', 'fr'] as const) {
    if (value[language].trim() === '') {
      throw new Error(`Status ${String(code)}: ${field} is empty in ${language}`);
    }
  }
}

/** The HTTP status codes of the reference, checked on creation, and their search. */
export class StatusCatalog {
  readonly all: readonly HttpStatus[];
  readonly #byCode = new Map<number, Indexed>();

  constructor(statuses: readonly HttpStatus[]) {
    for (const status of statuses) {
      if (!Number.isInteger(status.code) || status.code < 100 || status.code > 599) {
        throw new RangeError(`Status ${String(status.code)} is out of range 100-599`);
      }
      if (this.#byCode.has(status.code)) {
        throw new Error(`Duplicate status ${String(status.code)}`);
      }
      checkTranslations(status.code, 'summary', status.summary);
      checkTranslations(status.code, 'whenToUse', status.whenToUse);
      this.#byCode.set(status.code, {
        status,
        phrase: wordsOf(status.phrase),
        keywords: [...status.keywords.en, ...status.keywords.fr].flatMap(wordsOf),
        text: [
          status.summary.en,
          status.summary.fr,
          status.whenToUse.en,
          status.whenToUse.fr,
        ].flatMap(wordsOf),
      });
    }
    for (const { status } of this.#byCode.values()) {
      for (const code of status.related) {
        if (!this.#byCode.has(code)) {
          throw new Error(
            `Status ${String(status.code)} is related to ${String(code)}, which is unknown`,
          );
        }
      }
    }
    this.all = [...statuses].sort((a, b) => a.code - b.code);
  }

  get(code: number): HttpStatus | undefined {
    return this.#byCode.get(code)?.status;
  }

  /**
   * The statuses matching every word of the query, best first (then by code). A code, the
   * start of one ("40") or a class ("4xx") are understood; words are looked up in the phrase,
   * the keywords and the explanations, in both languages. An empty query lists everything.
   */
  search(query: string, filter: StatusFilter = {}): HttpStatus[] {
    const tokens = wordsOf(query);
    const classToken = /^([1-5])xx$/.exec(tokens.length === 1 ? (tokens[0] ?? '') : '');
    const cls = classToken?.[1] === undefined ? filter.cls : (Number(classToken[1]) as StatusClass);
    const words = classToken === null ? tokens : [];
    // Among equal word matches the registered codes come first; digits keep the code order.
    const byWords = words.some((word) => !/^\d+$/.test(word));
    const ranked: { status: HttpStatus; score: number }[] = [];
    for (const entry of this.#byCode.values()) {
      if (cls !== undefined && classOf(entry.status.code) !== cls) continue;
      let score = 0;
      let matches = true;
      for (const token of words) {
        const best = bestOf(token, entry);
        if (best === 0) {
          matches = false;
          break;
        }
        score += best;
      }
      if (matches) ranked.push({ status: entry.status, score });
    }
    return ranked
      .sort(
        (a, b) =>
          b.score - a.score ||
          (byWords ? unofficialRank(a.status) - unofficialRank(b.status) : 0) ||
          a.status.code - b.status.code,
      )
      .map((hit) => hit.status);
  }
}
