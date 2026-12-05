import { useId, useRef, useState } from 'react';

import { useLocale } from '../../app/i18n/LocaleContext';
import { ErrorCorrection, type ErrorCorrectionLevel } from '../../engines/qr/ErrorCorrection';
import { HexColor } from '../../engines/qr/HexColor';
import type { QrLimits } from '../../engines/qr/QrLimits';
import { MAX_MARGIN, STANDARD_MARGIN, type LogoSize } from '../../engines/qr/QrStyle';
import { Icon } from '../../ui/icons';
import { RangeField, Segmented } from './fields';
import { messageFor } from './messages';
import type { CreatorState, QrCreatorSession } from './QrCreatorSession';
import { texts } from './texts';

interface StylePanelProps {
  readonly state: CreatorState;
  readonly session: QrCreatorSession;
  readonly limits: QrLimits;
}

const SIZES: readonly Exclude<LogoSize, 'none'>[] = ['small', 'medium', 'large'];
/** From 128 px, steps of 64 px reach 1 024 px and 4 096 px. */
const PNG_STEP = 64;

/** "Appearance": correction, colours, margin, PNG size, then the logo (spec point 2). */
export function StylePanel({ state, session, limits }: StylePanelProps): React.JSX.Element {
  const locale = useLocale();
  const t = texts[locale].settings;
  const correctionName = useId();
  const sizeName = useId();
  const fileInput = useRef<HTMLInputElement>(null);
  const [logoError, setLogoError] = useState('');
  const hasLogo = state.logoName !== undefined;

  async function addLogo(file: File): Promise<void> {
    setLogoError('');
    try {
      await session.addLogo(file);
    } catch (error) {
      setLogoError(messageFor(error, limits, locale));
    }
  }

  const numbers = new Intl.NumberFormat(locale);
  const headingId = useId();

  return (
    <section className="qr-side-section" aria-labelledby={headingId}>
      <h2 id={headingId} className="qr-side-label">
        {t.title}
      </h2>
      <Segmented<ErrorCorrectionLevel>
        legend={t.correction}
        name={correctionName}
        value={state.correction}
        disabled={hasLogo}
        options={ErrorCorrection.LEVELS.map((level) => ({
          value: level,
          label: (
            <>
              {t.levels[level]}
              <small>{ErrorCorrection.recoveryPercent(level)} %</small>
            </>
          ),
        }))}
        hint={hasLogo ? t.correctionLocked : t.correctionHint}
        onChange={(level) => {
          session.setCorrection(level);
        }}
      />
      <fieldset className="qr-colors">
        <legend className="visually-hidden">{t.colors}</legend>
        <ColorField
          name={t.foreground}
          hexLabel={t.hexOf(t.foreground)}
          color={state.style.foreground}
          onChange={(foreground) => {
            session.setColors({ foreground });
          }}
        />
        <ColorField
          name={t.background}
          hexLabel={t.hexOf(t.background)}
          color={state.style.background}
          onChange={(background) => {
            session.setColors({ background });
          }}
        />
      </fieldset>
      <RangeField
        label={t.margin}
        value={state.style.marginModules}
        min={0}
        max={MAX_MARGIN}
        step={1}
        valueText={`${numbers.format(state.style.marginModules)} ${t.modules}`}
        hint={state.style.marginModules < STANDARD_MARGIN ? t.marginHint : undefined}
        onChange={(margin) => {
          session.setMargin(margin);
        }}
      />
      <RangeField
        label={t.pngSide}
        value={state.pngSide}
        min={limits.minPngSide}
        max={limits.maxPngSide}
        step={PNG_STEP}
        valueText={`${numbers.format(state.pngSide)} px`}
        onChange={(side) => {
          session.setPngSide(side);
        }}
      />
      <div className="qr-field">
        <span className="qr-field-label">{t.logo}</span>
        {hasLogo ? (
          <span className="qr-logo-chosen">
            {state.logoPng !== undefined && (
              <img
                className="qr-logo-thumb"
                src={`data:image/png;base64,${state.logoPng}`}
                alt=""
              />
            )}
            <span className="qr-logo-name">{state.logoName}</span>
            <button
              type="button"
              className="qr-text-button"
              onClick={() => {
                session.removeLogo();
              }}
            >
              {t.removeLogo}
            </button>
          </span>
        ) : (
          <>
            <button
              type="button"
              className="btn btn-ghost btn-small qr-logo-add"
              onClick={() => fileInput.current?.click()}
            >
              <Icon name="plus" size={18} />
              {t.chooseLogo}
            </button>
            <p className="qr-hint">{t.logoHint}</p>
          </>
        )}
        <input
          ref={fileInput}
          className="visually-hidden"
          type="file"
          accept="image/png,image/jpeg,image/webp"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file !== undefined) {
              void addLogo(file);
            }
          }}
        />
        {logoError !== '' && (
          <p className="field-error" role="alert">
            {logoError}
          </p>
        )}
      </div>
      {hasLogo && (
        <Segmented
          legend={t.logoSize}
          name={sizeName}
          value={state.logoSize}
          options={SIZES.map((size) => ({ value: size, label: t.sizes[size] }))}
          onChange={(size) => {
            session.setLogoSize(size);
          }}
        />
      )}
    </section>
  );
}

interface ColorFieldProps {
  readonly name: string;
  readonly hexLabel: string;
  readonly color: HexColor;
  readonly onChange: (color: HexColor) => void;
}

/** A colour picker doubled with a text field (spec § 3); an invalid code keeps the last colour (E4). */
function ColorField({ name, hexLabel, color, onChange }: ColorFieldProps): React.JSX.Element {
  const [draft, setDraft] = useState<string | undefined>(undefined);
  const value = color.toString();
  return (
    <span className="qr-color-field">
      <span className="qr-field-label" aria-hidden="true">
        {name}
      </span>
      <span className="qr-color-box">
        <label className="qr-color-pick">
          {/* The swatch takes its colour from the CSSOM, which the CSP allows. */}
          <span className="qr-swatch" style={{ background: value }} />
          <span className="visually-hidden">{name}</span>
          <input
            className="visually-hidden"
            type="color"
            value={value.toLowerCase()}
            onChange={(event) => {
              if (HexColor.isValid(event.target.value)) {
                onChange(HexColor.parse(event.target.value));
              }
            }}
          />
        </label>
        <input
          className="qr-hex"
          aria-label={hexLabel}
          value={draft ?? value}
          maxLength={7}
          spellCheck={false}
          autoComplete="off"
          aria-invalid={draft !== undefined && !HexColor.isValid(draft)}
          onChange={(event) => {
            const typed = event.target.value.trim();
            setDraft(typed);
            if (HexColor.isValid(typed)) {
              onChange(HexColor.parse(typed));
            }
          }}
          onBlur={() => {
            setDraft(undefined);
          }}
        />
      </span>
    </span>
  );
}
