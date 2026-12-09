import { redactedName } from './RedactedName';

describe('redactedName', () => {
  it('names the result in the language of the page (D-059)', () => {
    expect(redactedName('contrat.pdf', 'fr')).toBe('contrat-caviarde.pdf');
    expect(redactedName('contrat.pdf', 'en')).toBe('contrat-redacted.pdf');
  });

  it('cleans a name no system would accept', () => {
    expect(redactedName('a:b.PDF', 'en')).toBe('a-b-redacted.pdf');
    expect(redactedName('.pdf', 'fr')).toBe('document-caviarde.pdf');
  });
});
