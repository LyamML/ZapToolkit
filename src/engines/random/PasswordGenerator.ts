import type { PasswordPolicy } from './PasswordPolicy';
import { RandomError } from './RandomError';
import type { UniformPicker } from './UniformPicker';

/**
 * Draws passwords, exactly and uniformly, in one step that cannot fail (spec § 4.2).
 *
 * The valid passwords (every chosen kind at least once) are numbered from 0 to
 * `combinations() - 1`, in order of their characters. One number is drawn in that range,
 * then turned into its password: at each position, the characters of each kind own a block
 * of numbers as large as the valid endings that would follow them. Every valid password
 * keeps the same chance, unlike "one of each kind, then shuffle", which favours the small
 * sets, and unlike drawing again until every kind comes, which can take forever when a kind
 * has few characters left.
 */
export class PasswordGenerator {
  readonly #picker: UniformPicker;

  constructor(picker: UniformPicker) {
    this.#picker = picker;
  }

  generate(policy: PasswordPolicy): string {
    const [issue] = policy.issues();
    if (issue !== undefined) {
      throw new RandomError('invalid-policy', `Cannot draw a password: ${issue.code}`);
    }
    const sets = policy.sets().map((set) => set.chars);
    const sizes = sets.map((chars) => BigInt(chars.length));
    const full = (1 << sets.length) - 1;
    const endings = endingCounts(sizes, policy.length, full);
    let index = this.#picker.belowBig(endings(policy.length, 0));
    let seen = 0;
    const chars: string[] = [];
    for (let left = policy.length; left > 0; left--) {
      for (const [kind, set] of sets.entries()) {
        const next = seen | (1 << kind);
        const each = endings(left - 1, next);
        const block = (sizes[kind] ?? 0n) * each;
        if (index < block) {
          chars.push(set[Number(index / each)] ?? '');
          index %= each;
          seen = next;
          break;
        }
        index -= block;
      }
    }
    return chars.join('');
  }
}

/**
 * `endings(left, seen)`: how many strings of `left` characters hold every kind missing from
 * `seen` (a bit per kind). A table of (length + 1) × 2^kinds numbers, built once per draw.
 */
function endingCounts(
  sizes: readonly bigint[],
  length: number,
  full: number,
): (left: number, seen: number) => bigint {
  const masks = full + 1;
  const table: bigint[] = new Array<bigint>((length + 1) * masks).fill(0n);
  table[full] = 1n; // No character left: valid only when every kind was seen.
  for (let left = 1; left <= length; left++) {
    for (let seen = 0; seen < masks; seen++) {
      let count = 0n;
      sizes.forEach((size, kind) => {
        count += size * (table[(left - 1) * masks + (seen | (1 << kind))] ?? 0n);
      });
      table[left * masks + seen] = count;
    }
  }
  return (left, seen) => table[left * masks + seen] ?? 0n;
}
