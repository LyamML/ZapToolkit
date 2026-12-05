/** Why a field of a content model cannot be encoded. The UI turns the code into a sentence. */
export type FieldIssueCode =
  | 'required'
  | 'name-or-organization'
  | 'ssid-length'
  | 'wpa-password'
  | 'wep-password'
  | 'email-format'
  | 'phone-characters'
  | 'invalid-date'
  | 'end-before-start';

/** One invalid field: the UI marks it (`aria-invalid`) and links its reason. */
export interface FieldIssue {
  /** Name of the field in its content model (`ssid`, `password`, `end`…). */
  readonly field: string;
  readonly code: FieldIssueCode;
}
