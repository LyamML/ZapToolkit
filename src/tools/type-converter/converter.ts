import type { Locale } from '../../app/i18n/Locale';
import { ZipBundle } from '../../engines/archive/ZipBundle';
import type { ReadLoss } from '../../engines/codegen/read/Declarations';
import type {
  SourceLanguage,
  UnsupportedLanguage,
} from '../../engines/codegen/read/SourceDetector';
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

/** The names of the languages the detection knows: the same in every language. */
const LANGUAGE_NAMES: Readonly<Record<SourceLanguage | UnsupportedLanguage, string>> = {
  json: 'JSON',
  java: 'Java',
  typescript: 'TypeScript',
  'json-schema': 'JSON Schema',
  python: 'Python',
  kotlin: 'Kotlin',
  go: 'Go',
  csharp: 'C#',
  sql: 'SQL',
};

export function languageName(language: SourceLanguage | UnsupportedLanguage): string {
  return LANGUAGE_NAMES[language];
}

/**
 * The sentence of a failure, `source` being the name of the language read; an invalid JSON
 * or declaration is told by its banner, not here.
 */
export function failureText(
  failure: ConverterFailure,
  t: ConverterTexts,
  locale: Locale,
  source: string,
): string {
  switch (failure.code) {
    case 'too-large':
      return t.failures.tooLarge(formatSize(failure.bytes, locale));
    case 'too-deep':
      return t.failures.tooDeep(source);
    case 'too-many-classes':
      return t.failures.tooManyClasses(source);
    case 'too-many-fields':
      return t.failures.tooManyFields(source);
    case 'output-too-large':
      return t.failures.outputTooLarge(source);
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
    case 'no-declaration':
      return t.failures.noDeclaration(source);
    case 'reader-unavailable':
      return t.failures.readerUnavailable(source);
    case 'invalid-schema':
      return t.failures.invalidSchema(failure.name);
    case 'too-complex':
      return t.failures.tooComplex;
    case 'empty':
    case 'invalid-json':
    case 'invalid-source':
    case 'superseded':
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

/** Names shown in the loss line before "and N more". */
export const SHOWN_NAMES = 3;

/** What the loss line says, grouped (spec 2.2, point 4; mockup "Java to TypeScript"). */
export interface LossParts {
  /** Methods, by name: "2 methods (isVip, displayName)". */
  readonly methods: readonly string[];
  /** Annotations and declarations Zap does not use: `@Data`, `Partial<User>`. */
  readonly dropped: readonly string[];
  /** Types named but not declared, and type parameters. */
  readonly unknown: readonly string[];
  /** Lines of the declarations that could not be read. */
  readonly lines: readonly number[];
  /** `$ref` not followed: other files, addresses (spec E12), anchors. */
  readonly unfollowed: readonly string[];
  /** `$ref` inside the schema that point at nothing. */
  readonly missing: readonly string[];
}

export function lossParts(losses: readonly ReadLoss[]): LossParts {
  const methods: string[] = [];
  const dropped: string[] = [];
  const unknown: string[] = [];
  const lines: number[] = [];
  const unfollowed: string[] = [];
  const missing: string[] = [];
  for (const loss of losses) {
    switch (loss.kind) {
      case 'method':
        methods.push(loss.name);
        break;
      case 'annotation':
      case 'unsupported':
      case 'union':
      case 'keyword':
        dropped.push(loss.name);
        break;
      case 'unfollowed-ref':
        unfollowed.push(loss.name);
        break;
      case 'missing-ref':
        missing.push(loss.name);
        break;
      case 'unknown-type':
      case 'generic':
        unknown.push(loss.name);
        break;
      case 'unreadable':
        lines.push(loss.line);
        break;
    }
  }
  return { methods, dropped, unknown, lines, unfollowed, missing };
}

/** The first names of a list and how many are not shown. */
export function shownNames(names: readonly string[]): {
  readonly shown: readonly string[];
  readonly more: number;
} {
  return { shown: names.slice(0, SHOWN_NAMES), more: Math.max(0, names.length - SHOWN_NAMES) };
}
