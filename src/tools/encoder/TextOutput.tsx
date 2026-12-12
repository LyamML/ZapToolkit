import { useMemo } from 'react';

import { isInvisible } from '../../engines/encoding/Utf8';
import { LargeTextView } from '../json-workshop/LargeTextView';

/** Above this size the output is drawn by window, as in the other tools (A9, D-066 § 7). */
export const LARGE_OUTPUT = 64 * 1024;
/** A long line is cut for the view only: a Base64 of 20 MB is one line. */
const FOLD = 120;

/** `U+202E` */
function codeOf(char: string): string {
  return `U+${(char.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, '0')}`;
}

/** The lines of a long text, cut every 120 characters for the view (never for Copy or Save). */
export function folded(text: string): string {
  return text
    .split('\n')
    .map((line) =>
      line.length <= FOLD
        ? line
        : Array.from({ length: Math.ceil(line.length / FOLD) }, (_, index) =>
            line.slice(index * FOLD, (index + 1) * FOLD),
          ).join('\n'),
    )
    .join('\n');
}

/** Runs of a text: the visible ones as they are, each invisible character apart. */
export function runsOf(text: string): readonly { readonly text: string; readonly mark: boolean }[] {
  const runs: { text: string; mark: boolean }[] = [];
  let plain = '';
  for (const char of text) {
    if (isInvisible(char)) {
      if (plain !== '') runs.push({ text: plain, mark: false });
      plain = '';
      runs.push({ text: char, mark: true });
    } else {
      plain += char;
    }
  }
  if (plain !== '') runs.push({ text: plain, mark: false });
  return runs;
}

interface TextOutputProps {
  readonly value: string;
  readonly label: string;
  /** The text holds invisible characters: each one is shown by a mark (spec § 5). */
  readonly marks: boolean;
  readonly markLabel: (code: string) => string;
  readonly describedBy?: string | undefined;
}

/**
 * The output, always as text: a read-only field, or a view drawn by window when it is long.
 * Never HTML: a decoded `<script>` is characters on the screen (spec § 5). With invisible
 * characters (bidi, zero width), each one is wrapped and named by a mark; the mark is not
 * part of the text, and the bidi characters act only inside their own mark.
 */
export function TextOutput({
  value,
  label,
  marks,
  markLabel,
  describedBy,
}: TextOutputProps): React.JSX.Element {
  const large = value.length > LARGE_OUTPUT;
  const shown = useMemo(() => (large ? folded(value) : value), [large, value]);
  const runs = useMemo(() => (marks && !large ? runsOf(value) : []), [marks, large, value]);
  if (large) {
    return <LargeTextView value={shown} label={label} describedBy={describedBy} />;
  }
  if (marks) {
    return (
      <div
        className="enc-text enc-marked"
        role="textbox"
        aria-readonly="true"
        aria-multiline="true"
        aria-label={label}
        aria-describedby={describedBy}
        tabIndex={0}
      >
        {runs.map((run, index) =>
          run.mark ? (
            <span
              key={index}
              className="enc-mark"
              data-code={codeOf(run.text)}
              title={markLabel(codeOf(run.text))}
            >
              {run.text}
            </span>
          ) : (
            run.text
          ),
        )}
      </div>
    );
  }
  return (
    <textarea
      className="enc-text"
      value={value}
      readOnly
      aria-label={label}
      aria-describedby={describedBy}
      spellCheck={false}
    />
  );
}
