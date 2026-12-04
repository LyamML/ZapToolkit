import { InvalidRangeError } from '../../engines/pdf/PageRangeParser';
import { PdfError } from '../../engines/pdf/PdfError';
import type { PdfLimits } from '../../engines/pdf/PdfLimits';

const numbers = new Intl.NumberFormat('fr-FR');
const MB = 1024 * 1024;
const NBSP = String.fromCharCode(0xa0);

/** French quotation marks with non-breaking spaces. */
function quoted(text: string): string {
  return `«${NBSP}${text}${NBSP}»`;
}

function rangeMessage(error: InvalidRangeError): string {
  switch (error.reason) {
    case 'empty':
      return 'Indique au moins une page, par exemple 1-3, 7.';
    case 'syntax':
      return `${quoted(error.token)} n’est pas un numéro de page.`;
    case 'zero':
      return 'Les pages commencent à 1.';
    case 'reversed':
      return `${quoted(error.token)} : le début doit précéder la fin.`;
    case 'out-of-bounds':
      return `${quoted(error.token)} : le document n’a que ${numbers.format(error.pageCount)} pages.`;
  }
}

/** Turns an engine error into a sentence for the user. Never shows technical details. */
export function messageFor(error: unknown, limits: PdfLimits): string {
  if (error instanceof InvalidRangeError) {
    return rangeMessage(error);
  }
  if (!(error instanceof PdfError)) {
    return 'Quelque chose s’est mal passé. Réessaie.';
  }
  const file = quoted(error.fileName ?? 'Ce fichier');
  switch (error.code) {
    case 'not-a-pdf':
      return `${file} n’est pas un PDF.`;
    case 'file-too-large':
      return `${file} dépasse ${numbers.format(limits.maxFileBytes / MB)} Mo.`;
    case 'encrypted':
      return `${file} est protégé par un mot de passe. Retire la protection, puis réessaie.`;
    case 'unreadable':
      return `${file} est abîmé ou illisible.`;
    case 'too-many-files':
      return `${file} n’a pas été ajouté : ${numbers.format(limits.maxFiles)} fichiers au maximum.`;
    case 'total-too-large':
      return `${file} n’a pas été ajouté : ${numbers.format(limits.maxTotalBytes / MB)} Mo au total au maximum.`;
    case 'too-many-pages':
      return `${file} n’a pas été ajouté : ${numbers.format(limits.maxTotalPages)} pages au total au maximum.`;
    case 'invalid-range':
      return 'Ces pages ne sont pas valides.';
    case 'empty-sequence':
      return 'Il n’y a aucune page à enregistrer.';
    case 'write-failed':
      return 'Le PDF n’a pas pu être créé.';
  }
}
