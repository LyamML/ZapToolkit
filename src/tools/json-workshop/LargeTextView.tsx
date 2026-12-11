import { useEffect, useMemo, useRef, useState } from 'react';

import { LineIndex } from '../../engines/json/LineIndex';

/** Height of a line, in CSS pixels: the same as the stylesheet's. */
export const VIEW_LINE_HEIGHT = 18;
/** Lines drawn above and below what is seen, so a quick scroll never shows a blank. */
const OVERSCAN = 30;
/** Height assumed before the box is measured (and where nothing can be measured). */
const DEFAULT_HEIGHT = 800;

interface LargeTextViewProps {
  readonly value: string;
  readonly label: string;
  readonly describedBy?: string | undefined;
}

/**
 * A long text, read only: only the lines in view are in the page. A text field that holds
 * several megabytes lays out all of them each time it changes; this one stays quick.
 */
export function LargeTextView({
  value,
  label,
  describedBy,
}: LargeTextViewProps): React.JSX.Element {
  const box = useRef<HTMLDivElement>(null);
  const index = useMemo(() => new LineIndex(value), [value]);
  const count = index.lineCount;
  const [row, setRow] = useState(0);
  const [height, setHeight] = useState(DEFAULT_HEIGHT);

  useEffect(() => {
    const element = box.current;
    if (element === null) return undefined;
    setHeight(element.clientHeight > 0 ? element.clientHeight : DEFAULT_HEIGHT);
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(() => {
      setHeight(element.clientHeight > 0 ? element.clientHeight : DEFAULT_HEIGHT);
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, []);

  // A new text may be shorter than the scroll position.
  const seen = Math.min(row, Math.max(0, count - 1));
  const first = Math.max(0, seen - OVERSCAN);
  const last = Math.min(count, seen + Math.ceil(height / VIEW_LINE_HEIGHT) + OVERSCAN);
  const from = index.startOf(first + 1);
  const to = last >= count ? value.length : index.startOf(last + 1) - 1;
  const numbers = useMemo(
    () => Array.from({ length: last - first }, (_, i) => String(first + i + 1)).join('\n'),
    [first, last],
  );

  return (
    <div
      ref={box}
      className="json-code is-plain is-view"
      role="textbox"
      aria-readonly="true"
      aria-multiline="true"
      tabIndex={0}
      aria-label={label}
      aria-describedby={describedBy}
      onScroll={(event) => {
        setRow(Math.floor(event.currentTarget.scrollTop / VIEW_LINE_HEIGHT));
      }}
    >
      <div className="json-code-inner" style={{ height: count * VIEW_LINE_HEIGHT + 20 }}>
        <div className="json-code-window" style={{ top: 10 + first * VIEW_LINE_HEIGHT }}>
          <pre className="json-code-gutter" aria-hidden="true">
            {numbers}
          </pre>
          <pre className="json-code-text">{value.slice(from, to)}</pre>
        </div>
      </div>
    </div>
  );
}
