interface ZapIconProps {
  /** Rendered width and height, in CSS pixels. */
  size: number;
}

/** The Zap mark: a solid bolt in a rounded square. Decorative: the name is always next to it. */
export function ZapIcon({ size }: ZapIconProps): React.JSX.Element {
  return (
    <svg width={size} height={size} viewBox="0 0 92 92" aria-hidden="true" focusable="false">
      <rect width="92" height="92" rx="24" fill="var(--zap-accent)" />
      <path d="M52 14 L22 52 H42 L36 78 L70 38 H50 Z" fill="var(--zap-on-accent)" />
    </svg>
  );
}
