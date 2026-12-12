import type { SourceLanguage } from '../../engines/codegen/read/SourceDetector';
import { CODEGEN_LIMITS } from '../../engines/codegen/TypeConverter';
import { readJsonFile } from '../json-workshop/readJsonFile';
import type { ConverterFailure } from './TypeConverterSession';

/** What opening files changes in the converter. */
interface OpenTarget {
  replaceText(text: string, source?: SourceLanguage): void;
  showNotice(notice: ConverterFailure | undefined): void;
}

/**
 * Opens a dropped or chosen file as the source (spec 2.1, point 2): the first one only, a
 * line says the others are ignored; over 2 MB or not a text, it is refused (E3, E7).
 */
export async function openConverterFiles(
  files: readonly File[],
  target: OpenTarget,
): Promise<void> {
  const first = files[0];
  if (first === undefined) return;
  const read = await readJsonFile(first, 'document', CODEGEN_LIMITS.maxBytes);
  if ('failure' in read) {
    const failure = read.failure;
    target.showNotice(
      failure.code === 'too-large'
        ? { code: 'too-large', bytes: failure.bytes }
        : { code: 'not-text' },
    );
    return;
  }
  target.replaceText(read.text, sourceOfName(first.name));
  if (files.length > 1) target.showNotice({ code: 'first-only' });
}

/**
 * The language a file's extension says: a `.json` stays a JSON while it is being fixed, a
 * `.schema.json` is a JSON Schema.
 */
export function sourceOfName(name: string): SourceLanguage | undefined {
  if (/\.schema\.json$/i.test(name)) return 'json-schema';
  const extension = /\.([A-Za-z]+)$/.exec(name)?.[1]?.toLowerCase();
  switch (extension) {
    case 'json':
      return 'json';
    case 'java':
      return 'java';
    case 'ts':
    case 'tsx':
    case 'mts':
    case 'cts':
      return 'typescript';
    default:
      return undefined;
  }
}
