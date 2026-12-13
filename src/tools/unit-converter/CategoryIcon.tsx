import type { ReactNode } from 'react';

import type { CategoryId } from '../../engines/units/UnitCatalog';

/** One line icon per category, drawn like those of `src/ui/icons.tsx` (24 × 24, 1.75 stroke). */
const PATHS: Readonly<Record<CategoryId, ReactNode>> = {
  length: (
    <>
      <rect x="3" y="8" width="18" height="8" rx="1.5" />
      <path d="M7 8v3M11 8v4M15 8v3M19 8v2" />
    </>
  ),
  area: (
    <>
      <rect x="4.5" y="4.5" width="15" height="15" rx="1.5" />
      <path d="M4.5 12 12 4.5M7 19.5 19.5 7M14 19.5l5.5-5.5" />
    </>
  ),
  volume: (
    <path d="M8 3.5h8M9.5 3.5v6L5 17.6a2 2 0 0 0 1.8 2.9h10.4a2 2 0 0 0 1.8-2.9L14.5 9.5v-6M7.2 14h9.6" />
  ),
  mass: (
    <>
      <path d="M6.5 8.5h11l2 12h-15z" />
      <circle cx="12" cy="5.5" r="2.5" />
    </>
  ),
  temperature: (
    <>
      <path d="M10 14.5V5a2 2 0 0 1 4 0v9.5a4 4 0 1 1-4 0z" />
      <path d="M12 9v7.5" />
    </>
  ),
  speed: (
    <>
      <path d="M4.5 17.5a8 8 0 1 1 15 0" />
      <path d="M12 15l4-5" />
      <circle cx="12" cy="15.5" r="1" />
    </>
  ),
  time: (
    <path d="M6.5 3.5h11M6.5 20.5h11M8 3.5V6a4 4 0 0 0 1.6 3.2L12 11l2.4-1.8A4 4 0 0 0 16 6V3.5M8 20.5V18a4 4 0 0 1 1.6-3.2L12 13l2.4 1.8A4 4 0 0 1 16 18v2.5" />
  ),
  data: (
    <>
      <ellipse cx="12" cy="6" rx="7" ry="2.5" />
      <path d="M5 6v12c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5V6M5 12c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5" />
    </>
  ),
  pressure: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 12l4-4M8 16.5h8" />
    </>
  ),
  energy: <path d="M13 3.5 6 13.5h5.5l-1 7 7-10H12z" />,
  angle: <path d="M4 19.5h16M4 19.5 15 5.5M10 19.5a6 6 0 0 0-2.3-4.7" />,
  fuel: (
    <path d="M5 20.5V5a1.5 1.5 0 0 1 1.5-1.5h6A1.5 1.5 0 0 1 14 5v15.5M3.5 20.5h12M5 10h9M14 8.5l3 2.5v6.5a1.5 1.5 0 0 0 3 0V8l-2.5-2.5" />
  ),
};

/** The decorative icon of a category: the name next to it says what it is. */
export function CategoryIcon({
  category,
  size,
}: {
  readonly category: CategoryId;
  readonly size: number;
}): React.JSX.Element {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {PATHS[category]}
    </svg>
  );
}
