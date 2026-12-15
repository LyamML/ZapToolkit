import { useId } from 'react';

import { useLocale } from '../../app/i18n/LocaleContext';
import type { Color } from '../../engines/color/Color';
import type { Side, Suggestion, SuggestionLevel } from '../../engines/color/ContrastCheck';
import { Icon } from '../../ui/icons';
import { SIDES, SUGGESTION_LEVELS, type Suggestions } from './ColorContrastSession';
import { ratioText } from './format';
import { texts } from './texts';

interface SuggestionsCardProps {
  readonly suggestions: Suggestions;
  /** The hex of what was last copied, to show "Copied" on its button. */
  readonly copied: string | null;
  readonly onUse: (side: Side, color: Color) => void;
  readonly onCopy: (color: Color) => void;
}

/** The nearest colours that pass AA and AAA, by changing the text or the background. */
export function SuggestionsCard({
  suggestions,
  copied,
  onUse,
  onCopy,
}: SuggestionsCardProps): React.JSX.Element {
  const locale = useLocale();
  const t = texts[locale];
  const id = useId();

  function row(side: Side, level: SuggestionLevel, suggestion: Suggestion): React.JSX.Element {
    const name = t.suggestions.for(t.sides[side], t.suggestions.levels[level]);
    if (suggestion.status !== 'found') {
      return (
        <li key={level} className="cc-suggestion is-quiet">
          <strong>{name}</strong>
          <span>{suggestion.status === 'met' ? t.suggestions.met : t.suggestions.none}</span>
        </li>
      );
    }
    const hex = suggestion.color.toHex();
    return (
      <li key={level} className="cc-suggestion">
        <span
          className="cc-swatch"
          style={{ backgroundColor: suggestion.color.toRgb() }}
          aria-hidden="true"
        />
        <strong>{name}</strong>
        <code>{hex}</code>
        <small>{t.suggestions.after(ratioText(suggestion.shownRatio, locale))}</small>
        <span className="cc-suggestion-actions">
          <button
            type="button"
            className="btn btn-small"
            aria-label={`${t.suggestions.use} · ${name} · ${hex}`}
            onClick={() => {
              onUse(side, suggestion.color);
            }}
          >
            {t.suggestions.use}
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-small"
            aria-label={`${copied === hex ? t.suggestions.copied : t.suggestions.copy} · ${name} · ${hex}`}
            onClick={() => {
              onCopy(suggestion.color);
            }}
          >
            <Icon name={copied === hex ? 'check' : 'copy'} size={16} />
            {copied === hex ? t.suggestions.copied : t.suggestions.copy}
          </button>
        </span>
      </li>
    );
  }

  return (
    <section className="cc-card cc-suggestions" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>{t.suggestions.title}</h2>
      <p className="cc-note">{t.suggestions.intro}</p>
      {SIDES.map((side) => (
        <ul key={side} className="cc-suggestion-list" aria-label={t.sides[side]}>
          {SUGGESTION_LEVELS.map((level) => row(side, level, suggestions[side][level]))}
        </ul>
      ))}
    </section>
  );
}
