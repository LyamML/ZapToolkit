import type { Locale } from '../../app/i18n/Locale';
import { defineMessages } from '../../app/i18n/translations';
import type { FieldIssueCode } from '../../engines/qr/FieldIssue';
import { QrError, type QrErrorCode } from '../../engines/qr/QrError';
import type { QrLimits } from '../../engines/qr/QrLimits';
import type { UrlWarning } from '../../engines/qr/UrlInspector';

const MB = 1024 * 1024;
const NBSP = String.fromCharCode(0xa0);

/** The values a sentence may need, already formatted. */
interface Values {
  /** The file name, between quotation marks. */
  readonly quoted: string;
  readonly bytes: string;
  readonly maxBytes: string;
  readonly maxImageMb: string;
  readonly maxMegapixels: string;
  readonly maxLogoMb: string;
  readonly maxLogoSide: string;
}

type Sentence = (values: Values) => string;

/** A warning on a link: one sentence, or a headline and its explanation. */
export interface WarningText {
  readonly title: string;
  readonly detail?: string;
}

interface Sentences {
  readonly quote: (text: string) => string;
  readonly thisFile: string;
  readonly unexpected: string;
  readonly errors: Readonly<Record<QrErrorCode, Sentence>>;
  readonly issues: Readonly<Record<FieldIssueCode, string>>;
  /** `host` is the real site, for `credentials`. */
  readonly warnings: Readonly<Record<UrlWarning, (host: string) => string | WarningText>>;
}

const sentences = defineMessages<Sentences>({
  en: {
    quote: (text) => `“${text}”`,
    thisFile: 'This file',
    unexpected: 'Something went wrong.',
    errors: {
      'content-empty': () => 'The form is empty.',
      'content-too-long': (v) =>
        `Too long for a QR code: ${v.bytes} bytes, ${v.maxBytes} at most at this correction level.`,
      'invalid-content': () => 'Some fields need fixing.',
      'image-too-large': (v) => `${v.quoted} is larger than ${v.maxImageMb} MB.`,
      'image-too-many-pixels': (v) => `${v.quoted} is larger than ${v.maxMegapixels} megapixels.`,
      'logo-too-large': (v) => `${v.quoted} is larger than ${v.maxLogoMb} MB.`,
      'logo-too-many-pixels': (v) => `${v.quoted} is wider than ${v.maxLogoSide} pixels.`,
      'encode-failed': () => 'The code could not be made.',
      'invalid-color': () => 'This is not a #RRGGBB colour.',
      'not-an-image': (v) => `${v.quoted} is not a PNG, JPEG, WebP, GIF or BMP image.`,
      'logo-not-an-image': (v) => `${v.quoted} is not a PNG, JPEG or WebP image.`,
      'image-unreadable': (v) => `${v.quoted} is damaged or unreadable.`,
      'decode-timeout': () => 'Reading took too long.',
      'export-failed': () => 'The image could not be created.',
      'camera-unavailable': () => 'No camera available on this device.',
    },
    issues: {
      required: 'Required.',
      'name-or-organization': 'A name or a company is required.',
      'ssid-length': '32 bytes at most.',
      'wpa-password': '8 to 63 characters, or 64 hexadecimal digits.',
      'wep-password': '5 or 13 characters, or 10 or 26 hexadecimal digits.',
      'email-format': 'This is not an e-mail address.',
      'phone-characters': 'Digits, spaces and + only.',
      'invalid-date': 'This date is not valid.',
      'end-before-start': 'The end comes before the start.',
    },
    warnings: {
      'not-web': () => 'Zap does not open this kind of link.',
      malformed: () => 'This address is not valid.',
      'not-https': () => 'This link is not encrypted (http).',
      'non-ascii-host': () => 'This domain has characters that can imitate another site.',
      credentials: (host) => ({
        title: `The real site is ${host}`,
        detail: 'What comes before @ is not the site.',
      }),
      'ip-host': () => 'This link uses an IP address instead of a site name.',
      'too-long': () => 'This link is very long.',
      'hidden-characters': () => 'This text has hidden characters, shown as ⟨U+…⟩.',
    },
  },
  fr: {
    quote: (text) => `«${NBSP}${text}${NBSP}»`,
    thisFile: 'Ce fichier',
    unexpected: 'Quelque chose s’est mal passé.',
    errors: {
      'content-empty': () => 'Le formulaire est vide.',
      'content-too-long': (v) =>
        `Trop long pour un QR code : ${v.bytes} octets, ${v.maxBytes} au maximum à ce niveau de correction.`,
      'invalid-content': () => 'Des champs sont à corriger.',
      'image-too-large': (v) => `${v.quoted} dépasse ${v.maxImageMb} Mo.`,
      'image-too-many-pixels': (v) => `${v.quoted} dépasse ${v.maxMegapixels} mégapixels.`,
      'logo-too-large': (v) => `${v.quoted} dépasse ${v.maxLogoMb} Mo.`,
      'logo-too-many-pixels': (v) => `${v.quoted} dépasse ${v.maxLogoSide} pixels de côté.`,
      'encode-failed': () => 'Le code n’a pas pu être créé.',
      'invalid-color': () => 'Ce n’est pas une couleur #RRVVBB.',
      'not-an-image': (v) => `${v.quoted} n’est pas une image PNG, JPEG, WebP, GIF ou BMP.`,
      'logo-not-an-image': (v) => `${v.quoted} n’est pas une image PNG, JPEG ou WebP.`,
      'image-unreadable': (v) => `${v.quoted} est abîmée ou illisible.`,
      'decode-timeout': () => 'La lecture a pris trop de temps.',
      'export-failed': () => 'L’image n’a pas pu être créée.',
      'camera-unavailable': () => 'Aucune caméra disponible sur cet appareil.',
    },
    issues: {
      required: 'Obligatoire.',
      'name-or-organization': 'Un nom ou une entreprise est obligatoire.',
      'ssid-length': '32 octets au maximum.',
      'wpa-password': 'De 8 à 63 caractères, ou 64 chiffres hexadécimaux.',
      'wep-password': '5 ou 13 caractères, ou 10 ou 26 chiffres hexadécimaux.',
      'email-format': 'Ce n’est pas une adresse e-mail.',
      'phone-characters': 'Chiffres, espaces et + seulement.',
      'invalid-date': 'Cette date n’est pas valide.',
      'end-before-start': 'La fin est avant le début.',
    },
    warnings: {
      'not-web': () => 'Zap n’ouvre pas ce type de lien.',
      malformed: () => 'Cette adresse n’est pas valide.',
      'not-https': () => 'Ce lien n’est pas chiffré (http).',
      'non-ascii-host': () =>
        'Ce domaine contient des caractères qui peuvent imiter un autre site.',
      credentials: (host) => ({
        title: `Le vrai site est ${host}`,
        detail: 'Ce qui est avant @ n’est pas le site.',
      }),
      'ip-host': () => 'Ce lien utilise une adresse IP au lieu d’un nom de site.',
      'too-long': () => 'Ce lien est très long.',
      'hidden-characters': () => 'Ce texte contient des caractères cachés, montrés en ⟨U+…⟩.',
    },
  },
});

/**
 * Turns an engine error into a sentence for the user, in the language of the page.
 * Never shows technical details.
 */
export function messageFor(error: unknown, limits: QrLimits, locale: Locale): string {
  const t = sentences[locale];
  if (!(error instanceof QrError)) {
    return t.unexpected;
  }
  const numbers = new Intl.NumberFormat(locale);
  return t.errors[error.code]({
    quoted: t.quote(error.fileName ?? t.thisFile),
    bytes: numbers.format(error.bytes ?? 0),
    maxBytes: numbers.format(error.maxBytes ?? 0),
    maxImageMb: numbers.format(limits.maxImageBytes / MB),
    maxMegapixels: numbers.format(limits.maxImagePixels / 1_000_000),
    maxLogoMb: numbers.format(limits.maxLogoBytes / MB),
    maxLogoSide: numbers.format(limits.maxLogoSide),
  });
}

export function issueMessage(code: FieldIssueCode, locale: Locale): string {
  return sentences[locale].issues[code];
}

export function warningText(warning: UrlWarning, host: string, locale: Locale): WarningText {
  const text = sentences[locale].warnings[warning](host);
  return typeof text === 'string' ? { title: text } : text;
}

export function warningMessage(warning: UrlWarning, host: string, locale: Locale): string {
  const { title, detail } = warningText(warning, host, locale);
  return detail === undefined ? title : `${title}. ${detail}`;
}
