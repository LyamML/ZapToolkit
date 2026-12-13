import {
  separatorsOf,
  type CodecId,
  type CodecOptionsById,
  type Direction,
  type Separator,
} from '../../engines/encoding/EncodingTypes';
import { Check, Segmented } from '../json-workshop/parts';
import type { EncoderTab } from './aliases';
import type { EncoderSession } from './EncoderSession';
import type { EncoderTexts } from './texts';

/** A labelled choice: the label beside it on a wide screen, above it in the drawer. */
function Choice<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  readonly label: string;
  readonly options: readonly { readonly value: T; readonly label: string }[];
  readonly value: T;
  readonly onChange: (value: T) => void;
}): React.JSX.Element {
  // The group is named by its label for screen readers; the text beside it is for the eyes.
  return (
    <div className="enc-choice">
      <span className="enc-choice-label" aria-hidden="true">
        {label}
      </span>
      <Segmented label={label} options={options} value={value} onChange={onChange} />
    </div>
  );
}

const RADIX: readonly CodecId[] = ['hex', 'binary', 'octal', 'decimal', 'code-points'];

/** Whether a coding has options in this tab and direction (spec 1, « Options »). */
export function hasOptions(codec: CodecId, direction: Direction, tab: EncoderTab): boolean {
  if (tab === 'file') return direction === 'encode';
  if (codec === 'base64') return direction === 'encode';
  if (codec === 'html') return direction === 'encode';
  return codec !== 'base32' && codec !== 'rot13';
}

interface CodecOptionsProps {
  readonly codec: CodecId;
  readonly direction: Direction;
  readonly tab: EncoderTab;
  readonly options: CodecOptionsById;
  readonly session: EncoderSession;
  readonly t: EncoderTexts;
}

/**
 * The options of the coding shown, three controls at most (spec 3): they change with the list
 * and are kept for each coding while the page is open (A1).
 */
export function CodecOptions({
  codec,
  direction,
  tab,
  options,
  session,
  t,
}: CodecOptionsProps): React.JSX.Element | null {
  if (!hasOptions(codec, direction, tab)) return null;
  if (codec === 'base64') {
    const { dataUri, urlSafe } = options.base64;
    return (
      <>
        {tab === 'file' && (
          <Check
            label={t.dataUri}
            checked={dataUri}
            onChange={(checked) => {
              session.setOptions('base64', { dataUri: checked });
            }}
          />
        )}
        {/* A data URI keeps the standard alphabet, what CSS and HTML read: no choice. */}
        {!(tab === 'file' && dataUri) && (
          <Check
            label={t.urlSafe}
            checked={urlSafe}
            onChange={(checked) => {
              session.setOptions('base64', { urlSafe: checked });
            }}
          />
        )}
      </>
    );
  }
  if (RADIX.includes(codec)) {
    const radix = codec as 'hex' | 'binary' | 'octal' | 'decimal' | 'code-points';
    return (
      <>
        <Choice<Separator>
          label={t.separator}
          options={separatorsOf(codec).map((value) => ({ value, label: t.separators[value] }))}
          value={options[radix].separator}
          onChange={(separator) => {
            session.setOptions(radix, { separator });
          }}
        />
        {codec === 'hex' && (
          <Check
            label={t.upper}
            checked={options.hex.upper}
            onChange={(upper) => {
              session.setOptions('hex', { upper });
            }}
          />
        )}
      </>
    );
  }
  if (codec === 'escapes') {
    return (
      <Choice
        label={t.style}
        options={[
          { value: 'u4', label: '\\uXXXX' },
          { value: 'braces', label: '\\u{…}' },
        ]}
        value={options.escapes.style}
        onChange={(style) => {
          session.setOptions('escapes', { style });
        }}
      />
    );
  }
  if (codec === 'url') {
    return direction === 'encode' ? (
      <Choice
        label={t.mode}
        options={(['component', 'uri', 'form'] as const).map((value) => ({
          value,
          label: t.urlModes[value],
        }))}
        value={options.url.mode}
        onChange={(mode) => {
          session.setOptions('url', { mode });
        }}
      />
    ) : (
      <Check
        label={t.plusIsSpace}
        checked={options.url.plusIsSpace}
        onChange={(plusIsSpace) => {
          session.setOptions('url', { plusIsSpace });
        }}
      />
    );
  }
  return (
    <>
      <Check
        label={t.quotes}
        checked={options.html.quotes}
        onChange={(quotes) => {
          session.setOptions('html', { quotes });
        }}
      />
      <Check
        label={t.nonAscii}
        checked={options.html.nonAscii}
        onChange={(nonAscii) => {
          session.setOptions('html', { nonAscii });
        }}
      />
    </>
  );
}
