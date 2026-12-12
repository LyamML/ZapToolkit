import { DateError } from '../DateError';

/** `+05:30`, `+0530`, `+05`: hours, then minutes, with or without a colon. */
const OFFSET = /^([+-])(\d{2}):?(\d{2})?$/;

/**
 * A written offset as Temporal takes it (`+05:30`), checked: Temporal knows offsets up
 * to ±23:59, and `+2500` or `+99:99` are not a date out of range but a wrong offset.
 */
export function readOffset(written: string): string {
  const parts = OFFSET.exec(written);
  const hours = Number(parts?.[2]);
  const minutes = Number(parts?.[3] ?? 0);
  if (parts === null || hours > 23 || minutes > 59) {
    throw new DateError('invalid-offset', { offset: written });
  }
  return `${parts[1] ?? '+'}${parts[2] ?? '00'}:${parts[3] ?? '00'}`;
}
