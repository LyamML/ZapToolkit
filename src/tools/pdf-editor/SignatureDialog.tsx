import { useEffect, useRef, useState } from 'react';

import { useMessages } from '../../app/i18n/translations';
import { Icon } from '../../ui/icons';
import { useModalDialog } from '../../ui/useModalDialog';
import { checkImageBytes, IMAGE_LIMITS, ImageFileError } from './imageFiles';
import { messages } from './messages';

type Mode = 'draw' | 'type' | 'import';
type Ink = 'black' | 'blue';

const INKS: Readonly<Record<Ink, string>> = { black: '#1c1a14', blue: '#1d3f8f' };
const PAD_WIDTH = 472;
const PAD_HEIGHT = 168;
/** The handwriting font Zap serves (Caveat, OFL), loaded only when a name is typed (D-059). */
const TYPED_FONT = '56px "Zap Caveat"';

interface SignatureDialogProps {
  readonly open: boolean;
  readonly saved: string | undefined;
  readonly onClose: () => void;
  /** A PNG data URL, transparent around the ink; `keep` asks to store it in this browser. */
  readonly onPlace: (png: string, keep: boolean) => void;
  readonly onForget: () => void;
  /** Where the focus goes back when the window closes. */
  readonly returnFocusTo?: HTMLElement | null | undefined;
}

/** The pixels of the pad as a PNG cut to the ink, or `undefined` when nothing is drawn. */
function trimmedPng(canvas: HTMLCanvasElement): string | undefined {
  const context = canvas.getContext('2d');
  if (context === null) {
    return undefined;
  }
  const { width, height } = canvas;
  const data = context.getImageData(0, 0, width, height).data;
  let left = width;
  let right = -1;
  let top = height;
  let bottom = -1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if ((data[(y * width + x) * 4 + 3] ?? 0) > 8) {
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
    }
  }
  if (right < 0) {
    return undefined;
  }
  const margin = 4;
  const out = document.createElement('canvas');
  out.width = right - left + 1 + margin * 2;
  out.height = bottom - top + 1 + margin * 2;
  out
    .getContext('2d')
    ?.drawImage(
      canvas,
      left - margin,
      top - margin,
      out.width,
      out.height,
      0,
      0,
      out.width,
      out.height,
    );
  return out.toDataURL('image/png');
}

/** An imported image with its near-white background made transparent (A7). */
async function importedPng(file: File, canvas: HTMLCanvasElement): Promise<boolean> {
  const bitmap = await createImageBitmap(file);
  const context = canvas.getContext('2d');
  if (context === null) {
    bitmap.close();
    return false;
  }
  const scale = Math.min(1, canvas.width / bitmap.width, canvas.height / bitmap.height);
  const width = bitmap.width * scale;
  const height = bitmap.height * scale;
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.drawImage(
    bitmap,
    (canvas.width - width) / 2,
    (canvas.height - height) / 2,
    width,
    height,
  );
  bitmap.close();
  const image = context.getImageData(0, 0, canvas.width, canvas.height);
  const pixels = image.data;
  for (let index = 0; index < pixels.length; index += 4) {
    const light = Math.min(pixels[index] ?? 0, pixels[index + 1] ?? 0, pixels[index + 2] ?? 0);
    if (light > 225) {
      pixels[index + 3] = 0;
    }
  }
  context.putImageData(image, 0, 0);
  return true;
}

/**
 * "Your signature" (A7, A8): draw, type or import, black or blue ink, kept in this browser
 * only when the box is checked (unchecked by default, D-058 § 5).
 */
export function SignatureDialog({
  open,
  saved,
  onClose,
  onPlace,
  onForget,
  returnFocusTo,
}: SignatureDialogProps): React.JSX.Element | null {
  const t = useMessages(messages);
  const dialog = useModalDialog({ open, onClose, returnFocusTo });
  const pad = useRef<HTMLCanvasElement>(null);
  const drawing = useRef<{ x: number; y: number } | null>(null);
  const [mode, setMode] = useState<Mode>('draw');
  const [ink, setInk] = useState<Ink>('black');
  const [name, setName] = useState('');
  const [keep, setKeep] = useState(false);
  const [hasInk, setHasInk] = useState(false);
  const [error, setError] = useState('');
  const [fontReady, setFontReady] = useState(false);

  // The handwriting font is fetched the first time the Type mode is used, not before.
  useEffect(() => {
    if (mode !== 'type' || fontReady) {
      return undefined;
    }
    let current = true;
    // Without the Font Loading API (old browsers, tests), the font comes with its first use.
    const load =
      typeof document.fonts === 'undefined'
        ? Promise.resolve()
        : document.fonts.load(TYPED_FONT).then(() => undefined);
    load.then(
      () => {
        if (current) {
          setFontReady(true);
        }
      },
      () => {
        if (current) {
          setFontReady(true);
        }
      },
    );
    return () => {
      current = false;
    };
  }, [mode, fontReady]);

  // Typed: the name is drawn in the handwriting font; the pad is the single source of the PNG.
  useEffect(() => {
    const canvas = pad.current;
    const context = canvas?.getContext('2d');
    if (mode !== 'type' || canvas === null || context === null || context === undefined) {
      return;
    }
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = INKS[ink];
    context.font = `${TYPED_FONT}, cursive`;
    context.textBaseline = 'middle';
    context.textAlign = 'center';
    context.fillText(name, canvas.width / 2, canvas.height / 2, canvas.width - 24);
    setHasInk(name.trim() !== '');
  }, [mode, name, ink, fontReady]);

  if (!open) {
    return null;
  }

  function clearPad(): void {
    const canvas = pad.current;
    canvas?.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
    setHasInk(false);
    setName('');
  }

  function switchMode(next: Mode): void {
    clearPad();
    setError('');
    setMode(next);
  }

  function point(event: React.PointerEvent<HTMLCanvasElement>): { x: number; y: number } {
    const box = event.currentTarget.getBoundingClientRect();
    return {
      x: ((event.clientX - box.left) / box.width) * event.currentTarget.width,
      y: ((event.clientY - box.top) / box.height) * event.currentTarget.height,
    };
  }

  function strokeTo(event: React.PointerEvent<HTMLCanvasElement>): void {
    const from = drawing.current;
    const context = event.currentTarget.getContext('2d');
    if (from === null || context === null) {
      return;
    }
    const to = point(event);
    context.strokeStyle = INKS[ink];
    context.lineWidth = 3;
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.beginPath();
    context.moveTo(from.x, from.y);
    context.lineTo(to.x, to.y);
    context.stroke();
    drawing.current = to;
    setHasInk(true);
  }

  function place(): void {
    const png = pad.current === null ? undefined : trimmedPng(pad.current);
    if (png !== undefined) {
      onPlace(png, keep);
    }
  }

  return (
    <dialog ref={dialog} className="modal ed-sign-dialog" aria-labelledby="ed-sign-title">
      <div className="modal-head">
        <h2 id="ed-sign-title">{t.signatureTitle}</h2>
        <button type="button" className="icon-button" aria-label={t.close} onClick={onClose}>
          <Icon name="close" size={18} />
        </button>
      </div>
      {saved !== undefined && (
        <div className="ed-sign-saved">
          <button
            type="button"
            className="ed-sign-saved-use"
            onClick={() => {
              onPlace(saved, true);
            }}
          >
            <img src={saved} alt={t.savedSignature} />
          </button>
          <button
            type="button"
            className="icon-button"
            aria-label={t.forgetSignature}
            onClick={onForget}
          >
            <Icon name="close" size={16} />
          </button>
        </div>
      )}
      <div className="seg" role="group" aria-label={t.signatureTitle}>
        {(['draw', 'type', 'import'] as const).map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={mode === option}
            onClick={() => {
              switchMode(option);
            }}
          >
            {option === 'draw' ? t.draw : option === 'type' ? t.type : t.importImage}
          </button>
        ))}
      </div>
      {mode === 'type' && (
        <label className="fld">
          <span className="lbl">{t.typeName}</span>
          <input
            className="inp"
            value={name}
            maxLength={60}
            onChange={(event) => {
              setName(event.target.value);
            }}
          />
        </label>
      )}
      {mode === 'import' && (
        <label className="btn btn-ghost btn-small ed-sign-import">
          <Icon name="upload" size={18} />
          {t.importChoose}
          <input
            className="visually-hidden"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file === undefined || pad.current === null) {
                return;
              }
              if (file.size > IMAGE_LIMITS.signatureBytes) {
                setError(t.signatureTooLarge);
                return;
              }
              setError('');
              const canvas = pad.current;
              // The type and the size come from the bytes before anything decodes them (E10).
              file
                .arrayBuffer()
                .then((buffer) => {
                  checkImageBytes(new Uint8Array(buffer));
                  return importedPng(file, canvas);
                })
                .then(setHasInk, (caught: unknown) => {
                  setError(
                    caught instanceof ImageFileError && caught.reason === 'too-many-pixels'
                      ? t.imageTooManyPixels
                      : t.notAnImage,
                  );
                });
            }}
          />
        </label>
      )}
      <canvas
        ref={pad}
        className={`ed-sign-pad${mode === 'draw' ? ' is-draw' : ''}`}
        width={PAD_WIDTH}
        height={PAD_HEIGHT}
        // A picture for screen readers: typing or importing the signature needs no pointer.
        // eslint-disable-next-line jsx-a11y/no-interactive-element-to-noninteractive-role
        role="img"
        aria-label={t.drawHere}
        onPointerDown={(event) => {
          if (mode === 'draw') {
            event.currentTarget.setPointerCapture(event.pointerId);
            drawing.current = point(event);
          }
        }}
        onPointerMove={(event) => {
          if (mode === 'draw') {
            strokeTo(event);
          }
        }}
        onPointerUp={() => {
          drawing.current = null;
        }}
      />
      {error !== '' && (
        <p className="ed-error" role="alert">
          {error}
        </p>
      )}
      <div className="ed-sign-row">
        <button type="button" className="btn btn-ghost btn-small" onClick={clearPad}>
          <Icon name="eraser" size={16} />
          {t.clear}
        </button>
        <span className="ed-sign-ink" role="group" aria-label={t.ink}>
          <span aria-hidden="true">{t.ink}</span>
          {(['black', 'blue'] as const).map((option) => (
            <button
              key={option}
              type="button"
              className={`sw sw-${option}`}
              aria-pressed={ink === option}
              aria-label={option === 'black' ? t.black : t.blue}
              onClick={() => {
                setInk(option);
              }}
            />
          ))}
        </span>
      </div>
      <label className="chk">
        <input
          type="checkbox"
          checked={keep}
          onChange={(event) => {
            setKeep(event.target.checked);
          }}
        />
        <span>{t.keepSignature}</span>
      </label>
      <p className="ed-sign-note">{t.signatureNote}</p>
      <div className="modal-foot">
        <button type="button" className="btn btn-ghost" onClick={onClose}>
          {t.cancel}
        </button>
        <button type="button" className="btn btn-accent" disabled={!hasInk} onClick={place}>
          {t.placeSignature}
        </button>
      </div>
    </dialog>
  );
}
