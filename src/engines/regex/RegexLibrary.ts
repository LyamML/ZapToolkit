/** A ready-made pattern, with a text to try it on; its name and description are texts of the page. */
export interface LibraryEntry {
  readonly id: string;
  readonly source: string;
  readonly flags: string;
  /** A short text that shows what the pattern finds, and what it leaves. */
  readonly sample: string;
}

/**
 * Patterns people often need. They are practical, not exhaustive: the email one, for
 * instance, takes the addresses people write, not every one the RFC allows.
 */
export const REGEX_LIBRARY = [
  {
    id: 'email',
    source: String.raw`[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[a-zA-Z]{2,}`,
    flags: 'g',
    sample: 'Write to ada@example.com or bob.smith+news@mail.example.org, not to @nobody or x@y.',
  },
  {
    id: 'url',
    source: String.raw`\bhttps?:\/\/[^\s/?#<>"]+(?:[/?#](?:[^\s<>"]*[^\s<>".,;:!?)'"])?)?`,
    flags: 'g',
    sample: 'See https://example.com/docs?page=2, or http://localhost:5173/.',
  },
  {
    id: 'ipv4',
    source: String.raw`\b(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\b`,
    flags: 'g',
    sample: '192.168.1.10, 10.0.0.255, but not 256.1.1.1 nor 1.2.3',
  },
  {
    id: 'iso-date',
    source: String.raw`\b\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])\b`,
    flags: 'g',
    sample: 'From 2024-02-29 to 2024-13-01, then 2025-12-31.',
  },
  {
    id: 'time',
    source: String.raw`\b(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?\b`,
    flags: 'g',
    sample: 'Opens 09:30, closes 18:45:00; not 24:00 nor 9:75.',
  },
  {
    id: 'hex-color',
    source: String.raw`#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b`,
    flags: 'g',
    sample: 'color: #ffd500; background: #FFF; border: #12345; shadow: #0008',
  },
  {
    id: 'uuid',
    source: String.raw`\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b`,
    flags: 'gi',
    sample:
      'id 0190b5f1-7c3e-7a9b-8f2d-3c4e5f6a7b8c and 123e4567-E89B-12D3-A456-426614174000, not 1234-5678.',
  },
  {
    id: 'fr-phone',
    source: String.raw`(?:\+33\s?|\b0)[1-9](?:[\s.-]?\d{2}){4}\b`,
    flags: 'g',
    sample: 'Appelle le 06 12 34 56 78 ou le +33 1 23 45 67 89, pas le 12 34.',
  },
  {
    id: 'fr-postcode',
    source: String.raw`\b(?:0[1-9]|[1-8]\d|9[0-8])\d{3}\b`,
    flags: 'g',
    sample: '75011 Paris, 13001 Marseille, 2A004 Ajaccio, 99999',
  },
  {
    id: 'number',
    source: String.raw`[+-]?\d+(?:[.,]\d+)?`,
    flags: 'g',
    sample: 'Total: 12,50 € + 3 items at -0.75',
  },
  {
    id: 'slug',
    source: String.raw`^[a-z0-9]+(?:-[a-z0-9]+)*$`,
    flags: 'gm',
    sample: 'regex-tester\nNot A Slug\nunique-ids-2\n-bad-',
  },
  {
    id: 'semver',
    source: String.raw`\bv?(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-[\da-zA-Z-]+(?:\.[\da-zA-Z-]+)*)?(?:\+[\da-zA-Z-]+(?:\.[\da-zA-Z-]+)*)?\b`,
    flags: 'g',
    sample: 'Upgrade from 1.2.3 to v2.0.0-beta.1, not 01.2.3.',
  },
  {
    id: 'html-tag',
    source: String.raw`<\/?([a-zA-Z][\w-]*)\b[^>]*>`,
    flags: 'g',
    sample: '<p class="intro">Hello <b>you</b></p>',
  },
  {
    id: 'repeated-word',
    source: String.raw`\b(\w+)\s+\1\b`,
    flags: 'gi',
    sample: 'This is is a test of the the tool.',
  },
  {
    id: 'edge-spaces',
    source: String.raw`^[ \t]+|[ \t]+$`,
    flags: 'gm',
    sample: '  indented\ntrailing   \nclean',
  },
  {
    id: 'strong-password',
    source: String.raw`^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{12,}$`,
    flags: 'gm',
    sample: 'short1A\nlongenoughbutweak\nCorrect-Horse-42',
  },
] as const satisfies readonly LibraryEntry[];

export type LibraryId = (typeof REGEX_LIBRARY)[number]['id'];
