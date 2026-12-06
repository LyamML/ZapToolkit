import { useId, useState } from 'react';

import type { TextStyle } from '../../../engines/pdf/edit/EditPlan';
import { colourOfHex, hexColour } from '../geometry';
import { Info, PanelHead } from './controls';
import type { PanelProps } from './panelProps';
import { TextSettings } from './TextPanel';

/** "Whiteout" (A9, mock-up screen 7): the area, its colour and the text written in it. */
export function WhiteoutPanel(props: PanelProps): React.JSX.Element {
  const { t, selected, summary } = props;
  const id = useId();
  const colourId = useId();
  const edit = selected?.kind === 'whiteout' ? selected : undefined;
  // The area takes the colour of the page; "Other" lets the user pick one.
  const [other, setOther] = useState(false);
  if (edit === undefined) {
    return (
      <>
        <PanelHead t={t} title={t.whiteoutPanel} onClose={props.onClose} />
        <div className="ed-sec">
          <Info>{t.whiteoutNote}</Info>
        </div>
      </>
    );
  }
  const style: TextStyle = edit.text?.style ?? { ...props.textStyle };
  return (
    <>
      <PanelHead
        t={t}
        title={t.whiteoutPanel}
        edit={edit}
        onRemove={props.onRemove}
        onClose={props.onClose}
      />
      <div className="ed-sec">
        <h3>{t.zone}</h3>
        <div className="fld">
          <span className="lbl">{t.zoneColour}</span>
          <div className="seg" role="group" aria-label={t.zoneColour}>
            <button
              type="button"
              aria-pressed={!other}
              onClick={() => {
                setOther(false);
                props.onPageBackground(edit);
              }}
            >
              {t.pageBackground}
            </button>
            <button
              type="button"
              aria-pressed={other}
              onClick={() => {
                setOther(true);
              }}
            >
              {t.otherColour}
            </button>
          </div>
        </div>
        {other && (
          <div className="fld">
            <label htmlFor={colourId}>{t.colour}</label>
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
        )}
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
