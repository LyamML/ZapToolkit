import type { ReactNode } from 'react';

interface ToolHelpProps {
  readonly steps: readonly ReactNode[];
  readonly tips: readonly ReactNode[];
  /** An optional button or link, e.g. to load an example. */
  readonly action?: ReactNode;
}

/**
 * The short user guide every tool page carries (ux-ui.md § 9, D-025), folded under the
 * tool so that it does not push the work area down (D-035).
 */
export function ToolHelp({ steps, tips, action }: ToolHelpProps): React.JSX.Element {
  return (
    <details className="tool-help">
      <summary>
        <h2>Comment ça marche</h2>
      </summary>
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
    </details>
  );
}
