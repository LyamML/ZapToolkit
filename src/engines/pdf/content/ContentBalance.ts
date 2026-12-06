import type { ContentOperation } from './ContentOperand';

/** What to write around a content so it leaves the graphics state as it found it. */
export interface Wrap {
  readonly prefix: string;
  readonly suffix: string;
}

/**
 * The `q … Q` that make a content safe to follow (spec § 4.4): enough `q` before it for
 * every unmatched `Q` it holds, an `ET` when it leaves a text block open, and the `Q` that
 * close what it left saved. What Zap adds after it then starts from the page's default state.
 */
export function balancedWrap(operations: readonly ContentOperation[]): Wrap {
  let depth = 0;
  let lowest = 0;
  let inText = false;
  for (const { operator } of operations) {
    if (operator === 'q') {
      depth += 1;
    } else if (operator === 'Q') {
      depth -= 1;
      lowest = Math.min(lowest, depth);
    } else if (operator === 'BT') {
      inText = true;
    } else if (operator === 'ET') {
      inText = false;
    }
  }
  const opened = 1 - lowest;
  return {
    prefix: 'q\n'.repeat(opened),
    suffix: `\n${inText ? 'ET\n' : ''}${'Q\n'.repeat(opened + depth)}`,
  };
}
