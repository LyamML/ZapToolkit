interface ZapIconProps {
  /** Rendered width and height, in CSS pixels. */
  readonly size: number;
  /** `header`: the brighter yellow used on the dark site header. */
  readonly tone?: 'page' | 'header';
}

/** The Zap mark: a solid bolt in a rounded square. Decorative: the name is always next to it. */
export function ZapIcon({ size, tone = 'page' }: ZapIconProps): React.JSX.Element {
  const onHeader = tone === 'header';
  return (
    <svg width={size} height={size} viewBox="0 0 92 92" aria-hidden="true" focusable="false">
      <rect
        width="92"
        height="92"
        rx="24"
        fill={onHeader ? 'var(--zap-header-accent)' : 'var(--zap-accent)'}
      />
      <path
        d="M52 14 L22 52 H42 L36 78 L70 38 H50 Z"
        fill={onHeader ? 'var(--zap-header-on-accent)' : 'var(--zap-on-accent)'}
      />
    </svg>
  );
}
