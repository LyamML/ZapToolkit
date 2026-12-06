import { useId } from 'react';

import type { TextStyle } from '../../../engines/pdf/edit/EditPlan';
import type { FontSummary } from '../../../engines/pdf/edit/PdfEditorDocument';
import { Icon } from '../../../ui/icons';
import { colourOfHex, hexColour } from '../geometry';
import type { EditorMessages } from '../messages';
import { FontSelect, NumberField, PanelHead, Swatches } from './controls';
import type { PanelProps } from './panelProps';

const TEXT_COLOURS = [
  ['ink', '#1c1a14'],
  ['blue', '#1f3a8a'],
  ['red', '#a1261b'],
  ['green', '#1f7a45'],
  ['white', '#ffffff'],
] as const;

/** Font, size and style of a text: shared by "Add text" and the text of a whiteout area. */
export function TextSettings({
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

/** "Add text" (A5, mock-up screen 4): the settings of the next text, or of the one chosen. */
export function TextPanel(props: PanelProps): React.JSX.Element {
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
      <PanelHead
        t={t}
        title={t.textPanel}
        edit={edit}
        onRemove={props.onRemove}
        onDuplicate={props.onDuplicate}
        onClose={props.onClose}
      />
      <div className="ed-sec">
        {edit !== undefined && (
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
