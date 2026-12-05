import type { Locale } from '../../app/i18n/Locale';
import { defineMessages } from '../../app/i18n/translations';
import { InvalidRangeError } from '../../engines/pdf/PageRangeParser';
import { PdfError, type PdfErrorCode } from '../../engines/pdf/PdfError';
import type { PdfLimits } from '../../engines/pdf/PdfLimits';
import { formatFor } from './format';

const MB = 1024 * 1024;
const NBSP = String.fromCharCode(0xa0);

/** The values a sentence may need, already formatted. */
interface Values {
  /** The file name or the range typed, between quotation marks. */
  readonly quoted: string;
  readonly pageCount: string;
  readonly maxFiles: string;
  readonly maxFileMb: string;
  readonly maxTotalMb: string;
  readonly maxTotalPages: string;
}

type Sentence = (values: Values) => string;

interface Sentences {
  readonly quote: (text: string) => string;
  readonly thisFile: string;
  readonly unexpected: string;
  readonly range: Readonly<Record<InvalidRangeError['reason'], Sentence>>;
  readonly pdf: Readonly<Record<PdfErrorCode, Sentence>>;
  /** Too many pages because of a change to the new PDF (copies, blank pages), not a file. */
  readonly sequenceTooLong: Sentence;
}

const sentences = defineMessages<Sentences>({
  en: {
    quote: (text) => `“${text}”`,
    thisFile: 'This file',
    unexpected: 'Something went wrong. Try again.',
    sequenceTooLong: (v) => `The new PDF cannot have more than ${v.maxTotalPages} pages.`,
    range: {
      empty: () => 'Enter at least one page, for example 1-3, 7.',
      syntax: (v) => `${v.quoted} is not a page number.`,
      zero: () => 'Pages start at 1.',
      reversed: (v) => `${v.quoted}: the start must come before the end.`,
      'out-of-bounds': (v) => `${v.quoted}: the document only has ${v.pageCount} pages.`,
    },
    pdf: {
      'not-a-pdf': (v) => `${v.quoted} is not a PDF.`,
      'file-too-large': (v) => `${v.quoted} is larger than ${v.maxFileMb} MB.`,
      encrypted: (v) => `${v.quoted} is password-protected. Remove the protection, then try again.`,
      unreadable: (v) => `${v.quoted} is damaged or unreadable.`,
      'too-many-files': (v) => `${v.quoted} was not added: ${v.maxFiles} files at most.`,
      'total-too-large': (v) => `${v.quoted} was not added: ${v.maxTotalMb} MB in all at most.`,
      'too-many-pages': (v) =>
        `${v.quoted} was not added: ${v.maxTotalPages} pages in all at most.`,
      'invalid-range': () => 'These pages are not valid.',
      'empty-sequence': () => 'There are no pages to save.',
      'write-failed': () => 'The PDF could not be created.',
    },
  },
  fr: {
    quote: (text) => `«${NBSP}${text}${NBSP}»`,
    thisFile: 'Ce fichier',
    unexpected: 'Quelque chose s’est mal passé. Réessaie.',
    sequenceTooLong: (v) => `Le nouveau PDF ne peut pas dépasser ${v.maxTotalPages} pages.`,
    range: {
      empty: () => 'Indique au moins une page, par exemple 1-3, 7.',
      syntax: (v) => `${v.quoted} n’est pas un numéro de page.`,
      zero: () => 'Les pages commencent à 1.',
      reversed: (v) => `${v.quoted} : le début doit précéder la fin.`,
      'out-of-bounds': (v) => `${v.quoted} : le document n’a que ${v.pageCount} pages.`,
    },
    pdf: {
      'not-a-pdf': (v) => `${v.quoted} n’est pas un PDF.`,
      'file-too-large': (v) => `${v.quoted} dépasse ${v.maxFileMb} Mo.`,
      encrypted: (v) =>
        `${v.quoted} est protégé par un mot de passe. Retire la protection, puis réessaie.`,
      unreadable: (v) => `${v.quoted} est abîmé ou illisible.`,
      'too-many-files': (v) =>
        `${v.quoted} n’a pas été ajouté : ${v.maxFiles} fichiers au maximum.`,
      'total-too-large': (v) =>
        `${v.quoted} n’a pas été ajouté : ${v.maxTotalMb} Mo au total au maximum.`,
      'too-many-pages': (v) =>
        `${v.quoted} n’a pas été ajouté : ${v.maxTotalPages} pages au total au maximum.`,
      'invalid-range': () => 'Ces pages ne sont pas valides.',
      'empty-sequence': () => 'Il n’y a aucune page à enregistrer.',
      'write-failed': () => 'Le PDF n’a pas pu être créé.',
    },
  },
});

/**
 * Turns an engine error into a sentence for the user, in the language of the page.
 * Never shows technical details.
 */
export function messageFor(error: unknown, limits: PdfLimits, locale: Locale): string {
  const t = sentences[locale];
  const format = formatFor(locale);
  const values = (text: string, pageCount = 0): Values => ({
    quoted: t.quote(text),
    pageCount: format.number(pageCount),
    maxFiles: format.number(limits.maxFiles),
    maxFileMb: format.number(limits.maxFileBytes / MB),
    maxTotalMb: format.number(limits.maxTotalBytes / MB),
    maxTotalPages: format.number(limits.maxTotalPages),
  });
  if (error instanceof InvalidRangeError) {
    return t.range[error.reason](values(error.token, error.pageCount));
  }
  if (!(error instanceof PdfError)) {
    return t.unexpected;
  }
  if (error.code === 'too-many-pages' && error.fileName === undefined) {
    return t.sequenceTooLong(values(''));
  }
  return t.pdf[error.code](values(error.fileName ?? t.thisFile));
}
