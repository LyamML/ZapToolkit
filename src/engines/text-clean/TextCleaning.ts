import { CryptoRandomSource } from '../random/CryptoRandomSource';
import type { RandomSource } from '../random/RandomSource';
import { UniformPicker } from '../random/UniformPicker';
import type { CleanOptions, CleanOutcome, StepId, StepResult } from './CleanOptions';
import {
  plainSpaces,
  quotes,
  removeEmoji,
  removeInvisible,
  stripHtml,
  type TextStep,
} from './characterSteps';
import {
  addLineNumbers,
  blankLines,
  collapseSpaces,
  joinLines,
  rejoinHyphenated,
  removeBullets,
  removeDuplicates,
  removeLineNumbers,
  reorder,
  trimEnds,
  trimStarts,
  type LineStep,
} from './lineSteps';

/** The lines of a text, and how they were ended, so that the text can be put back together. */
class Lines {
  readonly lines: string[];
  readonly ending: string;
  readonly finalBreak: boolean;

  constructor(text: string) {
    this.ending = text.includes('\r\n')
      ? '\r\n'
      : text.includes('\n')
        ? '\n'
        : text.includes('\r')
          ? '\r'
          : '\n';
    const lines = text === '' ? [] : text.split(/\r\n|\r|\n/);
    this.finalBreak = lines.at(-1) === '' && lines.length > 1;
    if (this.finalBreak) lines.pop();
    this.lines = lines;
  }

  toText(lines: readonly string[], finalBreak: boolean): string {
    return lines.join(this.ending) + (finalBreak && lines.length > 0 ? this.ending : '');
  }
}

/**
 * Cleans a text with the steps asked for, always in the same order (see `STEPS`): what comes
 * out of a step is what the next one reads. Each step is pure and goes through the text in one
 * pass, so a megabyte takes a moment. The shuffle draws from Web Crypto unless told otherwise.
 */
export class TextCleaning {
  readonly #picker: UniformPicker;

  constructor(random: RandomSource = CryptoRandomSource.fromGlobal()) {
    this.#picker = new UniformPicker(random);
  }

  clean(text: string, options: CleanOptions): CleanOutcome {
    const steps: StepResult[] = [];
    const characters = this.#characterSteps(text, options, steps);
    const stepsOnText = steps.length;
    const source = new Lines(characters);
    const kept = this.#lineSteps(source, options, steps);
    // A text no line step touched is not cut into lines and put back: its line ends stay.
    return { text: steps.length === stepsOnText ? characters : kept, steps };
  }

  #characterSteps(text: string, options: CleanOptions, steps: StepResult[]): string {
    let current = text;
    const change = (step: StepId, run: (text: string) => TextStep): void => {
      const result = run(current);
      current = result.text;
      steps.push({ step, count: result.count });
    };
    if (options.stripHtml) change('strip-html', stripHtml);
    if (options.removeEmoji) change('remove-emoji', removeEmoji);
    if (options.removeInvisible) change('remove-invisible', removeInvisible);
    if (options.plainSpaces) {
      change('plain-spaces', (found) => plainSpaces(found, options.keepFrenchSpaces));
    }
    if (options.quotes !== 'keep') {
      const style = options.quotes;
      change('quotes', (found) => quotes(found, style));
    }
    return current;
  }

  #lineSteps(source: Lines, options: CleanOptions, steps: StepResult[]): string {
    let lines = source.lines;
    let finalBreak = source.finalBreak;
    const apply = (step: StepId, run: (lines: string[]) => LineStep): void => {
      const result = run(lines);
      lines = result.lines;
      steps.push({ step, count: result.count });
    };
    if (options.removeLineNumbers) apply('remove-line-numbers', removeLineNumbers);
    if (options.removeBullets) apply('remove-bullets', removeBullets);
    if (options.rejoinHyphenated) apply('rejoin-hyphenated', rejoinHyphenated);
    if (options.join !== 'keep') {
      const mode = options.join;
      apply('join-lines', (found) => joinLines(found, mode));
      if (mode === 'all') finalBreak = false;
    }
    if (options.trimStarts) apply('trim-starts', trimStarts);
    if (options.trimEnds) apply('trim-ends', trimEnds);
    if (options.collapseSpaces) apply('collapse-spaces', collapseSpaces);
    if (options.blankLines !== 'keep') {
      const mode = options.blankLines;
      apply('blank-lines', (found) => blankLines(found, mode));
    }
    if (options.removeDuplicateLines) {
      apply('remove-duplicates', (found) =>
        removeDuplicates(found, options.ignoreCaseInDuplicates),
      );
    }
    if (options.order !== 'keep') {
      const order = options.order;
      apply('order', (found) => reorder(found, order, options.locale, this.#picker));
    }
    if (options.addLineNumbers) apply('add-line-numbers', addLineNumbers);
    return source.toText(lines, finalBreak);
  }
}
