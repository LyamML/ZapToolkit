import type { Locale } from '../../app/i18n/Locale';
import { ZipBundle } from '../../engines/archive/ZipBundle';
import type { TargetLanguage } from '../../engines/codegen/TypeConverter';
import { formatSize } from '../json-workshop/messages';
import type { ConverterFailure, ConverterOutput } from './TypeConverterSession';
import type { texts } from './texts';

export type ConverterTexts = (typeof texts)['en'];

/** The languages whose types are classes; the others write types (status line, mockup). */
const CLASS_LANGUAGES: ReadonlySet<TargetLanguage> = new Set([
  'java',
  'kotlin',
  'csharp',
  'python',
]);

export function writesClasses(target: TargetLanguage): boolean {
  return CLASS_LANGUAGES.has(target);
}

/** The sentence of a failure; an invalid JSON is told by its banner, not here. */
export function failureText(failure: ConverterFailure, t: ConverterTexts, locale: Locale): string {
  switch (failure.code) {
    case 'too-large':
      return t.failures.tooLarge(formatSize(failure.bytes, locale));
    case 'too-deep':
      return t.failures.tooDeep;
    case 'too-many-classes':
      return t.failures.tooManyClasses;
    case 'too-many-fields':
      return t.failures.tooManyFields;
    case 'output-too-large':
      return t.failures.outputTooLarge;
    case 'timeout':
      return t.failures.timeout;
    case 'not-text':
      return t.failures.notText;
    case 'first-only':
      return t.failures.firstOnly;
    case 'no-worker':
      return t.failures.noWorker;
    case 'worker-failed':
      return t.failures.workerFailed;
    case 'empty':
    case 'invalid-json':
    case 'superseded':
    case 'no-declaration':
    case 'invalid-source':
    case 'reader-unavailable':
      return '';
  }
}

/** The name of the ZIP of separate files (spec 2.1, point 5). */
export const ZIP_NAME = 'classes.zip';

/** What "Save" hands over: the one file, or every file in a ZIP. */
export function savedFile(output: ConverterOutput): {
  readonly name: string;
  readonly bytes: Uint8Array;
  readonly type: string;
} {
  const encoder = new TextEncoder();
  const [single] = output.files;
  if (output.files.length === 1 && single !== undefined) {
    return {
      name: single.name.split('/').pop() ?? single.name,
      bytes: encoder.encode(single.content),
      type: 'text/plain;charset=utf-8',
    };
  }
  return {
    name: ZIP_NAME,
    bytes: new ZipBundle().pack(
      output.files.map((file) => ({ name: file.name, bytes: encoder.encode(file.content) })),
    ),
    type: 'application/zip',
  };
}
