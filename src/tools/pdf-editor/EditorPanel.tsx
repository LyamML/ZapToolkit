import { useId, type ReactNode } from 'react';

import type {
  AnnotationEdit,
  AnnotationType,
  Colour,
  Edit,
  FieldValue,
  FontSelection,
  ImageEdit,
  TextStyle,
} from '../../engines/pdf/edit/EditPlan';
import type {
  DocumentSummary,
  FieldSummary,
  FontCheck,
  FontSummary,
} from '../../engines/pdf/edit/PdfEditorDocument';
import { Icon, type IconName } from '../../ui/icons';
import type { EditorToolName } from './aliases';
import { fontOfValue, fontValue, isFilled } from './editTools';
import { colourOfHex, hexColour, millimetres } from './geometry';
import type { EditorMessages } from './messages';
import type { PageFrame } from './pdfView';

export type AnnotateTool = 'highlight' | 'underline' | 'strike' | 'ink' | 'shape' | 'note';
export type ShapeType = 'square' | 'circle' | 'line' | 'arrow';

export interface AnnotateSettings {
  readonly tool: AnnotateTool;
  readonly shape: ShapeType;
  readonly colour: string;
  readonly opacity: number;
  readonly width: number;
}

/** "Replace text" in progress (spec § 2): the words, the new text and how it will be written. */
export interface ReplaceDraft {
  readonly page: number;
  readonly wordIds: readonly string[];
  readonly scope: 'word' | 'line';
  readonly original: string;
  readonly text: string;
  readonly style: TextStyle;
  readonly check: FontCheck | undefined;
}

const TEXT_COLOURS = [
  ['ink', '#1c1a14'],
  ['blue', '#1f3a8a'],
  ['red', '#a1261b'],
  ['green', '#1f7a45'],
  ['white', '#ffffff'],
] as const;

const MARK_COLOURS = [
  ['yellow', '#ffd500'],
  ['green', '#7ed3a0'],
  ['blue', '#8cc0ff'],
  ['coral', '#ff9f8a'],
  ['red', '#c0392b'],
] as const;

const ANNOTATE_ICONS: Readonly<Record<AnnotationType, IconName>> = {
  highlight: 'marker',
  underline: 'underline',
  strike: 'strike',
  ink: 'pen',
  square: 'square',
  circle: 'ellipse',
  line: 'line',
  arrow: 'arrow',
  note: 'comment',
};

function round(value: number, digits = 1): string {
  return String(Math.round(value * 10 ** digits) / 10 ** digits);
}

interface FontSelectProps {
  readonly t: EditorMessages;
  readonly fonts: readonly FontSummary[];
  readonly font: FontSelection;
  readonly onChange: (font: FontSelection) => void;
}

/** The fonts of the document first, the closed ones shown but refused (A5), then Zap's. */
function FontSelect({ t, fonts, font, onChange }: FontSelectProps): React.JSX.Element {
  const id = useId();
  const bold = font.kind === 'zap' && font.bold;
  const italic = font.kind === 'zap' && font.italic;
  return (
    <div className="fld">
      <label htmlFor={id}>{t.font}</label>
      <select
        id={id}
        className="inp"
        value={fontValue(font)}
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

function Swatches({ label, colours, names, value, onChange }: SwatchesProps): React.JSX.Element {
  return (
    <div className="swatches" role="group" aria-label={label}>
      {colours.map(([name, hex]) => (
        <button
          key={name}
          type="button"
          className={`sw sw-${name}`}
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

interface SizeInputProps {
  readonly label: string;
  readonly value: number;
  readonly unit: string;
  readonly min: number;
  readonly max: number;
  readonly step?: number;
  readonly onChange: (value: number) => void;
}

function NumberField({
  label,
  value,
  unit,
  min,
  max,
  step = 1,
  onChange,
}: SizeInputProps): React.JSX.Element {
  const id = useId();
  return (
    <div className="fld">
      <label htmlFor={id}>{label}</label>
      <span className="ed-number">
        <input
          id={id}
          className="inp"
          type="number"
          inputMode="decimal"
          min={min}
          max={max}
          step={step}
          value={round(value)}
          onChange={(event) => {
            const next = Number(event.target.value);
            if (Number.isFinite(next) && next >= min && next <= max) {
              onChange(next);
            }
          }}
        />
        <span aria-hidden="true">{unit}</span>
      </span>
    </div>
  );
}

function Range({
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

function Info({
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

export interface PanelProps {
  readonly t: EditorMessages;
  readonly summary: DocumentSummary;
  readonly page: number;
  readonly frame: PageFrame;
  readonly tool: EditorToolName;
  readonly selected: Edit | undefined;
  readonly pageEdits: readonly Edit[];
  readonly scanned: boolean;
  readonly replace: ReplaceDraft | undefined;
  readonly textStyle: TextStyle;
  readonly annotate: AnnotateSettings;
  readonly fieldValues: Readonly<Record<string, FieldValue>>;
  readonly flatten: boolean;
  readonly imageError: string;
  readonly hasPendingImage: boolean;
  readonly onUpdate: (edit: Edit, merge: boolean) => void;
  readonly onRemove: (id: string) => void;
  readonly onDuplicate: (id: string) => void;
  readonly onReplaceText: (text: string) => void;
  readonly onReplaceScope: (scope: 'word' | 'line') => void;
  readonly onReplaceFont: (font: FontSelection) => void;
  readonly onReplaceConfirm: () => void;
  readonly onReplaceCancel: () => void;
  readonly onUseWhiteout: () => void;
  readonly onTextStyle: (style: TextStyle) => void;
  readonly onChooseImage: (file: File) => void;
  readonly onSignature: () => void;
  readonly onAnnotate: (settings: AnnotateSettings) => void;
  readonly onField: (name: string, value: FieldValue) => void;
  readonly onFlatten: (flatten: boolean) => void;
  readonly onClearFields: () => void;
  readonly onClose: () => void;
}

function Head({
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
  readonly onRemove?: (id: string) => void;
  readonly onDuplicate?: ((id: string) => void) | undefined;
  readonly onClose: () => void;
}): React.JSX.Element {
  return (
    <div className="ed-panel-head">
      <h2>{title}</h2>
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
            aria-label={`${t.remove} (Suppr)`}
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

function DocumentPanel(props: PanelProps): React.JSX.Element {
  const { t, summary, page, frame } = props;
  const statusText = (font: FontSummary): string => {
    const family = font.family === 'serif' ? 'Serif' : font.family === 'mono' ? 'Mono' : 'Sans';
    switch (font.status) {
      case 'reusable':
        return t.fontReusable(font.subset);
      case 'not-embedded':
      case 'missing-glyph':
        return t.fontNotEmbedded(family);
      case 'licence':
        return t.fontLicence(family);
      case 'unsupported':
        return t.fontUnsupported(family);
    }
  };
  return (
    <>
      <Head t={t} title={t.documentPanel} onClose={props.onClose} />
      <div className="ed-sec">
        <h3>{t.pageOf(page + 1, summary.pageCount)}</h3>
        <p className="ed-text">
          {t.pageSize(Math.round(millimetres(frame.width)), Math.round(millimetres(frame.height)))}
        </p>
      </div>
      <div className="ed-sec">
        <h3>{t.documentFonts}</h3>
        {summary.fonts.length === 0 && <p className="ed-text">{t.noFonts}</p>}
        {summary.fonts.map((font) => (
          <Info key={font.key} icon={font.status === 'reusable' ? 'check' : 'info'}>
            <b>{font.name}</b>
            <br />
            <span className="ed-muted">{statusText(font)}</span>
          </Info>
        ))}
      </div>
      <div className="ed-sec">
        <h3>{t.inThisFile}</h3>
        {summary.fields.length === 0 && !summary.signed && (
          <p className="ed-text">{t.nothingSpecial}</p>
        )}
        {summary.fields.length > 0 && <p className="ed-text">{t.hasForm(summary.fields.length)}</p>}
        {summary.xfa && <Info>{t.xfaNote}</Info>}
        {summary.signed && (
          <p className="ed-warning" role="note">
            <Icon name="alert" size={16} />
            <span>{t.signedWarning}</span>
          </p>
        )}
      </div>
    </>
  );
}

function ReplacePanel(props: PanelProps): React.JSX.Element {
  const { t, replace, summary, scanned } = props;
  const id = useId();
  if (scanned && replace === undefined) {
    return (
      <>
        <Head t={t} title={t.replacePanel} onClose={props.onClose} />
        <div className="ed-sec">
          <Info>{t.scanned}</Info>
          <p className="ed-text ed-muted">{t.scannedHelp}</p>
          <button type="button" className="btn btn-ink btn-small" onClick={props.onUseWhiteout}>
            <Icon name="whiteout" size={18} />
            {t.useWhiteout}
          </button>
        </div>
      </>
    );
  }
  if (replace === undefined) {
    return (
      <>
        <Head t={t} title={t.replacePanel} onClose={props.onClose} />
        <div className="ed-sec">
          <p className="ed-text ed-muted">{t.pickWord}</p>
        </div>
      </>
    );
  }
  const check = replace.check;
  const documentFont =
    replace.style.font.kind === 'document'
      ? summary.fonts.find(
          (font) => font.key === (replace.style.font as { fontKey: string }).fontKey,
        )
      : undefined;
  const fallbackText = ((): string | undefined => {
    if (check?.kind !== 'zap' || check.reason === undefined) {
      return undefined;
    }
    switch (check.reason) {
      case 'missing-glyph':
        return t.missingChar(check.missing.map((char) => `«\u00a0${char}\u00a0»`).join(', '));
      case 'not-embedded':
        return t.fallbackNotEmbedded;
      case 'licence':
        return t.fallbackLicence;
      case 'unsupported':
        return t.fallbackUnsupported;
    }
  })();
  return (
    <>
      <Head t={t} title={t.replacePanel} onClose={props.onClose} />
      <div className="ed-sec">
        <div className="fld">
          <span className="lbl">{t.replaceWhat}</span>
          <div className="seg" role="group" aria-label={t.scope}>
            <button
              type="button"
              aria-pressed={replace.scope === 'word'}
              onClick={() => {
                props.onReplaceScope('word');
              }}
            >
              {t.thisWord}
            </button>
            <button
              type="button"
              aria-pressed={replace.scope === 'line'}
              onClick={() => {
                props.onReplaceScope('line');
              }}
            >
              {t.wholeLine}
            </button>
          </div>
        </div>
        <div className="fld">
          <span className="lbl">{t.originalText}</span>
          <span className="inp ro">{replace.original}</span>
        </div>
        <div className="fld">
          <label htmlFor={id}>{t.newText}</label>
          <input
            id={id}
            className="inp"
            value={replace.text}
            onChange={(event) => {
              props.onReplaceText(event.target.value);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                props.onReplaceConfirm();
              }
            }}
          />
        </div>
      </div>
      <div className="ed-sec">
        {replace.style.font.kind === 'document' &&
        documentFont !== undefined &&
        check?.kind !== 'zap' ? (
          <div className="fld">
            <span className="lbl">{t.font}</span>
            <span className="inp ro">{t.documentFontNamed(documentFont.name)}</span>
          </div>
        ) : (
          <FontSelect
            t={t}
            fonts={summary.fonts}
            font={
              check?.kind === 'zap'
                ? { kind: 'zap', family: check.family, bold: check.bold, italic: check.italic }
                : replace.style.font
            }
            onChange={props.onReplaceFont}
          />
        )}
        {fallbackText !== undefined && <Info>{fallbackText}</Info>}
        {check?.kind === 'impossible' && (
          <p className="ed-error" role="alert">
            {t.noFontHas(check.missing.map((char) => `«\u00a0${char}\u00a0»`).join(', '))}
          </p>
        )}
        <div className="row2">
          <div className="fld">
            <span className="lbl">{t.size}</span>
            <span className="inp ro">{`${round(replace.style.size)}\u00a0pt`}</span>
          </div>
          <div className="fld">
            <span className="lbl">{t.colour}</span>
            <span className="inp ro">
              <span
                className="ed-colour-chip"
                style={{ background: hexColour(replace.style.colour) }}
              />
              {hexColour(replace.style.colour)}
            </span>
          </div>
        </div>
        <Info>{t.removedOnSave}</Info>
      </div>
      <div className="ed-sec">
        <div className="actions">
          <button type="button" className="btn btn-ghost btn-small" onClick={props.onReplaceCancel}>
            {t.cancel}
          </button>
          <button
            type="button"
            className="btn btn-ink btn-small"
            disabled={
              check === undefined ||
              check.kind === 'impossible' ||
              replace.text === replace.original
            }
            onClick={props.onReplaceConfirm}
          >
            {t.confirm}
          </button>
        </div>
      </div>
    </>
  );
}

function TextSettings({
  t,
  fonts,
  style,
  onChange,
}: {
  readonly t: EditorMessages;
  readonly fonts: readonly FontSummary[];
  readonly style: TextStyle;
  readonly onChange: (style: TextStyle) => void;
}): React.JSX.Element {
  const font = style.font;
  return (
    <>
      <FontSelect
        t={t}
        fonts={fonts}
        font={font}
        onChange={(next) => {
          onChange({ ...style, font: next });
        }}
      />
      <div className="row2">
        <NumberField
          label={t.size}
          unit="pt"
          min={4}
          max={144}
          step={0.5}
          value={style.size}
          onChange={(size) => {
            onChange({ ...style, size });
          }}
        />
        {font.kind === 'zap' && (
          <div className="fld">
            <span className="lbl">{t.style}</span>
            <div className="fmt">
              <button
                type="button"
                aria-label={t.bold}
                aria-pressed={font.bold}
                onClick={() => {
                  onChange({ ...style, font: { ...font, bold: !font.bold } });
                }}
              >
                <Icon name="bold" size={18} />
              </button>
              <button
                type="button"
                aria-label={t.italic}
                aria-pressed={font.italic}
                onClick={() => {
                  onChange({ ...style, font: { ...font, italic: !font.italic } });
                }}
              >
                <Icon name="italic" size={18} />
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}

function TextPanel(props: PanelProps): React.JSX.Element {
  const { t, selected, summary } = props;
  const id = useId();
  const edit = selected?.kind === 'text' ? selected : undefined;
  const style = edit?.style ?? props.textStyle;
  const setStyle = (next: TextStyle): void => {
    if (edit === undefined) {
      props.onTextStyle(next);
    } else {
      props.onUpdate({ ...edit, style: next }, false);
    }
  };
  return (
    <>
      <Head
        t={t}
        title={t.textPanel}
        edit={edit}
        onRemove={props.onRemove}
        onDuplicate={props.onDuplicate}
        onClose={props.onClose}
      />
      <div className="ed-sec">
        {edit === undefined ? (
          <p className="ed-text ed-muted">{t.hintAddText}</p>
        ) : (
          <div className="fld">
            <label htmlFor={id}>{t.text}</label>
            <textarea
              id={id}
              className="inp"
              value={edit.text}
              maxLength={2000}
              onChange={(event) => {
                props.onUpdate({ ...edit, text: event.target.value }, true);
              }}
            />
          </div>
        )}
        <TextSettings t={t} fonts={summary.fonts} style={style} onChange={setStyle} />
      </div>
      <div className="ed-sec">
        <h3>{t.colour}</h3>
        <Swatches
          label={t.colour}
          colours={TEXT_COLOURS}
          names={t.colours}
          value={hexColour(style.colour)}
          onChange={(hex) => {
            setStyle({ ...style, colour: colourOfHex(hex) });
          }}
        />
      </div>
    </>
  );
}

function ImageChooser({
  label,
  onFile,
}: {
  readonly label: string;
  readonly onFile: (file: File) => void;
}): React.JSX.Element {
  return (
    <label className="btn btn-ghost btn-small">
      <Icon name="image" size={18} />
      {label}
      <input
        className="visually-hidden"
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file !== undefined) {
            onFile(file);
          }
        }}
      />
    </label>
  );
}

function ImagePanel(props: PanelProps): React.JSX.Element {
  const { t, selected } = props;
  const edit: ImageEdit | undefined = selected?.kind === 'image' ? selected : undefined;
  const title =
    edit?.signature === true || (edit === undefined && props.tool === 'signature')
      ? t.signature
      : t.imagePanel;
  if (edit === undefined) {
    return (
      <>
        <Head t={t} title={title} onClose={props.onClose} />
        <div className="ed-sec">
          {props.tool === 'signature' ? (
            <>
              <button type="button" className="btn btn-ink btn-small" onClick={props.onSignature}>
                <Icon name="sign" size={18} />
                {t.createSignature}
              </button>
              {props.hasPendingImage && <p className="ed-text ed-muted">{t.hintPlace}</p>}
              <p className="ed-text ed-muted">{t.signatureNote}</p>
            </>
          ) : (
            <>
              <ImageChooser label={t.chooseImage} onFile={props.onChooseImage} />
              <p className="ed-text ed-muted">
                {props.hasPendingImage ? t.hintPlace : t.hintImage}
              </p>
            </>
          )}
          {props.imageError !== '' && (
            <p className="ed-error" role="alert">
              {props.imageError}
            </p>
          )}
        </div>
      </>
    );
  }
  const width = edit.rect.x1 - edit.rect.x0;
  const height = edit.rect.y1 - edit.rect.y0;
  const resize = (nextWidth: number, nextHeight: number): void => {
    props.onUpdate(
      {
        ...edit,
        rect: {
          x0: edit.rect.x0,
          y0: edit.rect.y1 - nextHeight,
          x1: edit.rect.x0 + nextWidth,
          y1: edit.rect.y1,
        },
      },
      true,
    );
  };
  const turn = (by: 90 | 270): void => {
    const rotation = ((edit.rotation + by) % 360) as ImageEdit['rotation'];
    const cx = (edit.rect.x0 + edit.rect.x1) / 2;
    const cy = (edit.rect.y0 + edit.rect.y1) / 2;
    props.onUpdate(
      {
        ...edit,
        rotation,
        rect: { x0: cx - height / 2, y0: cy - width / 2, x1: cx + height / 2, y1: cy + width / 2 },
      },
      false,
    );
  };
  const mm = (points: number): number => millimetres(points);
  const pt = (millimetre: number): number => (millimetre * 72) / 25.4;
  return (
    <>
      <Head
        t={t}
        title={title}
        edit={edit}
        onRemove={props.onRemove}
        onDuplicate={props.onDuplicate}
        onClose={props.onClose}
      />
      {!edit.signature && (
        <div className="ed-sec">
          <ImageChooser label={t.changeImage} onFile={props.onChooseImage} />
          {props.imageError !== '' && (
            <p className="ed-error" role="alert">
              {props.imageError}
            </p>
          )}
        </div>
      )}
      <div className="ed-sec">
        <h3>{t.sizeAndPosition}</h3>
        <div className="row2">
          <NumberField
            label={t.width}
            unit="mm"
            min={2}
            max={2000}
            value={mm(width)}
            onChange={(value) => {
              resize(pt(value), (pt(value) * height) / width);
            }}
          />
          <NumberField
            label={t.height}
            unit="mm"
            min={2}
            max={2000}
            value={mm(height)}
            onChange={(value) => {
              resize((pt(value) * width) / height, pt(value));
            }}
          />
        </div>
        <Range
          label={t.opacity}
          value={edit.opacity}
          onChange={(opacity) => {
            props.onUpdate({ ...edit, opacity }, true);
          }}
        />
        <div className="fld">
          <span className="lbl">{t.rotation}</span>
          <div className="fmt">
            <button
              type="button"
              aria-label={t.rotateLeft}
              onClick={() => {
                turn(270);
              }}
            >
              <span className="ed-flip">
                <Icon name="rotate" size={18} />
              </span>
            </button>
            <button
              type="button"
              aria-label={t.rotateRight}
              onClick={() => {
                turn(90);
              }}
            >
              <Icon name="rotate" size={18} />
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

function WhiteoutPanel(props: PanelProps): React.JSX.Element {
  const { t, selected, summary } = props;
  const id = useId();
  const colourId = useId();
  const edit = selected?.kind === 'whiteout' ? selected : undefined;
  if (edit === undefined) {
    return (
      <>
        <Head t={t} title={t.whiteoutPanel} onClose={props.onClose} />
        <div className="ed-sec">
          <p className="ed-text ed-muted">{t.hintWhiteout}</p>
          <Info>{t.whiteoutNote}</Info>
        </div>
      </>
    );
  }
  const style: TextStyle = edit.text?.style ?? { ...props.textStyle };
  return (
    <>
      <Head
        t={t}
        title={t.whiteoutPanel}
        edit={edit}
        onRemove={props.onRemove}
        onClose={props.onClose}
      />
      <div className="ed-sec">
        <h3>{t.zone}</h3>
        <div className="fld">
          <label htmlFor={colourId}>{t.zoneColour}</label>
          <input
            id={colourId}
            className="ed-colour-input"
            type="color"
            value={hexColour(edit.colour)}
            onChange={(event) => {
              props.onUpdate({ ...edit, colour: colourOfHex(event.target.value) }, true);
            }}
          />
        </div>
        <Info>{t.whiteoutNote}</Info>
      </div>
      <div className="ed-sec">
        <h3>{t.writeInZone}</h3>
        <div className="fld">
          <label htmlFor={id}>{t.text}</label>
          <textarea
            id={id}
            className="inp"
            maxLength={2000}
            value={edit.text?.value ?? ''}
            onChange={(event) => {
              const value = event.target.value;
              props.onUpdate(
                value === ''
                  ? {
                      kind: 'whiteout',
                      id: edit.id,
                      page: edit.page,
                      rect: edit.rect,
                      colour: edit.colour,
                    }
                  : { ...edit, text: { value, style } },
                true,
              );
            }}
          />
        </div>
        <TextSettings
          t={t}
          fonts={summary.fonts}
          style={style}
          onChange={(next) => {
            props.onUpdate(
              { ...edit, text: { value: edit.text?.value ?? '', style: next } },
              false,
            );
          }}
        />
      </div>
    </>
  );
}

function FieldControl({
  field,
  index,
  value,
  t,
  onChange,
}: {
  readonly field: FieldSummary;
  readonly index: number;
  readonly value: FieldValue;
  readonly t: EditorMessages;
  readonly onChange: (value: FieldValue) => void;
}): React.JSX.Element {
  const id = `ed-field-${String(index)}`;
  const label = field.name.split('.').pop() ?? field.name;
  if (field.kind === 'checkbox') {
    return (
      <label className="chk ed-field-row">
        <input
          id={id}
          type="checkbox"
          disabled={field.readOnly}
          checked={value === true}
          onChange={(event) => {
            onChange(event.target.checked);
          }}
        />
        <span>{label}</span>
      </label>
    );
  }
  if (field.kind === 'radio' || field.kind === 'dropdown' || field.kind === 'list') {
    const current =
      typeof value === 'string' ? value : typeof value === 'boolean' ? '' : (value[0] ?? '');
    return (
      <div className="fld ed-field-row">
        <label htmlFor={id}>{label}</label>
        <select
          id={id}
          className="inp"
          disabled={field.readOnly}
          value={current}
          onChange={(event) => {
            onChange(field.kind === 'list' ? [event.target.value] : event.target.value);
          }}
        >
          <option value="">{t.empty}</option>
          {field.options.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      </div>
    );
  }
  const text = typeof value === 'string' ? value : '';
  return (
    <div className="fld ed-field-row">
      <label htmlFor={id}>{label}</label>
      {field.multiline ? (
        <textarea
          id={id}
          className="inp"
          readOnly={field.readOnly}
          placeholder={t.empty}
          value={text}
          maxLength={5000}
          onChange={(event) => {
            onChange(event.target.value);
          }}
        />
      ) : (
        <input
          id={id}
          className="inp"
          readOnly={field.readOnly}
          placeholder={t.empty}
          value={text}
          maxLength={2000}
          onChange={(event) => {
            onChange(event.target.value);
          }}
        />
      )}
    </div>
  );
}

function FormPanel(props: PanelProps): React.JSX.Element {
  const { t, summary, fieldValues } = props;
  const fields = summary.fields.filter((field) => field.kind !== 'other');
  const valueOf = (field: FieldSummary): FieldValue => fieldValues[field.name] ?? field.value;
  const filled = fields.filter((field) => isFilled(valueOf(field))).length;
  return (
    <>
      <Head t={t} title={t.formPanel} onClose={props.onClose} />
      {fields.length === 0 ? (
        <div className="ed-sec">
          <p className="ed-text">{summary.xfa ? t.xfaNote : t.noFields}</p>
        </div>
      ) : (
        <>
          <div className="ed-sec">
            <p className="ed-text">
              <b>{t.filledCount(filled, fields.length)}</b>
            </p>
            <div className="ed-fields">
              {fields.map((field, index) => (
                <FieldControl
                  key={field.name}
                  field={field}
                  index={
                    summary.fields.indexOf(field) === -1 ? index : summary.fields.indexOf(field)
                  }
                  value={valueOf(field)}
                  t={t}
                  onChange={(value) => {
                    props.onField(field.name, value);
                  }}
                />
              ))}
            </div>
            <Info>{t.tabNext}</Info>
          </div>
          <div className="ed-sec">
            <button
              type="button"
              role="switch"
              aria-checked={props.flatten}
              className="ed-switch"
              onClick={() => {
                props.onFlatten(!props.flatten);
              }}
            >
              {t.flatten}
              <span className={`org-switch${props.flatten ? ' is-on' : ''}`} aria-hidden="true" />
            </button>
            <p className="info-line">{t.flattenNote}</p>
            <button type="button" className="pbtn is-wide is-danger" onClick={props.onClearFields}>
              {t.clearFields}
            </button>
          </div>
        </>
      )}
    </>
  );
}

function AnnotatePanel(props: PanelProps): React.JSX.Element {
  const { t, annotate, pageEdits, selected } = props;
  const id = useId();
  const set = (change: Partial<AnnotateSettings>): void => {
    props.onAnnotate({ ...annotate, ...change });
  };
  const note = selected?.kind === 'annotation' && selected.type === 'note' ? selected : undefined;
  const tools: [AnnotateTool, IconName, string][] = [
    ['highlight', 'marker', t.highlight],
    ['underline', 'underline', t.underline],
    ['strike', 'strike', t.strike],
    ['ink', 'pen', t.drawTool],
    ['shape', 'square', t.shape],
    ['note', 'comment', t.comment],
  ];
  const shapes: [ShapeType, IconName, string][] = [
    ['square', 'square', t.rectangle],
    ['circle', 'ellipse', t.ellipse],
    ['line', 'line', t.line],
    ['arrow', 'arrow', t.arrow],
  ];
  const annotations = pageEdits.filter(
    (edit): edit is AnnotationEdit => edit.kind === 'annotation',
  );
  return (
    <>
      <Head t={t} title={t.annotatePanel} onClose={props.onClose} />
      <div className="ed-sec">
        <div className="pbtn-grid">
          {tools.map(([tool, icon, label]) => (
            <button
              key={tool}
              type="button"
              className="pbtn"
              aria-pressed={annotate.tool === tool}
              onClick={() => {
                set({ tool });
              }}
            >
              <Icon name={icon} size={18} />
              {label}
            </button>
          ))}
        </div>
        {annotate.tool === 'shape' && (
          <div className="fmt" role="group" aria-label={t.shape}>
            {shapes.map(([shape, icon, label]) => (
              <button
                key={shape}
                type="button"
                aria-label={label}
                aria-pressed={annotate.shape === shape}
                onClick={() => {
                  set({ shape });
                }}
              >
                <Icon name={icon} size={18} />
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="ed-sec">
        <h3>{t.colour}</h3>
        <Swatches
          label={t.colour}
          colours={MARK_COLOURS}
          names={t.colours}
          value={annotate.colour}
          onChange={(colour) => {
            set({ colour });
          }}
        />
        <Range
          label={t.opacity}
          value={annotate.opacity}
          onChange={(opacity) => {
            set({ opacity });
          }}
        />
        {(annotate.tool === 'ink' || annotate.tool === 'shape') && (
          <NumberField
            label={t.thickness}
            unit="pt"
            min={0.5}
            max={20}
            step={0.5}
            value={annotate.width}
            onChange={(width) => {
              set({ width });
            }}
          />
        )}
      </div>
      {note !== undefined && (
        <div className="ed-sec">
          <div className="fld">
            <label htmlFor={id}>{t.commentText}</label>
            <textarea
              id={id}
              className="inp"
              maxLength={5000}
              value={note.contents ?? ''}
              onChange={(event) => {
                props.onUpdate({ ...note, contents: event.target.value }, true);
              }}
            />
          </div>
        </div>
      )}
      <div className="ed-sec">
        <h3>{t.onThisPage}</h3>
        {annotations.length === 0 ? (
          <p className="ed-text ed-muted">{t.noAnnotations}</p>
        ) : (
          <ul className="ed-list">
            {annotations.map((edit) => {
              const label = t.annotationLabel[edit.type];
              return (
                <li key={edit.id} className={edit.id === selected?.id ? 'is-selected' : undefined}>
                  <Icon name={ANNOTATE_ICONS[edit.type]} size={16} />
                  <span>{label}</span>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={t.removeItem(label)}
                    onClick={() => {
                      props.onRemove(edit.id);
                    }}
                  >
                    <Icon name="trash" size={16} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </>
  );
}

function SelectionPanel(props: PanelProps): React.JSX.Element {
  const { t, selected } = props;
  return (
    <>
      <Head
        t={t}
        title={t.selectedPanel}
        edit={selected}
        onRemove={props.onRemove}
        onClose={props.onClose}
      />
      <div className="ed-sec">
        <p className="ed-text ed-muted">{t.moveHint}</p>
      </div>
    </>
  );
}

/** The settings panel on the right (mock-up screens 2 to 10): what it shows follows the tool. */
export function EditorPanel(props: PanelProps): React.JSX.Element {
  const { selected, tool } = props;
  const body = ((): React.JSX.Element => {
    if (props.replace !== undefined || tool === 'replace') {
      return <ReplacePanel {...props} />;
    }
    if (selected !== undefined) {
      switch (selected.kind) {
        case 'text':
          return <TextPanel {...props} />;
        case 'image':
          return <ImagePanel {...props} />;
        case 'whiteout':
          return <WhiteoutPanel {...props} />;
        case 'annotation':
          return tool === 'annotate' || selected.type === 'note' ? (
            <AnnotatePanel {...props} />
          ) : (
            <SelectionPanel {...props} />
          );
        case 'replace':
          return <SelectionPanel {...props} />;
      }
    }
    switch (tool) {
      case 'addText':
        return <TextPanel {...props} />;
      case 'image':
      case 'signature':
        return <ImagePanel {...props} />;
      case 'whiteout':
        return <WhiteoutPanel {...props} />;
      case 'fill':
        return <FormPanel {...props} />;
      case 'annotate':
        return <AnnotatePanel {...props} />;
      case 'select':
        return <DocumentPanel {...props} />;
    }
  })();
  return body;
}

export type { Colour };
