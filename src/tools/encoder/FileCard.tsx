import { useEffect, useRef, useState } from 'react';

import type { Locale } from '../../app/i18n/Locale';
import type { DetectedFile } from '../../engines/encoding/FileSignature';
import { Icon } from '../../ui/icons';
import { dimensionsText, fileLine, kindText, sizeText } from './messages';
import type { EncoderTexts } from './texts';

interface PreviewProps {
  readonly bytes: Uint8Array;
  readonly mime: string;
  readonly alt: string;
  readonly onError: () => void;
  readonly onSize: (size: { width: number; height: number }) => void;
}

/**
 * An image shown from a `blob:` address typed by what its bytes are, revoked when the image
 * goes. Only an `<img>` ever reads it: an SVG there runs no script and loads nothing, and no
 * link opens it in a tab (spec § 5).
 */
function Preview({ bytes, mime, alt, onError, onSize }: PreviewProps): React.JSX.Element {
  const image = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const element = image.current;
    if (element === null) return undefined;
    const url = URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: mime }));
    element.src = url;
    return () => {
      element.removeAttribute('src');
      URL.revokeObjectURL(url);
    };
  }, [bytes, mime]);
  return (
    <img
      ref={image}
      alt={alt}
      onError={onError}
      onLoad={(event) => {
        onSize({
          width: event.currentTarget.naturalWidth,
          height: event.currentTarget.naturalHeight,
        });
      }}
    />
  );
}

interface FileCardProps {
  readonly bytes: Uint8Array;
  readonly detected: DetectedFile | undefined;
  readonly name: string;
  readonly t: EncoderTexts;
  readonly locale: Locale;
  /** The decoded file (A5): its facts in a table; the file chosen (A4): one line. */
  readonly decoded: boolean;
}

/** A file: its preview on a checkerboard when it is an image Zap can show, and its facts. */
export function FileCard({
  bytes,
  detected,
  name,
  t,
  locale,
  decoded,
}: FileCardProps): React.JSX.Element {
  const [broken, setBroken] = useState<Uint8Array>();
  const [natural, setNatural] = useState<{
    readonly bytes: Uint8Array;
    readonly size: { width: number; height: number };
  }>();
  const image = detected?.image === true;
  const shown = detected !== undefined && image && detected.previewable && broken !== bytes;
  const read = natural?.bytes === bytes ? natural.size : undefined;
  // The size in the header first; the one the browser read when the header has none.
  const shownDetected =
    detected !== undefined && detected.size === undefined && read !== undefined && image
      ? { ...detected, size: detected.kind === 'svg' ? undefined : read }
      : detected;

  const preview = shown ? (
    <Preview
      bytes={bytes}
      mime={detected.mime}
      alt={decoded ? t.previewAlt : t.previewOf(name)}
      onError={() => {
        setBroken(bytes);
      }}
      onSize={(size) => {
        setNatural({ bytes, size });
      }}
    />
  ) : image ? (
    <p className="enc-no-preview">{t.noPreview}</p>
  ) : (
    <Icon name="file" size={40} />
  );

  return (
    <div className="enc-card">
      <div className={`enc-preview${shown ? ' is-image' : ''}`}>{preview}</div>
      {decoded ? (
        <dl className="enc-facts">
          <dt>{t.card.type}</dt>
          <dd>{kindText(shownDetected, t)}</dd>
          {dimensionsText(shownDetected, t, locale) !== undefined && (
            <>
              <dt>{t.card.size}</dt>
              <dd>{dimensionsText(shownDetected, t, locale)}</dd>
            </>
          )}
          <dt>{t.card.weight}</dt>
          <dd>{sizeText(bytes.length, locale)}</dd>
          <dt>{t.card.name}</dt>
          <dd>{name}</dd>
        </dl>
      ) : (
        <div className="enc-file-name">
          <b>{name}</b>
          <span>{fileLine(shownDetected, bytes.length, t, locale)}</span>
        </div>
      )}
    </div>
  );
}
