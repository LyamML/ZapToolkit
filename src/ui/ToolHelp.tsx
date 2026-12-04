import { useId, type ReactNode } from 'react';

interface ToolHelpProps {
  readonly steps: readonly ReactNode[];
  readonly tips: readonly ReactNode[];
  /** An optional button or link, e.g. to load an example. */
  readonly action?: ReactNode;
}

/** The short user guide every tool page carries (ux-ui.md § 9). */
export function ToolHelp({ steps, tips, action }: ToolHelpProps): React.JSX.Element {
  const titleId = useId();
  return (
    <section className="tool-help" aria-labelledby={titleId}>
      <h2 id={titleId}>Comment ça marche</h2>
      <ol className="tool-help-steps">
        {steps.map((step, index) => (
          <li key={index}>{step}</li>
        ))}
      </ol>
      {action}
      <h3>Bon à savoir</h3>
      <ul>
        {tips.map((tip, index) => (
          <li key={index}>{tip}</li>
        ))}
      </ul>
    </section>
  );
}
