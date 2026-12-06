import type { Locale } from '../../app/i18n/Locale';

/**
 * The JSON the page opens with (D-047, mockup): Zap's own tools, keys in English, values in
 * the page's language. `released_on` shows a renamed key and a date; the second tool's
 * `aliases`, a field only some items have.
 */
export function exampleJson(locale: Locale): string {
  const organize = locale === 'fr' ? 'Réorganiser PDF' : 'Organize PDF';
  return `{
  "project": "Zap",
  "version": "0.4.0",
  "offline": true,
  "released_on": "2026-12-05",
  "author": {
    "name": "LyamML",
    "site": "https://lyamml.fr"
  },
  "tools": [
    {
      "id": "pdf-organize",
      "name": "${organize}",
      "family": "pdf",
      "ready": true
    },
    {
      "id": "qr-code",
      "name": "QR codes",
      "family": "everyday",
      "ready": true,
      "aliases": ["wifi-qr", "vcard-qr"]
    }
  ]
}`;
}
