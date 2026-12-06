import { useId, useState, type ReactNode } from 'react';

import type { Edit, FontSelection } from '../../../engines/pdf/edit/EditPlan';
import type { FontSummary } from '../../../engines/pdf/edit/PdfEditorDocument';
import { useLocale } from '../../../app/i18n/LocaleContext';
import { Icon, type IconName } from '../../../ui/icons';
import { fontOfValue, fontValue } from '../editTools';
import { formatNumber, parseNumber } from '../editorText';
import type { EditorMessages } from '../messages';

/** The id of the panel title: the panel is named by it (`aria-labelledby`). */
export const PANEL_TITLE_ID = 'ed-panel-title';

interface FontSelectProps {
  readonly t: EditorMessages;
  readonly fonts: readonly FontSummary[];
  readonly font: FontSelection;
  /** A short note beside the list, such as « replaces “É” » (mock-up screen 3 bis). */
  readonly note?: string | undefined;
  readonly onChange: (font: FontSelection) => void;
}

/** The fonts of the document first, the closed ones shown but refused (A5), then Zap's. */
export function FontSelect({ t, fonts, font, note, onChange }: FontSelectProps): React.JSX.Element {
  const id = useId();
  const noteId = useId();
  const bold = font.kind === 'zap' && font.bold;
  const italic = font.kind === 'zap' && font.italic;
  return (
    <div className="fld">
      <label htmlFor={id}>{t.font}</label>
      <span className="ed-font">
        <select
          id={id}
          className="inp"
          value={fontValue(font)}
          aria-describedby={note === undefined ? undefined : noteId}
          onChange={(event) => {
            onChange(fontOfValue(event.target.value, bold, italic));
          }}
        >
          {fonts.length > 0 && (
            <optgroup label={t.documentFontsGroup}>
              {fonts.map((candidate) => (
                <option
                  key={candidate.key}
                  value={`doc:${candidate.key}`}
                  disabled={candidate.status !== 'reusable'}
                >
                  {candidate.status === 'reusable' ? candidate.name : t.fontRefused(candidate.name)}
                </option>
              ))}
            </optgroup>
          )}
          <optgroup label={t.zapFontsGroup}>
            <option value="zap:sans">{t.zapSans}</option>
            <option value="zap:serif">{t.zapSerif}</option>
            <option value="zap:mono">{t.zapMono}</option>
          </optgroup>
        </select>
        {note !== undefined && (
          <small id={noteId} className="ed-font-note">
            {note}
          </small>
        )}
      </span>
    </div>
  );
}

interface SwatchesProps {
  readonly label: string;
  readonly colours: readonly (readonly [keyof EditorMessages['colours'], string])[];
  readonly names: EditorMessages['colours'];
  readonly value: string;
  readonly onChange: (hex: string) => void;
}

export function Swatches({
  label,
  colours,
  names,
  value,
  onChange,
}: SwatchesProps): React.JSX.Element {
  return (
    <div className="swatches" role="group" aria-label={label}>
      {colours.map(([name, hex]) => (
        <button
          key={name}
          type="button"
          className="sw"
          style={{ background: hex }}
          aria-label={names[name]}
          aria-pressed={value.toLowerCase() === hex}
          onClick={() => {
            onChange(hex);
          }}
        />
      ))}
    </div>
  );
}

interface NumberFieldProps {
  readonly label: string;
  readonly value: number;
  readonly unit: string;
  readonly min: number;
  readonly max: number;
  readonly onChange: (value: number) => void;
}

/**
 * A number typed in the language of the page (`10,5` in French). What is typed stays a draft
 * until the field is left or Enter is pressed: a half-typed number never moves the object.
 */
export function NumberField({
  label,
  value,
  unit,
  min,
  max,
  onChange,
}: NumberFieldProps): React.JSX.Element {
  const id = useId();
  const locale = useLocale();
  const [draft, setDraft] = useState<string | undefined>(undefined);

  function commit(): void {
    if (draft === undefined) {
      return;
    }
    const typed = parseNumber(draft);
    setDraft(undefined);
    if (typed !== undefined) {
      const next = Math.min(max, Math.max(min, typed));
      if (Math.abs(next - value) > 1e-9) {
        onChange(next);
      }
    }
  }

  return (
    <div className="fld">
      <label htmlFor={id}>{label}</label>
      <span className="ed-number">
        <input
          id={id}
          className="inp"
          type="text"
          inputMode="decimal"
          autoComplete="off"
          value={draft ?? formatNumber(locale, value)}
          onChange={(event) => {
            setDraft(event.target.value);
          }}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              commit();
            } else if (event.key === 'Escape' && draft !== undefined) {
              event.preventDefault();
              event.stopPropagation();
              setDraft(undefined);
            }
          }}
        />
        <span aria-hidden="true">{unit}</span>
      </span>
    </div>
  );
}

export function Range({
  label,
  value,
  onChange,
}: {
  readonly label: string;
  readonly value: number;
  readonly onChange: (value: number) => void;
}): React.JSX.Element {
  const id = useId();
  return (
    <div className="ed-range">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="range"
        min={10}
        max={100}
        step={5}
        value={Math.round(value * 100)}
        onChange={(event) => {
          onChange(Number(event.target.value) / 100);
        }}
      />
      <b>{`${String(Math.round(value * 100))}\u00a0%`}</b>
    </div>
  );
}

export function Info({
  children,
  icon = 'info',
}: {
  readonly children: ReactNode;
  readonly icon?: IconName;
}): React.JSX.Element {
  return (
    <p className={icon === 'check' ? 'ok-line' : 'info-line'}>
      <Icon name={icon} size={16} />
      <span>{children}</span>
    </p>
  );
}

/** The head of the panel: its title, then the actions on the object it shows. */
export function PanelHead({
  t,
  title,
  edit,
  onRemove,
  onDuplicate,
  onClose,
}: {
  readonly t: EditorMessages;
  readonly title: string;
  readonly edit?: Edit | undefined;
  readonly onRemove?: ((id: string) => void) | undefined;
  readonly onDuplicate?: ((id: string) => void) | undefined;
  readonly onClose: () => void;
}): React.JSX.Element {
  return (
    <div className="ed-panel-head">
      <h2 id={PANEL_TITLE_ID}>{title}</h2>
      <span className="acts">
        {edit !== undefined && onDuplicate !== undefined && (
          <button
            type="button"
            className="icon-button"
            aria-label={t.duplicate}
            onClick={() => {
              onDuplicate(edit.id);
            }}
          >
            <Icon name="copy" size={18} />
          </button>
        )}
        {edit !== undefined && onRemove !== undefined && (
          <button
            type="button"
            className="icon-button"
            aria-label={t.removeKey}
            onClick={() => {
              onRemove(edit.id);
            }}
          >
            <Icon name="trash" size={18} />
          </button>
        )}
        <button
          type="button"
          className="icon-button ed-panel-close"
          aria-label={t.close}
          onClick={onClose}
        >
          <Icon name="close" size={18} />
        </button>
      </span>
    </div>
  );
}
