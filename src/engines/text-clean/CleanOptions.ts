/** How the quotes of a text are written. */
export type QuoteStyle = 'keep' | 'curly' | 'straight';
/** What is done to the line breaks inside the text. */
export type JoinMode = 'keep' | 'paragraphs' | 'all';
/** What is done to the blank lines. */
export type BlankLines = 'keep' | 'remove' | 'single';
/** The order of the lines. */
export type LineOrder = 'keep' | 'sort' | 'sort-descending' | 'reverse' | 'shuffle';

/** Everything a cleaning can do; each choice is independent of the others. */
export interface CleanOptions {
  /** Tags out (a line break for `<br>` and the end of a block), entities written as characters. */
  readonly stripHtml: boolean;
  readonly removeEmoji: boolean;
  /** Zero-width and control characters out, but not a joiner a script needs. */
  readonly removeInvisible: boolean;
  /** No-break and special spaces become plain spaces. */
  readonly plainSpaces: boolean;
  /** French typography: the no-break space before `; : ! ? »` and after `«` stays. */
  readonly keepFrenchSpaces: boolean;
  readonly quotes: QuoteStyle;
  /** `1.`, `2)`, `[3]`… at the start of the lines out, when most lines have one. */
  readonly removeLineNumbers: boolean;
  /** `•`, `-`, `*`… at the start of the lines out. */
  readonly removeBullets: boolean;
  /** `exam-` at the end of a line and `ple` at the start of the next: `example`. */
  readonly rejoinHyphenated: boolean;
  readonly join: JoinMode;
  readonly trimStarts: boolean;
  readonly trimEnds: boolean;
  /** A run of spaces or tabs inside a line becomes one space; the indentation stays. */
  readonly collapseSpaces: boolean;
  readonly blankLines: BlankLines;
  readonly removeDuplicateLines: boolean;
  readonly ignoreCaseInDuplicates: boolean;
  readonly order: LineOrder;
  /** Language of the sort: the order of the letters changes from one language to another. */
  readonly locale: string;
  readonly addLineNumbers: boolean;
}

export const NO_CLEANING: CleanOptions = {
  stripHtml: false,
  removeEmoji: false,
  removeInvisible: false,
  plainSpaces: false,
  keepFrenchSpaces: false,
  quotes: 'keep',
  removeLineNumbers: false,
  removeBullets: false,
  rejoinHyphenated: false,
  join: 'keep',
  trimStarts: false,
  trimEnds: false,
  collapseSpaces: false,
  blankLines: 'keep',
  removeDuplicateLines: false,
  ignoreCaseInDuplicates: false,
  order: 'keep',
  locale: 'en',
  addLineNumbers: false,
};

/** The steps, in the order they are applied (and listed). */
export const STEPS = [
  'strip-html',
  'remove-emoji',
  'remove-invisible',
  'plain-spaces',
  'quotes',
  'remove-line-numbers',
  'remove-bullets',
  'rejoin-hyphenated',
  'join-lines',
  'trim-starts',
  'trim-ends',
  'collapse-spaces',
  'blank-lines',
  'remove-duplicates',
  'order',
  'add-line-numbers',
] as const;
export type StepId = (typeof STEPS)[number];

/** What a step changed: how many tags, characters, line breaks or lines, by its nature. */
export interface StepResult {
  readonly step: StepId;
  readonly count: number;
}

export interface CleanOutcome {
  readonly text: string;
  /** The steps asked for, in their order, also those that changed nothing. */
  readonly steps: readonly StepResult[];
}
