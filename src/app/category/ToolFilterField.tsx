import { useRef } from 'react';

import { Icon } from '../../ui/icons';
import { defineMessages, useMessages } from '../i18n/translations';

const messages = defineMessages({
  en: {
    label: 'Filter tools',
    placeholder: (count: number) => `Filter ${String(count)} ${count === 1 ? 'tool' : 'tools'}`,
    clear: 'Clear',
  },
  fr: {
    label: 'Filtrer les outils',
    placeholder: (count: number) =>
      count === 1 ? 'Filtrer 1 outil' : `Filtrer les ${String(count)} outils`,
    clear: 'Effacer',
  },
});

/** The filter of a family page: a labelled search field with a button to clear it. */
export function ToolFilterField({
  value,
  count,
  onChange,
}: {
  readonly value: string;
  /** How many tools the field searches: said once, in its placeholder. */
  readonly count: number;
  readonly onChange: (value: string) => void;
}): React.JSX.Element {
  const t = useMessages(messages);
  const field = useRef<HTMLInputElement>(null);
  return (
    <div className="cat-filter">
      <Icon name="search" size={18} />
      <label className="visually-hidden" htmlFor="cat-filter-input">
        {t.label}
      </label>
      <input
        ref={field}
        id="cat-filter-input"
        type="search"
        autoComplete="off"
        spellCheck={false}
        placeholder={t.placeholder(count)}
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
        }}
      />
      {value !== '' && (
        <button
          type="button"
          className="cat-filter-clear"
          aria-label={t.clear}
          onClick={() => {
            onChange('');
            field.current?.focus();
          }}
        >
          <Icon name="close" size={16} />
        </button>
      )}
    </div>
  );
}
