import { useEffect, useRef, useState } from 'react';

import type { ThumbnailRenderer } from './thumbnails';

interface PageThumbnailProps {
  readonly renderer: ThumbnailRenderer;
  readonly sourceId: string;
  readonly file: Blob;
  readonly pageIndex: number;
}

/** A page preview, drawn only once it scrolls into view. Decorative: the card has a name. */
export function PageThumbnail({
  renderer,
  sourceId,
  file,
  pageIndex,
}: PageThumbnailProps): React.JSX.Element {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<'waiting' | 'drawn' | 'failed'>('waiting');

  useEffect(() => {
    const element = canvas.current;
    if (element === null) {
      return undefined;
    }
    let cancelled = false;
    const draw = (): void => {
      renderer.render(sourceId, file, pageIndex, element).then(
        () => {
          if (!cancelled) setState('drawn');
        },
        () => {
          if (!cancelled) setState('failed');
        },
      );
    };
    if (typeof IntersectionObserver === 'undefined') {
      draw();
      return () => {
        cancelled = true;
      };
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          observer.disconnect();
          draw();
        }
      },
      { rootMargin: '200px' },
    );
    observer.observe(element);
    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, [renderer, sourceId, file, pageIndex]);

  return (
    <div className={`thumbnail is-${state}`} aria-hidden="true">
      <canvas ref={canvas} />
      {state !== 'drawn' && <span className="thumbnail-number">{pageIndex + 1}</span>}
    </div>
  );
}
