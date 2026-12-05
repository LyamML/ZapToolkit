import type { FieldIssue } from './FieldIssue';

const ALLOWED = /^\+?[0-9 .()-]+$/;
const SEPARATORS = /[ .()-]/g;

/** Phone numbers as typed by people: checked loosely, written without separators. */
export const PhoneNumber = {
  /** `+` at the start, then digits, spaces, `.`, `-`, `(`, `)`, with at least one digit. */
  isValid(number: string): boolean {
    return ALLOWED.test(number.trim()) && /[0-9]/.test(number);
  },

  /** Issues of a required number field: missing, or made of other characters. */
  issues(field: string, number: string): FieldIssue[] {
    if (number.trim() === '') {
      return [{ field, code: 'required' }];
    }
    return PhoneNumber.isValid(number) ? [] : [{ field, code: 'phone-characters' }];
  },

  normalize(number: string): string {
    return number.trim().replace(SEPARATORS, '');
  },
};
