import { Icon, type IconName } from '../../ui/icons';
import type { RedactMessages } from './messages';

export type RedactTool = 'select' | 'zone' | 'search';

const TOOLS: readonly (readonly [RedactTool, IconName])[] = [
  ['select', 'cursor'],
  ['zone', 'redact'],
  ['search', 'search'],
];

interface RedactToolBarProps {
  readonly t: RedactMessages;
  /** `undefined` while the tools are locked (the file is made): none is pressed. */
  readonly tool: RedactTool | undefined;
  readonly hint: string;
  /** The file is made: nothing more is marked. */
  readonly disabled: boolean;
  readonly onChoose: (tool: RedactTool) => void;
}

/** The toolbar above the page: one tab stop, the arrows go from tool to tool. */
export function RedactToolBar({
  t,
  tool,
  hint,
  disabled,
  onChoose,
}: RedactToolBarProps): React.JSX.Element {
  const labels: Readonly<Record<RedactTool, string>> = {
    select: t.select,
    zone: t.drawZone,
    search: t.search,
  };
  return (
    <div
      className="ed-tools"
      role="toolbar"
      aria-label={t.toolbar}
      onKeyDown={(event) => {
        if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') {
          return;
        }
        const buttons = Array.from(
          event.currentTarget.querySelectorAll<HTMLButtonElement>('.ed-tool:not(:disabled)'),
        );
        const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
        const step = event.key === 'ArrowRight' ? 1 : -1;
        buttons[(index + step + buttons.length) % buttons.length]?.focus();
        event.preventDefault();
      }}
    >
      {TOOLS.map(([name, icon]) => (
        <button
          key={name}
          type="button"
          className="ed-tool"
          data-tool={name}
          disabled={disabled}
          aria-pressed={tool === name}
          tabIndex={tool === name || (tool === undefined && name === 'select') ? 0 : -1}
          onClick={() => {
            onChoose(name);
          }}
        >
          <Icon name={icon} size={20} />
          <span>{labels[name]}</span>
        </button>
      ))}
      <p className="ed-hint">{hint}</p>
    </div>
  );
}
