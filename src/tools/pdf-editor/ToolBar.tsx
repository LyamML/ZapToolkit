import { Icon, type IconName } from '../../ui/icons';
import type { EditorToolName } from './aliases';
import type { EditorMessages } from './messages';

const TOOLS: readonly (readonly [EditorToolName, IconName])[] = [
  ['select', 'cursor'],
  ['replace', 'replaceText'],
  ['addText', 'addText'],
  ['image', 'image'],
  ['signature', 'sign'],
  ['whiteout', 'whiteout'],
  ['fill', 'form'],
  ['annotate', 'marker'],
];

interface ToolButtonsProps {
  readonly t: EditorMessages;
  readonly tool: EditorToolName;
  /** In the phone sheet every button takes the focus; in the toolbar, only the one in use. */
  readonly inSheet: boolean;
  readonly onChoose: (tool: EditorToolName) => void;
}

/** The named tools (spec § 5: no icon alone). */
export function ToolButtons({ t, tool, inSheet, onChoose }: ToolButtonsProps): React.JSX.Element {
  return (
    <>
      {TOOLS.map(([name, icon]) => (
        <button
          key={name}
          type="button"
          className="ed-tool"
          data-tool={name}
          aria-pressed={tool === name}
          tabIndex={inSheet || tool === name ? 0 : -1}
          onClick={() => {
            onChoose(name);
          }}
        >
          <Icon name={icon} size={20} />
          <span>{t[name]}</span>
        </button>
      ))}
    </>
  );
}

interface ToolBarProps extends Omit<ToolButtonsProps, 'inSheet'> {
  readonly hint: string;
}

/** The toolbar above the page: one tab stop, the arrows go from tool to tool. */
export function ToolBar({ t, tool, hint, onChoose }: ToolBarProps): React.JSX.Element {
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
        const next =
          buttons[
            (index + (event.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length
          ];
        next?.focus();
        // Handled here: the arrows never reach the object chosen on the page.
        event.preventDefault();
      }}
    >
      <ToolButtons t={t} tool={tool} inSheet={false} onChoose={onChoose} />
      <p className="ed-hint">{hint}</p>
    </div>
  );
}
