import { LOCALES } from '../../app/i18n/Locale';
import type { FieldIssueCode } from '../../engines/qr/FieldIssue';
import { QrError, type QrErrorCode } from '../../engines/qr/QrError';
import { QrLimits } from '../../engines/qr/QrLimits';
import type { UrlWarning } from '../../engines/qr/UrlInspector';
import { issueMessage, messageFor, warningMessage } from './messages';

const limits = QrLimits.standard();
const NBSP = String.fromCharCode(0xa0);
const NARROW_NBSP = String.fromCharCode(0x202f);

const CODES: QrErrorCode[] = [
  'content-empty',
  'content-too-long',
  'invalid-content',
  'image-too-large',
  'image-too-many-pixels',
  'logo-too-large',
  'logo-too-many-pixels',
  'encode-failed',
  'invalid-color',
  'not-an-image',
  'logo-not-an-image',
  'image-unreadable',
  'decode-timeout',
  'export-failed',
  'camera-unavailable',
];

describe('QR messages', () => {
  it('names the file between the quotation marks of each language (E9)', () => {
    const error = new QrError('not-an-image', 'x', { fileName: 'scan.pdf' });

    expect(messageFor(error, limits, 'en')).toBe(
      '“scan.pdf” is not a PNG, JPEG, WebP, GIF or BMP image.',
    );
    expect(messageFor(error, limits, 'fr')).toBe(
      `«${NBSP}scan.pdf${NBSP}» n’est pas une image PNG, JPEG, WebP, GIF ou BMP.`,
    );
  });

  it('gives the limits of D-043 (E10, E11)', () => {
    expect(
      messageFor(new QrError('image-too-large', 'x', { fileName: 'a.jpg' }), limits, 'fr'),
    ).toBe(`«${NBSP}a.jpg${NBSP}» dépasse 20 Mo.`);
    expect(
      messageFor(new QrError('image-too-many-pixels', 'x', { fileName: 'b.png' }), limits, 'en'),
    ).toBe('“b.png” is larger than 50 megapixels.');
  });

  it('gives the numbers of a content too long, in the way of each language (E2)', () => {
    const error = new QrError('content-too-long', 'x', { bytes: 2332, maxBytes: 2331 });

    expect(messageFor(error, limits, 'en')).toContain('2,332 bytes, 2,331 at most');
    expect(messageFor(error, limits, 'fr')).toContain(`2${NARROW_NBSP}332 octets`);
  });

  it('has a sentence for every error code, in every language', () => {
    for (const locale of LOCALES) {
      for (const code of CODES) {
        expect(messageFor(new QrError(code, 'x'), limits, locale), code).toMatch(/\.$/);
      }
    }
  });

  it('never shows the technical details of an unknown error', () => {
    expect(messageFor(new Error('stack trace'), limits, 'en')).toBe('Something went wrong.');
  });

  it.each<FieldIssueCode>([
    'required',
    'name-or-organization',
    'ssid-length',
    'wpa-password',
    'wep-password',
    'email-format',
    'phone-characters',
    'invalid-date',
    'end-before-start',
  ])('explains the field issue %s in every language', (code) => {
    for (const locale of LOCALES) {
      expect(issueMessage(code, locale)).toMatch(/\.$/);
    }
  });

  it.each<UrlWarning>([
    'not-web',
    'malformed',
    'not-https',
    'non-ascii-host',
    'credentials',
    'ip-host',
    'too-long',
    'hidden-characters',
  ])('words the link warning %s in one sentence', (warning) => {
    for (const locale of LOCALES) {
      expect(warningMessage(warning, 'pirate.example', locale)).toMatch(/\.$/);
    }
  });

  it('names the real site of a link with credentials (§ 2.3)', () => {
    expect(warningMessage('credentials', 'pirate.example', 'fr')).toBe(
      'Le vrai site est pirate.example. Ce qui est avant @ n’est pas le site.',
    );
    expect(warningMessage('not-web', '', 'fr')).toBe('Zap n’ouvre pas ce type de lien.');
  });
});
