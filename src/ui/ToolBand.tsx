import { useLayoutEffect, useRef, useState } from 'react';

import type { Tint } from '../app/catalog/Catalog';
import { FavoriteToggle } from '../app/favorites/FavoriteToggle';
import { Icon, type IconName } from './icons';

/** The tint of the family of the tool, the same as in the catalogue (D-046). */
export type ToolBandTint = Tint;

interface ToolBandProps {
  /** Id of the tool in the registry: its favourite is shared by all its aliases. */
  readonly toolId: string;
  /** Name of the tool, in the language of the page: the title of the page. */
  readonly toolName: string;
  /** What the tool does, in one short sentence. */
  readonly description: string;
  readonly icon: IconName;
  /** Colour of the icon square: the tint of the family of the tool (coral for PDF). */
  readonly tint: ToolBandTint;
}

/**
 * The compact dark band on top of every tool page (D-045, D-046): icon, name, what the
 * tool does and its favourite star, on one line, so the tool itself starts high on the
 * screen. The breadcrumb is in the top bar of the site.
 */
export function ToolBand({
  toolId,
  toolName,
  description,
  icon,
  tint,
}: ToolBandProps): React.JSX.Element {
  const inner = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const tight = useTightName(inner, title);
  return (
    <div className={`tool-band${tight ? ' is-tight' : ''}`}>
      <svg className="tool-band-bolt" viewBox="20 12 52 68" aria-hidden="true">
        <path d="M52 14 L22 52 H42 L36 78 L70 38 H50 Z" />
      </svg>
      <div className="tool-band-inner" ref={inner}>
        <span className={`tool-band-icon tool-band-icon-${tint}`}>
          <Icon name={icon} size={22} />
        </span>
        <h1 className="display-title" ref={title}>
          {toolName}
        </h1>
        <p>{description}</p>
        <FavoriteToggle toolId={toolId} toolName={toolName} variant="band" />
      </div>
    </div>
  );
}

/**
 * Whether the name would be cut on its line: the description gives its room first (CSS),
 * then the star drops its label (`is-tight`), so that a long name stays whole in a window
 * just over the phone width with the sidebar open. The label comes back once the band is
 * wide enough again for the name with it.
 */
function useTightName(
  inner: React.RefObject<HTMLDivElement | null>,
  title: React.RefObject<HTMLHeadingElement | null>,
): boolean {
  const [isTight, setTight] = useState(false);
  /** The width of the band from which the name fits with the label, once tight. */
  const roomNeeded = useRef(0);

  useLayoutEffect(() => {
    const band = inner.current;
    const heading = title.current;
    if (band === null || heading === null) return undefined;
    const measure = (): void => {
      setTight((tight) => {
        if (tight) return band.clientWidth < roomNeeded.current;
        const missing = heading.scrollWidth - heading.clientWidth;
        if (missing <= 1) return false;
        roomNeeded.current = band.clientWidth + missing;
        return true;
      });
    };
    measure();
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : undefined;
    observer?.observe(band);
    return () => {
      observer?.disconnect();
    };
  }, [inner, title]);

  return isTight;
}
