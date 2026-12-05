import { highlight } from '../catalog/highlight';

/** A text with the words of the filter marked (D-032). */
export function Highlighted({
  text,
  query,
}: {
  readonly text: string;
  readonly query: string;
}): React.JSX.Element {
  return (
    <>
      {highlight(text, query).map((segment, index) =>
        segment.marked ? (
          <mark key={index}>{segment.text}</mark>
        ) : (
          <span key={index}>{segment.text}</span>
        ),
      )}
    </>
  );
}
