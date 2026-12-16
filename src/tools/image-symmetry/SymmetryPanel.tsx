import { useId } from 'react';

import { useLocale } from '../../app/i18n/LocaleContext';
import type { ImageSize } from '../../engines/image/ImageSignature';
import {
  planSymmetry,
  type KeptSide,
  type SymmetryAxis,
  type SymmetrySettings,
} from '../../engines/image/Symmetry';
import { numbersFor } from '../image-optimizer/format';
import { texts } from './texts';

const AXES: readonly SymmetryAxis[] = ['vertical', 'horizontal', 'both'];

/** A row of choices where one is taken, as in the image optimizer. */
function Choices<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  readonly label: string;
  readonly options: readonly (readonly [T, string])[];
  readonly value: T;
  readonly onChange: (value: T) => void;
}): React.JSX.Element {
  const name = useId();
  return (
    <div className="img-seg" role="radiogroup" aria-label={label}>
      {options.map(([option, text]) => (
        <label key={option}>
          <input
            type="radio"
            name={name}
            checked={value === option}
            onChange={() => {
              onChange(option);
            }}
          />
          {text}
        </label>
      ))}
    </div>
  );
}

interface SymmetryPanelProps {
  /** Size of the image opened. */
  readonly size: ImageSize;
  readonly settings: SymmetrySettings;
  readonly onChange: (settings: SymmetrySettings) => void;
}

/** The settings on the right: the symmetry, the side kept, and the crop with the final size. */
export function SymmetryPanel({ size, settings, onChange }: SymmetryPanelProps): React.JSX.Element {
  const locale = useLocale();
  const t = texts[locale];
  const { axis, column, row, even } = settings;
  return (
    <>
      <div className="img-side-section">
        <p className="img-side-label">{t.axis}</p>
        <Choices
          label={t.axis}
          options={AXES.map((option) => [option, t.axes[option]] as const)}
          value={axis}
          onChange={(next) => {
            onChange({ ...settings, axis: next });
          }}
        />
        <p className="img-hint">{t.axisHints[axis]}</p>
      </div>
      <div className="img-side-section">
        <p className="img-side-label">{t.keptSide}</p>
        {axis !== 'horizontal' && (
          <Choices<KeptSide>
            label={t.keptColumn}
            options={[
              ['start', t.left],
              ['end', t.right],
            ]}
            value={column.keep}
            onChange={(keep) => {
              onChange({ ...settings, column: { ...column, keep } });
            }}
          />
        )}
        {axis !== 'vertical' && (
          <Choices<KeptSide>
            label={t.keptRow}
            options={[
              ['start', t.top],
              ['end', t.bottom],
            ]}
            value={row.keep}
            onChange={(keep) => {
              onChange({ ...settings, row: { ...row, keep } });
            }}
          />
        )}
        <button
          type="button"
          className="btn btn-ghost btn-small"
          onClick={() => {
            onChange({
              ...settings,
              column: { ...column, position: 0.5 },
              row: { ...row, position: 0.5 },
            });
          }}
        >
          {t.centre}
        </button>
      </div>
      <div className="img-side-section">
        <p className="img-side-label">{t.result}</p>
        <p className="sym-size">{`${numbersFor(locale).size(planSymmetry(size, settings).frame)} px`}</p>
        <label className="sym-check">
          <input
            type="checkbox"
            checked={even}
            onChange={(event) => {
              onChange({ ...settings, even: event.target.checked });
            }}
          />
          {t.even}
        </label>
        <p className="img-hint">{t.evenHint}</p>
      </div>
    </>
  );
}
