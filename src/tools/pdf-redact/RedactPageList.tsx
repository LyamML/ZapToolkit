import { Thumbnail } from '../pdf-editor/PageList';
import type { PageFrame, PdfView } from '../pdf-editor/pdfView';
import type { RedactMessages } from './messages';

interface RedactPageListProps {
  readonly t: RedactMessages;
  readonly view: PdfView;
  readonly frames: readonly PageFrame[];
  readonly page: number;
  readonly open: boolean;
  /** Zones on each page with some, or `undefined` once the file is made. */
  readonly zones: ReadonlyMap<number, number> | undefined;
  /** Pages redrawn as images, once the file is made. */
  readonly images: ReadonlySet<number>;
  readonly onPage: (page: number) => void;
}

/** The pages on the left, with the number of zones each has, then "image" on the new file. */
export function RedactPageList({
  t,
  view,
  frames,
  page,
  open,
  zones,
  images,
  onPage,
}: RedactPageListProps): React.JSX.Element {
  return (
    <nav className={`ed-thumbs${open ? ' is-open' : ''}`} aria-label={t.pages}>
      <p className="ed-thumbs-head">{t.pagesCount(frames.length)}</p>
      <ol className="ed-thumb-list">
        {frames.map((frame, index) => {
          const count = zones?.get(index);
          return (
            <li key={index}>
              <Thumbnail
                view={view}
                page={index}
                frame={frame}
                current={index === page}
                label={t.pageNumber(index + 1)}
                mark={
                  images.has(index)
                    ? { text: t.imageMark, spoken: t.imagePage }
                    : count === undefined
                      ? undefined
                      : { text: String(count), spoken: t.zonesOnPage(count) }
                }
                onClick={() => {
                  onPage(index);
                }}
              />
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
