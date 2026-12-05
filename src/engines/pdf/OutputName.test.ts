import { OutputName } from './OutputName';

describe('OutputName', () => {
  it('drops the .pdf extension of the source name, whatever its case', () => {
    expect(OutputName.base('Contrat 2026.PDF')).toBe('Contrat 2026');
  });

  it('replaces characters that Windows forbids in file names', () => {
    expect(OutputName.base('a<b>c:d"e/f\\g|h?i*j.pdf')).toBe('a-b-c-d-e-f-g-h-i-j');
  });

  it('removes control characters and trims dots and spaces', () => {
    expect(OutputName.base(' .rapport\u0007 . .pdf')).toBe('rapport');
  });

  it('falls back to "document" when nothing is left', () => {
    expect(OutputName.base('...pdf')).toBe('document');
    expect(OutputName.base('')).toBe('document');
  });

  it('keeps names to 120 characters', () => {
    expect(OutputName.base(`${'x'.repeat(300)}.pdf`)).toHaveLength(120);
  });

  it('adds a suffix to a PDF name', () => {
    expect(OutputName.pdf('devis.pdf', 'fusionne')).toBe('devis-fusionne.pdf');
  });

  it('numbers split parts with at least two digits', () => {
    expect(OutputName.part('quote.pdf', 0, 3, 'part')).toBe('quote-part-01.pdf');
    expect(OutputName.part('devis.pdf', 99, 120, 'partie')).toBe('devis-partie-100.pdf');
  });

  it('names a range part after its pages', () => {
    expect(OutputName.rangePart('devis.pdf', '1-3')).toBe('devis-p1-3.pdf');
  });

  it('names the archive of a split', () => {
    expect(OutputName.zip('devis.pdf', 'decoupe')).toBe('devis-decoupe.zip');
  });
});
