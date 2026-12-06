import type { Locale } from '../../app/i18n/Locale';
import type { SourceLanguage } from '../../engines/codegen/read/SourceDetector';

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

/** The Java example (mockup, screen "Java to example JSON"): records, an enum, Jackson. */
export const EXAMPLE_JAVA = `import com.fasterxml.jackson.annotation.JsonProperty;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;

public record Order(
    long id,
    @JsonProperty("created_at") OffsetDateTime createdAt,
    String customerEmail,
    Status status,
    BigDecimal total,
    List<Line> lines,
    @Nullable String note
) {}

public record Line(String sku, int quantity, BigDecimal unitPrice) {}

public enum Status { PENDING, PAID, SHIPPED }
`;

/** The TypeScript example: the same order, with an optional field and a literal union. */
export const EXAMPLE_TYPESCRIPT = `export interface Order {
  id: number;
  createdAt: string;
  customerEmail: string;
  status: 'pending' | 'paid' | 'shipped';
  total: number;
  lines: Line[];
  note?: string | null;
}

export interface Line {
  sku: string;
  quantity: number;
  unitPrice: number;
}
`;

/** The example of a source language: the one the page and "Try an example" open. */
export function exampleOf(source: SourceLanguage, locale: Locale): string {
  switch (source) {
    case 'json':
      return exampleJson(locale);
    case 'java':
      return EXAMPLE_JAVA;
    case 'typescript':
      return EXAMPLE_TYPESCRIPT;
  }
}
