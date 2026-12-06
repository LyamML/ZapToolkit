import type { Locale } from '../../app/i18n/Locale';
import type { ExampleKind } from './presets';

/**
 * The example the page opens with (D-047, D-053 § 7): Zap's own tools, keys in English,
 * values in the page's language. Written by hand: the short array stays on one line, as
 * on the mockup.
 */
function plain(locale: Locale): string {
  const names =
    locale === 'fr'
      ? { organize: 'Réorganiser PDF', json: 'Atelier JSON' }
      : { organize: 'Organize PDF', json: 'JSON workshop' };
  return `{
  "project": "Zap",
  "version": "0.4.0",
  "offline": true,
  "author": {
    "name": "LyamML",
    "site": "https://lyamml.fr"
  },
  "tools": [
    {
      "id": "pdf-organize",
      "name": "${names.organize}",
      "family": "pdf",
      "ready": true
    },
    {
      "id": "qr-code",
      "name": "QR codes",
      "family": "everyday",
      "ready": true,
      "aliases": ["wifi-qr", "vcard-qr"]
    },
    {
      "id": "json-workshop",
      "name": "${names.json}",
      "family": "data",
      "ready": false,
      "note": null
    }
  ]
}`;
}

/** The same document, flattened: what "Rebuild" starts from (json-unflatten). */
function flat(locale: Locale): string {
  const name = locale === 'fr' ? 'Réorganiser PDF' : 'Organize PDF';
  return `{
  "project": "Zap",
  "author.name": "LyamML",
  "author.site": "https://lyamml.fr",
  "tools.0.id": "pdf-organize",
  "tools.0.name": "${name}",
  "tools.1.id": "qr-code",
  "tools.1.name": "QR codes"
}`;
}

/** A document escaped into one string, as copied from a log (json-unescape). */
function escaped(locale: Locale): string {
  return JSON.stringify(JSON.stringify(JSON.parse(flat(locale))));
}

export function exampleText(kind: ExampleKind, locale: Locale): string {
  switch (kind) {
    case 'plain':
      return plain(locale);
    case 'flat':
      return flat(locale);
    case 'escaped':
      return escaped(locale);
  }
}

/** The schema of the Schema tab, the one of the mockup: it checks the example above. */
export const EXAMPLE_SCHEMA = `{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "required": ["project", "tools"],
  "properties": {
    "project": { "type": "string" },
    "version": { "type": "string" },
    "tools": {
      "type": "array",
      "items": {
        "type": "object",
        "required": ["id", "name", "family", "ready"],
        "properties": {
          "id": { "type": "string" },
          "family": { "enum": ["pdf", "images", "data"] },
          "ready": { "type": "boolean" },
          "note": { "type": "string" }
        }
      }
    }
  }
}`;
