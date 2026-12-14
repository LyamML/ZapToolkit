import { REGEX_LIBRARY, type LibraryId } from './RegexLibrary';
import { runRegex } from './RegexRunner';

/** What each pattern must find in its own sample, read by hand. */
const EXPECTED: Readonly<Record<LibraryId, readonly string[]>> = {
  email: ['ada@example.com', 'bob.smith+news@mail.example.org'],
  url: ['https://example.com/docs?page=2', 'http://localhost:5173/'],
  ipv4: ['192.168.1.10', '10.0.0.255'],
  'iso-date': ['2024-02-29', '2025-12-31'],
  time: ['09:30', '18:45:00'],
  'hex-color': ['#ffd500', '#FFF', '#0008'],
  uuid: ['0190b5f1-7c3e-7a9b-8f2d-3c4e5f6a7b8c', '123e4567-E89B-12D3-A456-426614174000'],
  'fr-phone': ['06 12 34 56 78', '+33 1 23 45 67 89'],
  'fr-postcode': ['75011', '13001'],
  number: ['12,50', '3', '-0.75'],
  slug: ['regex-tester', 'unique-ids-2'],
  semver: ['1.2.3', 'v2.0.0-beta.1'],
  'html-tag': ['<p class="intro">', '<b>', '</b>', '</p>'],
  'repeated-word': ['is is', 'the the'],
  'edge-spaces': ['  ', '   '],
  'strong-password': ['Correct-Horse-42'],
};

describe('REGEX_LIBRARY', () => {
  it('has unique ids, and a sample for each pattern', () => {
    const ids = REGEX_LIBRARY.map((entry) => entry.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect([...ids].sort()).toEqual(Object.keys(EXPECTED).sort());
  });

  it.each(REGEX_LIBRARY.map((entry) => [entry.id, entry] as const))(
    '%s finds what it should in its sample, and nothing else',
    (id, entry) => {
      const result = runRegex({ ...entry, text: entry.sample, replacement: '' });
      if (!result.ok) throw new Error(result.problem.detail);
      expect(result.run.matches.map((match) => match.text)).toEqual(EXPECTED[id]);
    },
  );
});
