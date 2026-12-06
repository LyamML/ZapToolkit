import { textLeft } from './TextCheck';

describe('textLeft', () => {
  const change = { page: 0, removed: ['1 200,00 €'], added: ['1 250,00 €'] };

  it('accepts a page where the removed text is gone', () => {
    expect(textLeft('Total 1 200,00 € TTC', 'Total 1 250,00 € TTC', change)).toBe(false);
  });

  it('finds a removed text still on the page, spaces aside', () => {
    expect(textLeft('Total 1 200,00 €', 'Total 1 200,00€ 1 250,00 €', change)).toBe(true);
  });

  it('allows the same text where the page had it twice and only one was removed', () => {
    const twice = { page: 0, removed: ['Lyon'], added: [] };
    expect(textLeft('Lyon et Lyon', 'Lyon et', twice)).toBe(false);
    expect(textLeft('Lyon et Lyon', 'Lyon et Lyon', twice)).toBe(true);
  });

  it('allows a removed text that Zap writes again, and ignores short pieces', () => {
    expect(textLeft('Devis', 'Devis', { page: 0, removed: ['Devis'], added: ['Devis'] })).toBe(
      false,
    );
    expect(textLeft('a b', 'a b', { page: 0, removed: ['a'], added: [] })).toBe(false);
  });
});
