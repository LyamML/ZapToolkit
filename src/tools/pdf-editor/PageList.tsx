import { useEffect, useRef } from 'react';

import { Link } from '../../app/router/Link';
import type { EditorMessages } from './messages';
import type { PageFrame, PdfView } from './pdfView';

/** A small mark on a thumbnail: what it shows, and what a screen reader hears instead. */
export interface ThumbnailMark {
  readonly text: string;
  readonly spoken: string;
}

interface ThumbnailProps {
  readonly view: PdfView;
  readonly page: number;
  readonly frame: PageFrame;
  readonly current: boolean;
  /** "Page 3", as a screen reader hears it. */
  readonly label: string;
  readonly mark: ThumbnailMark | undefined;
  readonly onClick: () => void;
}

const THUMB_WIDTH = 84;

/** A page in the list on the left, drawn when it comes into view. */
export function Thumbnail({
  view,
  page,
  frame,
  current,
  label,
  mark,
  onClick,
}: ThumbnailProps): React.JSX.Element {
  const canvas = useRef<HTMLCanvasElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const element = canvas.current;
    const target = button.current;
    if (element === null || target === null) {
      return undefined;
    }
    let done = false;
    const draw = (): void => {
      if (!done) {
        done = true;
        view.render(page, element, THUMB_WIDTH / frame.width).catch(() => undefined);
      }
    };
    if (typeof IntersectionObserver !== 'function') {
      draw();
      return undefined;
    }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        draw();
        observer.disconnect();
      }
    });
    observer.observe(target);
    return () => {
      observer.disconnect();
    };
  }, [view, page, frame.width]);
  return (
    <button
      ref={button}
      type="button"
      className="ed-thumb"
      aria-current={current}
      onClick={onClick}
    >
      <canvas
        ref={canvas}
        className="ed-thumb-canvas"
        style={{ width: THUMB_WIDTH, height: (THUMB_WIDTH * frame.height) / frame.width }}
        aria-hidden="true"
      />
      <span className="visually-hidden">{label}</span>
      <span aria-hidden="true">{page + 1}</span>
      {mark !== undefined && (
        <span className="ed-thumb-mark">
          <span aria-hidden="true">{mark.text}</span>
          <span className="visually-hidden">, {mark.spoken}</span>
        </span>
      )}
    </button>
  );
}

interface PageListProps {
  readonly t: EditorMessages;
  readonly view: PdfView;
  readonly frames: readonly PageFrame[];
  readonly page: number;
  readonly open: boolean;
  /** Pages with at least one change. */
  readonly edited: ReadonlySet<number>;
  readonly onPage: (page: number) => void;
}

/** The pages of the document on the left, and the way to the tool that reorders them. */
export function PageList({
  t,
  view,
  frames,
  page,
  open,
  edited,
  onPage,
}: PageListProps): React.JSX.Element {
  return (
    <nav className={`ed-thumbs${open ? ' is-open' : ''}`} aria-label={t.pages}>
      <p className="ed-thumbs-head">{t.pagesCount(frames.length)}</p>
      <ol className="ed-thumb-list">
        {frames.map((frame, index) => (
          <li key={index}>
            <Thumbnail
              view={view}
              page={index}
              frame={frame}
              current={index === page}
              label={t.pageNumber(index + 1)}
              mark={edited.has(index) ? { text: '●', spoken: t.edited } : undefined}
              onClick={() => {
                onPage(index);
              }}
            />
          </li>
        ))}
      </ol>
      <Link className="ed-thumbs-link" to="/pdf/organize">
        {t.reorder}
      </Link>
    </nav>
  );
}
