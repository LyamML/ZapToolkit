import {
  memo,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  type ClipboardEvent,
  type KeyboardEvent,
} from 'react';

import {
  highlightLines,
  type HighlightToken,
  type TokenKind,
} from '../../engines/json/JsonHighlighter';
import { LineIndex, countLines } from '../../engines/json/LineIndex';
import { LargeTextView } from './LargeTextView';
import type { EditorControl } from './workshop';

/**
 * Above this size the text is not coloured, as one element per line would slow typing down:
 * plain text, line numbers kept (spec § 3).
 */
export const HIGHLIGHT_LIMIT = 64 * 1024;

/** Height of a line, in CSS pixels: the same as the stylesheet's. */
const LINE_HEIGHT = 18;

const TOKEN_CLASS: Readonly<Record<TokenKind, string>> = {
  key: 'json-k',
  string: 'json-s',
  number: 'json-n',
  literal: 'json-l',
  punct: 'json-p',
  plain: '',
};

/** What a parent can ask the editor: put the cursor somewhere and show it. */
export interface CodeEditorHandle {
  select(offset: number, length: number): void;
  goToLine(line: number): void;
  /**
   * Puts a text in place of the whole text as one edit of the browser, so that Ctrl Z
   * brings the old one back; false when the browser cannot (the page then sets the text).
   */
  replace(text: string): boolean;
}

/** The part of the text to underline: the fault of an invalid JSON. */
export interface Underline {
  readonly line: number;
  /** From 1. */
  readonly column: number;
  readonly length: number;
}

interface CodeEditorProps {
  readonly value: string;
  /** Missing: the editor is read-only (a result). */
  readonly onChange?: (text: string) => void;
  readonly label: string;
  readonly wrap: boolean;
  readonly underline?: Underline | undefined;
  /** Lines marked as faulty in the margin (a schema error, the JSON fault). */
  readonly errorLines?: ReadonlySet<number>;
  /** Lines holding a value found by the query. */
  readonly matchLines?: ReadonlySet<number>;
  readonly describedBy?: string | undefined;
  readonly invalid?: boolean;
  readonly onUndo?: () => void;
  readonly onRedo?: () => void;
  /** A paste the editor must refuse (too large): return false to stop it. */
  readonly onPasteText?: (text: string) => boolean;
  /** Lines of the text, when the worker counted them (the document): not counted again here. */
  readonly lineCount?: number | undefined;
  /** Where "Go to the error" reaches this editor; only the document's editor has one. */
  readonly control?: EditorControl;
  /** Colours of another language than JSON (generated code). */
  readonly highlight?: (text: string) => HighlightToken[][];
}

/**
 * The JSON editor (D-053 § 3, no CodeMirror): a real `textarea` drawn over its coloured
 * copy, so typing, selecting, the clipboard, spell-off and screen readers all work as in
 * any text field. The colours are React text nodes, never HTML.
 */
export function CodeEditor({
  value,
  onChange,
  label,
  wrap,
  underline,
  errorLines,
  matchLines,
  describedBy,
  invalid = false,
  onUndo,
  onRedo,
  onPasteText,
  lineCount,
  control,
  highlight = highlightLines,
}: CodeEditorProps): React.JSX.Element {
  const area = useRef<HTMLTextAreaElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const shown = useDeferredValue(value);
  const large = value.length > HIGHLIGHT_LIMIT;
  const lines = useMemo(() => (large ? [] : highlight(shown)), [shown, large, highlight]);
  // The document's count comes from the worker: nothing is counted here while typing (U3).
  const ownCount = useMemo(
    () => (large && lineCount === undefined && onChange !== undefined ? countLines(value) : 0),
    [value, large, lineCount, onChange],
  );
  const count = lineCount ?? ownCount;
  const gutter = useMemo(
    () => (large ? Array.from({ length: count }, (_, index) => String(index + 1)).join('\n') : ''),
    [count, large],
  );

  useEffect(() => {
    if (control === undefined) return undefined;
    function showLine(line: number): void {
      const element = scroller.current?.querySelector<HTMLElement>(`[data-line="${String(line)}"]`);
      if (element !== null && element !== undefined) {
        // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- missing in jsdom
        element.scrollIntoView?.({ block: 'center' });
      } else if (scroller.current !== null) {
        scroller.current.scrollTop = Math.max(0, (line - 4) * LINE_HEIGHT);
      }
    }
    const handle: CodeEditorHandle = {
      select(offset: number, length: number) {
        const element = area.current;
        if (element === null) return;
        element.focus({ preventScroll: true });
        element.setSelectionRange(offset, offset + length);
        showLine(new LineIndex(element.value).at(offset).line);
      },
      goToLine(line: number) {
        const element = area.current;
        if (element === null) return;
        const start = new LineIndex(element.value).startOf(line);
        element.focus({ preventScroll: true });
        element.setSelectionRange(start, start);
        showLine(line);
      },
      replace(text: string) {
        const element = area.current;
        const page = element?.ownerDocument;
        // Deprecated, but the only way to an edit the browser can undo; checked after.
        /* eslint-disable @typescript-eslint/no-deprecated -- the only undoable edit */
        if (element === null || page?.execCommand === undefined) return false;
        element.focus({ preventScroll: true });
        element.select();
        if (text === '' && element.value === '') return true;
        const done =
          text === '' ? page.execCommand('delete') : page.execCommand('insertText', false, text);
        /* eslint-enable @typescript-eslint/no-deprecated */
        return done && element.value === text;
      },
    };
    control.attach(handle);
    return () => {
      control.attach(null);
    };
  }, [control]);

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>): void {
    if (onChange === undefined || !(event.ctrlKey || event.metaKey) || event.altKey) {
      return;
    }
    const key = event.key.toLowerCase();
    if (key === 'z' && !event.shiftKey && onUndo !== undefined) {
      event.preventDefault();
      onUndo();
    } else if (((key === 'z' && event.shiftKey) || key === 'y') && onRedo !== undefined) {
      event.preventDefault();
      onRedo();
    }
  }

  function handlePaste(event: ClipboardEvent<HTMLTextAreaElement>): void {
    if (onPasteText !== undefined && !onPasteText(event.clipboardData.getData('text'))) {
      event.preventDefault();
    }
  }

  const textarea = (
    <textarea
      ref={area}
      className="json-code-input"
      value={value}
      readOnly={onChange === undefined}
      onChange={(event) => onChange?.(event.target.value)}
      onKeyDown={handleKeyDown}
      onPaste={handlePaste}
      aria-label={label}
      aria-describedby={describedBy}
      aria-invalid={invalid || undefined}
      spellCheck={false}
      autoCapitalize="off"
      autoComplete="off"
      autoCorrect="off"
      wrap={wrap && !large ? 'soft' : 'off'}
      rows={large ? count : undefined}
    />
  );

  if (large && onChange === undefined) {
    return <LargeTextView value={value} label={label} describedBy={describedBy} />;
  }

  if (large) {
    return (
      <div ref={scroller} className="json-code is-plain">
        <div className="json-code-inner">
          <pre className="json-code-gutter" aria-hidden="true">
            {gutter}
          </pre>
          {textarea}
        </div>
      </div>
    );
  }

  return (
    <div ref={scroller} className={`json-code ${wrap ? 'is-wrap' : 'is-nowrap'}`}>
      <div className="json-code-inner">
        <div className="json-code-lines" aria-hidden="true">
          {lines.map((tokens, index) => {
            const number = index + 1;
            return (
              <CodeLine
                key={index}
                number={number}
                tokens={tokens}
                error={errorLines?.has(number) === true || underline?.line === number}
                match={matchLines?.has(number) === true}
                underline={underline?.line === number ? underline : undefined}
              />
            );
          })}
        </div>
        {textarea}
      </div>
    </div>
  );
}

interface CodeLineProps {
  readonly number: number;
  readonly tokens: readonly HighlightToken[];
  readonly error: boolean;
  readonly match: boolean;
  readonly underline: Underline | undefined;
}

/** One line of the coloured copy; drawn again only when its own tokens change. */
const CodeLine = memo(
  function CodeLine({ number, tokens, error, match, underline }: CodeLineProps): React.JSX.Element {
    const classes = ['json-line', error ? 'is-error' : '', match ? 'is-match' : '']
      .filter((name) => name !== '')
      .join(' ');
    return (
      <div className={classes} data-line={number}>
        <i>{number}</i>
        <span>
          {underline === undefined ? (
            tokens.map((token, index) => <Token key={index} token={token} />)
          ) : (
            <Underlined tokens={tokens} underline={underline} />
          )}
        </span>
      </div>
    );
  },
  (before, after) =>
    before.number === after.number &&
    before.error === after.error &&
    before.match === after.match &&
    before.underline === after.underline &&
    sameTokens(before.tokens, after.tokens),
);

function sameTokens(a: readonly HighlightToken[], b: readonly HighlightToken[]): boolean {
  return (
    a.length === b.length &&
    a.every((token, index) => token.kind === b[index]?.kind && token.text === b[index].text)
  );
}

function Token({ token }: { readonly token: HighlightToken }): React.JSX.Element {
  const className = TOKEN_CLASS[token.kind];
  return className === '' ? <>{token.text}</> : <span className={className}>{token.text}</span>;
}

/** The tokens of the faulty line, the fault itself underlined. */
function Underlined({
  tokens,
  underline,
}: {
  readonly tokens: readonly HighlightToken[];
  readonly underline: Underline;
}): React.JSX.Element {
  const start = underline.column - 1;
  const end = start + Math.max(1, underline.length);
  const pieces: React.JSX.Element[] = [];
  let position = 0;
  tokens.forEach((token, index) => {
    const from = position;
    const to = position + token.text.length;
    position = to;
    const className = TOKEN_CLASS[token.kind];
    const cut = [from, Math.max(from, Math.min(start, to)), Math.max(from, Math.min(end, to)), to];
    [0, 1, 2].forEach((part) => {
      const text = token.text.slice((cut[part] ?? 0) - from, (cut[part + 1] ?? 0) - from);
      if (text !== '') {
        const classes = [className, part === 1 ? 'json-err' : ''].filter((c) => c !== '').join(' ');
        pieces.push(
          <span key={`${String(index)}-${String(part)}`} className={classes || undefined}>
            {text}
          </span>,
        );
      }
    });
  });
  // A fault at the very end of the line (a missing bracket): a mark the caret can show.
  if (start >= position) {
    pieces.push(
      <span key="end" className="json-err">
        {' '}
      </span>,
    );
  }
  return <>{pieces}</>;
}
