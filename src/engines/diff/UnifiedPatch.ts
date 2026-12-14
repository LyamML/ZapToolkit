import type { TextDiff } from './TextDiff';

export interface PatchOptions {
  /** Names written after `---` and `+++`. */
  readonly oldName: string;
  readonly newName: string;
  /** Unchanged lines kept around each change: 3, as `diff -u` and `git diff`. */
  readonly context?: number;
}

/** One line of the patch: kept (` `), removed (`-`) or added (`+`). */
interface Op {
  readonly sign: ' ' | '-' | '+';
  readonly text: string;
  /** This line is the last of the old text, of the new text. */
  readonly lastOld: boolean;
  readonly lastNew: boolean;
}

const NO_NEWLINE = '\\ No newline at end of file\n';

/**
 * The differences as a unified patch, as `diff -u` writes it: `git apply` and `patch` read
 * it. Unchanged lines are written as in the old text (when spaces or case are ignored,
 * they may differ in the new one). Nothing for identical texts.
 */
export function unifiedPatch(diff: TextDiff, options: PatchOptions): string {
  if (diff.identical) return '';
  const context = options.context ?? 3;
  const ops = opsOf(diff);
  let out = `--- ${options.oldName}\n+++ ${options.newName}\n`;
  // Lines of each text before the hunk, to number it.
  let [oldBefore, newBefore, counted] = [0, 0, 0];
  for (const [start, end] of hunksOf(ops, context)) {
    for (const op of ops.slice(counted, start)) {
      if (op.sign !== '+') oldBefore++;
      if (op.sign !== '-') newBefore++;
    }
    const hunk = ops.slice(start, end);
    const oldCount = hunk.filter((op) => op.sign !== '+').length;
    const newCount = hunk.filter((op) => op.sign !== '-').length;
    out += `@@ -${range(oldBefore, oldCount)} +${range(newBefore, newCount)} @@\n`;
    [oldBefore, newBefore, counted] = [oldBefore + oldCount, newBefore + newCount, end];
    for (const op of hunk) {
      out += `${op.sign}${op.text}\n`;
      const endsOld = op.sign !== '+' && op.lastOld && !diff.finalNewline.old;
      const endsNew = op.sign !== '-' && op.lastNew && !diff.finalNewline.new;
      if (endsOld || endsNew) out += NO_NEWLINE;
    }
  }
  return out;
}

function opsOf(diff: TextDiff): Op[] {
  const oldTotal = diff.blocks.reduce((sum, block) => sum + block.old.length, 0);
  const newTotal = diff.blocks.reduce((sum, block) => sum + block.new.length, 0);
  const ops: Op[] = [];
  for (const block of diff.blocks) {
    if (block.kind === 'same') {
      block.old.forEach((line, k) => {
        const newLine = block.new[k];
        ops.push({
          sign: ' ',
          text: line.text,
          lastOld: line.number === oldTotal,
          lastNew: newLine?.number === newTotal,
        });
      });
    } else {
      for (const line of block.old) {
        ops.push({ sign: '-', text: line.text, lastOld: line.number === oldTotal, lastNew: false });
      }
      for (const line of block.new) {
        ops.push({ sign: '+', text: line.text, lastOld: false, lastNew: line.number === newTotal });
      }
    }
  }
  return ops;
}

/** `[start, end)` of each hunk: changes with up to twice the context between them share one. */
function hunksOf(ops: readonly Op[], context: number): [number, number][] {
  const hunks: [number, number][] = [];
  let current: [number, number] | undefined;
  ops.forEach((op, index) => {
    if (op.sign === ' ') return;
    const start = Math.max(0, index - context);
    if (current !== undefined && start <= current[1]) {
      current[1] = Math.min(ops.length, index + 1 + context);
    } else {
      current = [start, Math.min(ops.length, index + 1 + context)];
      hunks.push(current);
    }
  });
  return hunks;
}

/** `start,count` of a hunk; `start` alone for one line; the line before it for none. */
function range(before: number, count: number): string {
  if (count === 0) return `${String(before)},0`;
  return count === 1 ? String(before + 1) : `${String(before + 1)},${String(count)}`;
}
