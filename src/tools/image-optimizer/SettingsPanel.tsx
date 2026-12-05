import { useId, useState } from 'react';

import { useLocale } from '../../app/i18n/LocaleContext';
import {
  SettingValues,
  type FormatChoice,
  type SizeRule,
} from '../../engines/image/EncodeSettings';
import type { SourceFormat } from '../../engines/image/ImageInspector';
import { ImageLimits } from '../../engines/image/ImageLimits';
import { ImageOutputName } from '../../engines/image/ImageOutputName';
import type { ImageSize } from '../../engines/image/ImageSignature';
import { OutputFormats } from '../../engines/image/OutputFormats';
import { ResizePlan } from '../../engines/image/ResizePlan';
import { Icon } from '../../ui/icons';
import { numbersFor } from './format';
import type { ImageItem, ImageOptimizerSession, OptimizerState } from './ImageOptimizerSession';
import { FORMAT_BUTTONS, FORMAT_NAMES, SIDES, texts } from './texts';

const LIMITS = ImageLimits.standard();
/** The sizes shown in the fields: those of an image, never enlarged. */
const PREVIEW_PLAN = { enlarge: false, maxSide: LIMITS.maxOutputSide, maxPixels: LIMITS.maxPixels };

/** Formats that may hold transparent pixels: in a JPEG they get the background (A2). */
const MAY_BE_TRANSPARENT = new Set<SourceFormat>(['png', 'webp', 'gif', 'svg', 'avif']);

interface SettingsPanelProps {
  readonly state: OptimizerState;
  readonly session: ImageOptimizerSession;
  /** The image of the comparison; undefined on the list. */
  readonly shown: ImageItem | undefined;
  readonly otherSizeOpen: boolean;
  readonly onOtherSize: (open: boolean) => void;
}

/** The settings shared by every image: format, quality, size, background, file names. */
export function SettingsPanel({
  state,
  session,
  shown,
  otherSizeOpen,
  onOtherSize,
}: SettingsPanelProps): React.JSX.Element {
  const locale = useLocale();
  const t = texts[locale].settings;
  const numbers = numbersFor(locale);
  const { settings, writable } = state;
  const formatName = useId();
  const sideName = useId();
  const valid = state.items.filter((item) => item.image !== undefined);
  const reference = shown ?? valid[0];
  const unavailable = FORMAT_BUTTONS.filter((format) => !writable.has(format));

  // The background matters only when a JPEG is written from an image that may be transparent.
  const transparent = (shown === undefined ? valid : [shown]).filter((item) => {
    const format = item.image?.format;
    return (
      format !== undefined &&
      MAY_BE_TRANSPARENT.has(format) &&
      OutputFormats.resolve(format, settings.format, writable).format === 'jpeg'
    );
  });
  // Quality means nothing to PNG: greyed out only when every image concerned is written in PNG.
  const concerned = shown === undefined ? valid : [shown];
  const writesPng =
    settings.format === 'png' ||
    (settings.format === 'keep' &&
      concerned.length > 0 &&
      concerned.every(
        (item) =>
          item.image !== undefined &&
          OutputFormats.resolve(item.image.format, 'keep', writable).format === 'png',
      ));

  function choose(format: FormatChoice): void {
    session.update({ format });
  }

  return (
    <>
      <fieldset className="img-field">
        <legend>{t.format}</legend>
        <div className="img-seg">
          {(['keep', ...FORMAT_BUTTONS] as const).map((format) => (
            <label key={format}>
              <input
                type="radio"
                name={formatName}
                checked={settings.format === format}
                disabled={format !== 'keep' && !writable.has(format)}
                onChange={() => {
                  choose(format);
                }}
              />
              {format === 'keep' ? t.keep : FORMAT_NAMES[format]}
            </label>
          ))}
        </div>
        {unavailable.map((format) => (
          <p key={format} className="img-hint">
            {t.cannotWrite(FORMAT_NAMES[format])}
          </p>
        ))}
      </fieldset>
      <QualityField
        quality={settings.quality}
        disabled={writesPng}
        onChange={(quality) => {
          session.update({ quality });
        }}
      />
      {transparent.length > 0 && (
        <BackgroundField
          background={settings.background}
          hint={
            transparent.length === 1 && transparent[0] !== undefined
              ? t.backgroundHint(transparent[0].file.name)
              : t.backgroundHintMany
          }
          onChange={(background) => {
            session.update({ background });
          }}
        />
      )}
      <fieldset className="img-field">
        <legend>{t.longest}</legend>
        <div className="img-chips">
          <label>
            <input
              type="radio"
              name={sideName}
              checked={settings.size.kind === 'original'}
              onChange={() => {
                session.update({ size: { kind: 'original' } });
              }}
            />
            {t.original}
          </label>
          {SIDES.map((side) => (
            <label key={side}>
              <input
                type="radio"
                name={sideName}
                checked={settings.size.kind === 'longest' && settings.size.side === side}
                onChange={() => {
                  session.update({ size: { kind: 'longest', side } });
                }}
              />
              {numbers.number(side)}
            </label>
          ))}
          <button
            type="button"
            className="img-chip-button"
            aria-expanded={otherSizeOpen}
            onClick={() => {
              onOtherSize(!otherSizeOpen);
            }}
          >
            {t.otherSize}
          </button>
        </div>
        <p className="img-hint">{t.neverEnlarged}</p>
      </fieldset>
      {otherSizeOpen && (
        <OtherSize
          size={settings.size}
          source={reference?.image?.size}
          onChange={(size) => {
            session.update({ size });
          }}
        />
      )}
      <p className="img-hint">{t.metadata}</p>
    </>
  );
}

/** "Add to the end of the name", on the list only (mockup). */
export function NamesSection({
  state,
  session,
}: {
  readonly state: OptimizerState;
  readonly session: ImageOptimizerSession;
}): React.JSX.Element {
  const t = texts[useLocale()].settings;
  const id = useId();
  const first = state.items.find((item) => item.image !== undefined);
  const example =
    first?.image === undefined
      ? undefined
      : ImageOutputName.for(
          first.file.name,
          OutputFormats.resolve(first.image.format, state.settings.format, state.writable).format,
          state.settings.suffix,
        );
  return (
    <div className="img-field">
      <label htmlFor={id}>{t.suffix}</label>
      <input
        id={id}
        className="img-input"
        type="text"
        value={state.settings.suffix}
        placeholder={t.suffixPlaceholder}
        maxLength={40}
        spellCheck={false}
        onChange={(event) => {
          session.update({ suffix: event.target.value });
        }}
      />
      {example !== undefined && <p className="img-hint">{t.suffixExample(example)}</p>}
    </div>
  );
}

function QualityField({
  quality,
  disabled,
  onChange,
}: {
  readonly quality: number;
  readonly disabled: boolean;
  readonly onChange: (quality: number) => void;
}): React.JSX.Element {
  const locale = useLocale();
  const t = texts[locale].settings;
  const id = useId();
  return (
    <div className="img-field">
      <div className="img-field-head">
        <label htmlFor={id}>{t.quality}</label>
        {/* Not an <output>: that would be a second live region (the slider says its value). */}
        <span className="img-field-value" aria-hidden="true">
          {numbersFor(locale).percent(quality)}
        </span>
      </div>
      <input
        id={id}
        className="img-range"
        type="range"
        min={1}
        max={100}
        value={quality}
        disabled={disabled}
        style={{ '--filled': `${String(quality)}%` } as React.CSSProperties}
        onChange={(event) => {
          onChange(SettingValues.quality(Number(event.target.value)));
        }}
      />
    </div>
  );
}

function BackgroundField({
  background,
  hint,
  onChange,
}: {
  readonly background: string;
  readonly hint: string;
  readonly onChange: (background: string) => void;
}): React.JSX.Element {
  const t = texts[useLocale()].settings;
  const [typed, setTyped] = useState(background);
  const [shownValue, setShownValue] = useState(background);
  if (shownValue !== background) {
    setShownValue(background);
    setTyped(background);
  }
  const invalid = SettingValues.background(typed) === undefined;
  return (
    <div className="img-field">
      <span className="img-label">{t.background}</span>
      <span className="img-color-box">
        <label className="img-color-pick">
          <input
            className="visually-hidden"
            type="color"
            value={background.toLowerCase()}
            aria-label={t.backgroundColor}
            onChange={(event) => {
              const value = SettingValues.background(event.target.value);
              if (value !== undefined) {
                onChange(value);
              }
            }}
          />
          <i className="img-swatch" style={{ background }} aria-hidden="true" />
        </label>
        <input
          type="text"
          className="img-hex"
          value={typed}
          aria-label={t.backgroundColor}
          aria-invalid={invalid}
          spellCheck={false}
          maxLength={7}
          onChange={(event) => {
            setTyped(event.target.value);
            const value = SettingValues.background(event.target.value);
            if (value !== undefined) {
              onChange(value);
            }
          }}
        />
      </span>
      <p className="img-hint">{hint}</p>
    </div>
  );
}

type SizeMode = 'pixels' | 'percent';

/** What a size rule gives in the fields of "Other size…" for this image. */
function fieldsFor(
  size: SizeRule,
  source: ImageSize | undefined,
): { width: string; height: string; percent: string } {
  const planned = source === undefined ? undefined : ResizePlan.plan(source, size, PREVIEW_PLAN);
  return {
    width: size.kind === 'exact' ? String(size.width) : planned ? String(planned.width) : '',
    height: size.kind === 'exact' ? String(size.height) : planned ? String(planned.height) : '',
    percent: size.kind === 'percent' ? String(size.percent) : '100',
  };
}

/** "Other size…": pixels with a proportion lock, or a percentage (A5). */
function OtherSize({
  size,
  source,
  onChange,
}: {
  readonly size: SizeRule;
  readonly source: ImageSize | undefined;
  readonly onChange: (size: SizeRule) => void;
}): React.JSX.Element {
  const locale = useLocale();
  const t = texts[locale].settings;
  const numbers = numbersFor(locale);
  const modeName = useId();
  const widthId = useId();
  const heightId = useId();
  const percentId = useId();
  const [mode, setMode] = useState<SizeMode>(size.kind === 'percent' ? 'percent' : 'pixels');
  const [keepRatio, setKeepRatio] = useState(size.kind === 'exact' ? size.keepRatio : true);
  const initial = fieldsFor(size, source);
  const [width, setWidth] = useState(initial.width);
  const [height, setHeight] = useState(initial.height);
  const [percent, setPercent] = useState(initial.percent);
  const ratio = source === undefined ? undefined : source.width / source.height;

  // A size chosen elsewhere (a chip, another address, another image): the fields follow it.
  // The rules sent from here are left alone, so the field being typed in keeps its text.
  const [sent, setSent] = useState<SizeRule | undefined>(undefined);
  const [seen, setSeen] = useState({ size, source });
  if (seen.size !== size || seen.source !== source) {
    setSeen({ size, source });
    if (size !== sent || seen.source !== source) {
      const fields = fieldsFor(size, source);
      setWidth(fields.width);
      setHeight(fields.height);
      setPercent(fields.percent);
      setMode(size.kind === 'percent' ? 'percent' : 'pixels');
      if (size.kind === 'exact') {
        setKeepRatio(size.keepRatio);
      }
    }
  }

  function send(rule: SizeRule): void {
    setSent(rule);
    onChange(rule);
  }

  function sendPixels(nextWidth: string, nextHeight: string, lock: boolean): void {
    const w = SettingValues.side(nextWidth);
    const h = SettingValues.side(nextHeight);
    if (w !== undefined && h !== undefined) {
      send({ kind: 'exact', width: w, height: h, keepRatio: lock });
    }
  }

  function typeWidth(value: string): void {
    setWidth(value);
    const w = SettingValues.side(value);
    let nextHeight = height;
    if (keepRatio && ratio !== undefined && w !== undefined) {
      nextHeight = String(Math.max(1, Math.round(w / ratio)));
      setHeight(nextHeight);
    }
    sendPixels(value, nextHeight, keepRatio);
  }

  function typeHeight(value: string): void {
    setHeight(value);
    const h = SettingValues.side(value);
    let nextWidth = width;
    if (keepRatio && ratio !== undefined && h !== undefined) {
      nextWidth = String(Math.max(1, Math.round(h * ratio)));
      setWidth(nextWidth);
    }
    sendPixels(nextWidth, value, keepRatio);
  }

  function typePercent(value: string): void {
    setPercent(value);
    const number = SettingValues.side(value);
    if (number !== undefined && number <= 100) {
      send({ kind: 'percent', percent: number });
    }
  }

  return (
    <div className="img-other-size">
      <fieldset className="img-field">
        <legend>{t.size}</legend>
        <div className="img-seg">
          {(['pixels', 'percent'] as const).map((option) => (
            <label key={option}>
              <input
                type="radio"
                name={modeName}
                checked={mode === option}
                onChange={() => {
                  setMode(option);
                  if (option === 'percent') {
                    typePercent(percent);
                  } else {
                    sendPixels(width, height, keepRatio);
                  }
                }}
              />
              {option === 'pixels' ? t.pixels : t.percent}
            </label>
          ))}
        </div>
      </fieldset>
      {mode === 'pixels' ? (
        <>
          <div className="img-size-grid">
            <div className="img-field">
              <label htmlFor={widthId}>{t.width}</label>
              <span className="img-unit">
                <input
                  id={widthId}
                  className="img-input"
                  type="text"
                  inputMode="numeric"
                  value={width}
                  onChange={(event) => {
                    typeWidth(event.target.value);
                  }}
                />
                <span aria-hidden="true">px</span>
              </span>
            </div>
            <button
              type="button"
              className="icon-button img-lock"
              aria-pressed={keepRatio}
              aria-label={t.keepRatio}
              onClick={() => {
                setKeepRatio(!keepRatio);
                sendPixels(width, height, !keepRatio);
              }}
            >
              <Icon name="chain" size={18} />
            </button>
            <div className="img-field">
              <label htmlFor={heightId}>{t.height}</label>
              <span className="img-unit">
                <input
                  id={heightId}
                  className="img-input"
                  type="text"
                  inputMode="numeric"
                  value={height}
                  onChange={(event) => {
                    typeHeight(event.target.value);
                  }}
                />
                <span aria-hidden="true">px</span>
              </span>
            </div>
          </div>
          <p className="img-hint">{keepRatio ? t.ratioKept : t.ratioFree}</p>
        </>
      ) : (
        <div className="img-field">
          <label htmlFor={percentId}>{t.percent}</label>
          <span className="img-unit">
            <input
              id={percentId}
              className="img-input"
              type="text"
              inputMode="numeric"
              value={percent}
              onChange={(event) => {
                typePercent(event.target.value);
              }}
            />
            <span aria-hidden="true">%</span>
          </span>
          {source !== undefined && SettingValues.side(percent) !== undefined && (
            <p className="img-hint">
              {numbers.size(
                ResizePlan.plan(
                  source,
                  { kind: 'percent', percent: Math.min(100, SettingValues.side(percent) ?? 100) },
                  PREVIEW_PLAN,
                ),
              )}
              &nbsp;px
            </p>
          )}
        </div>
      )}
    </div>
  );
}
