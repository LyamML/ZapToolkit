import { useId, useState } from 'react';

import type { ImageEdit } from '../../../engines/pdf/edit/EditPlan';
import { Icon } from '../../../ui/icons';
import { millimetres } from '../geometry';
import { NumberField, PanelHead, Range } from './controls';
import type { PanelProps } from './panelProps';

function ImageChooser({
  label,
  onFile,
}: {
  readonly label: string;
  readonly onFile: (file: File) => void;
}): React.JSX.Element {
  return (
    <label className="btn btn-ghost btn-small ed-image-choose">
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

const toPoints = (millimetre: number): number => (millimetre * 72) / 25.4;

/** "Image" and "Signature" (A6, A7, mock-up screens 5 and 6). */
export function ImagePanel(props: PanelProps): React.JSX.Element {
  const { t, selected } = props;
  const ratioId = useId();
  const [keepRatio, setKeepRatio] = useState(true);
  const edit: ImageEdit | undefined = selected?.kind === 'image' ? selected : undefined;
  const signature = edit?.signature === true || (edit === undefined && props.tool === 'signature');
  const title = signature ? t.signature : t.imagePanel;
  const error =
    props.imageError === '' ? null : (
      <p className="ed-error" role="alert">
        {props.imageError}
      </p>
    );
  if (edit === undefined) {
    return (
      <>
        <PanelHead t={t} title={title} onClose={props.onClose} />
        <div className="ed-sec">
          {signature ? (
            <button type="button" className="btn btn-ink btn-small" onClick={props.onSignature}>
              <Icon name="sign" size={18} />
              {t.createSignature}
            </button>
          ) : (
            <ImageChooser label={t.chooseImage} onFile={props.onChooseImage} />
          )}
          {error}
        </div>
      </>
    );
  }
  const width = edit.rect.x1 - edit.rect.x0;
  const height = edit.rect.y1 - edit.rect.y0;
  const info = edit.signature ? undefined : props.imageInfo(edit.bytes);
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
      false,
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
  return (
    <>
      <PanelHead
        t={t}
        title={title}
        edit={edit}
        onRemove={props.onRemove}
        onDuplicate={props.onDuplicate}
        onClose={props.onClose}
      />
      {!edit.signature && (
        <div className="ed-sec">
          {info !== undefined && (
            <p className="ed-image-file">
              <span className="visually-hidden">{t.imageFile}</span>
              <b>{info.name}</b>
              <span className="ed-muted">{t.imagePixels(info.width, info.height)}</span>
            </p>
          )}
          <ImageChooser label={t.changeImage} onFile={props.onChooseImage} />
          {error}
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
            value={millimetres(width)}
            onChange={(value) => {
              const next = toPoints(value);
              resize(next, keepRatio ? (next * height) / width : height);
            }}
          />
          <NumberField
            label={t.height}
            unit="mm"
            min={2}
            max={2000}
            value={millimetres(height)}
            onChange={(value) => {
              const next = toPoints(value);
              resize(keepRatio ? (next * width) / height : width, next);
            }}
          />
        </div>
        <label className="chk" htmlFor={ratioId}>
          <input
            id={ratioId}
            type="checkbox"
            checked={keepRatio}
            onChange={(event) => {
              setKeepRatio(event.target.checked);
            }}
          />
          <span>{t.keepRatio}</span>
        </label>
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
