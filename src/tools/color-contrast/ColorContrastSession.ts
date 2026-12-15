import { Color } from '../../engines/color/Color';
import {
  ContrastCheck,
  type Side,
  type Suggestion,
  type SuggestionLevel,
} from '../../engines/color/ContrastCheck';
import type { Store } from '../../ui/store';

export const SIDES = ['text', 'background'] as const satisfies readonly Side[];
export const SUGGESTION_LEVELS = ['aa', 'aaa'] as const satisfies readonly SuggestionLevel[];

/** What is typed for one colour, and the colour it reads as (none when it is not one). */
export interface ColorField {
  readonly input: string;
  readonly color: Color | undefined;
}

/** The nearest passing colour of each side, for each level. */
export type Suggestions = Readonly<Record<Side, Readonly<Record<SuggestionLevel, Suggestion>>>>;

export interface ColorContrastState {
  readonly text: ColorField;
  readonly background: ColorField;
  /** The pair measured; none until both colours are readable. */
  readonly check: ContrastCheck | undefined;
  /** Only when the pair does not reach AAA for normal text. */
  readonly suggestions: Suggestions | undefined;
}

/** The pair the tool opens on: AA for normal text, not yet AAA, so the suggestions show. */
const START = { text: '#6b7280', background: '#ffffff' } as const;

function fieldOf(input: string): ColorField {
  return { input, color: Color.parse(input) };
}

function suggestionsOf(check: ContrastCheck): Suggestions {
  const of = (side: Side): Record<SuggestionLevel, Suggestion> => ({
    aa: check.suggest(side, 'aa'),
    aaa: check.suggest(side, 'aaa'),
  });
  return { text: of('text'), background: of('background') };
}

/**
 * The color contrast tool: a text colour and a background colour, typed or picked, measured as
 * they change. The two colours are all there is to it: no file, nothing to keep.
 */
export class ColorContrastSession implements Store<ColorContrastState> {
  #state: ColorContrastState;
  readonly #listeners = new Set<() => void>();

  constructor(start: { readonly text: string; readonly background: string } = START) {
    this.#state = this.#measured(fieldOf(start.text), fieldOf(start.background));
  }

  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }

  getState(): ColorContrastState {
    return this.#state;
  }

  setColor(side: Side, input: string): void {
    const { text, background } = this.#state;
    this.#set(
      side === 'text'
        ? this.#measured(fieldOf(input), background)
        : this.#measured(text, fieldOf(input)),
    );
  }

  /** Puts a suggested colour in place of the one typed. */
  useColor(side: Side, color: Color): void {
    this.setColor(side, color.toHex());
  }

  swap(): void {
    const { text, background } = this.#state;
    this.#set(this.#measured(background, text));
  }

  #measured(text: ColorField, background: ColorField): ColorContrastState {
    if (text.color === undefined || background.color === undefined) {
      return { text, background, check: undefined, suggestions: undefined };
    }
    const check = new ContrastCheck(text.color, background.color);
    const suggestions = suggestionsOf(check);
    // Nothing to fix once the text reaches AAA: the background then does too.
    return {
      text,
      background,
      check,
      suggestions: suggestions.text.aaa.status === 'met' ? undefined : suggestions,
    };
  }

  #set(state: ColorContrastState): void {
    this.#state = state;
    for (const listener of this.#listeners) listener();
  }
}
