import type { CsvTexts } from './texts';

const LEADING = /^\s+/u;
const TRAILING = /\s+$/u;

/**
 * The text of a cell as the grid and the panel show it (spec § 2.3): an empty cell is a
 * grey « · », a cell of spaces a « ␠ », and spaces at the edge of a value are marked, so
 * that « Nantes » and « ␠Nantes » do not look the same. Always a text node: a cell that
 * holds `<img onerror>` is shown as written. Bidirectional text is isolated by the style.
 */
export function CellText({
  text,
  t,
}: {
  readonly text: string;
  readonly t: CsvTexts;
}): React.JSX.Element {
  if (text === '') {
    return (
      <>
        <span className="cell-mark" aria-hidden="true">
          ·
        </span>
        <span className="visually-hidden">{t.emptyCell}</span>
      </>
    );
  }
  if (text.trim() === '') {
    return (
      <>
        <span className="cell-mark" aria-hidden="true">
          ␠
        </span>
        <span className="visually-hidden">{t.spaceCell}</span>
      </>
    );
  }
  const lead = LEADING.test(text);
  const trail = TRAILING.test(text);
  if (!lead && !trail) return <span className="cell-text">{text}</span>;
  return (
    <span className="cell-text">
      {lead && (
        <span className="cell-edge" aria-hidden="true">
          ␠
        </span>
      )}
      {text.trim()}
      {trail && (
        <span className="cell-edge" aria-hidden="true">
          ␠
        </span>
      )}
    </span>
  );
}
