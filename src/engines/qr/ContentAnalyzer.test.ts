import { ContentAnalyzer } from './ContentAnalyzer';
import { TextContent } from './TextContent';
import { SAMPLE_CONTENTS } from './testing';

const analyzer = new ContentAnalyzer();

describe('ContentAnalyzer', () => {
  describe('the inverse of every encoder', () => {
    it.each(SAMPLE_CONTENTS.map((content) => [content.kind, content] as const))(
      'gives back the fields of a %s content',
      (kind, content) => {
        const scanned = analyzer.analyze(content.toText());

        expect(scanned.kind).toBe(kind);
        expect(scanned).toHaveProperty('content', content);
      },
    );
  });

  describe('recognising the type', () => {
    it.each([
      ['WIFI:S:Net;;', 'wifi'],
      ['MECARD:N:A;;', 'contact'],
      ['BEGIN:VCARD\nN:A;;;;\nEND:VCARD', 'contact'],
      ['BEGIN:VCALENDAR\nBEGIN:VEVENT\nDTSTART:20261205\nEND:VEVENT', 'event'],
      ['MATMSG:TO:a@b.fr;;', 'email'],
      ['mailto:a@b.fr', 'email'],
      ['SMSTO:06:hi', 'sms'],
      ['sms:06?body=hi', 'sms'],
      ['tel:06', 'phone'],
      ['geo:48.85,2.35', 'geo'],
      ['https://exemple.fr', 'url'],
      ['javascript:alert(1)', 'url'],
      ['exemple.fr', 'text'],
    ])('reads %j as %s', (text, kind) => {
      expect(analyzer.analyze(text).kind).toBe(kind);
    });

    it('ignores case and leading blanks in prefixes', () => {
      expect(analyzer.analyze('  wifi:s:Net;;').kind).toBe('wifi');
    });

    it('keeps the raw text of every result', () => {
      expect(analyzer.analyze('tel:06').raw).toBe('tel:06');
    });
  });

  describe('malformed content is plain text, never an error (E15)', () => {
    it.each([
      'WIFI:T:WPA;P:12345678;;',
      'BEGIN:VCARD\nN:A;;;;\n',
      'BEGIN:VEVENT\nSUMMARY:A\nEND:VEVENT',
      'mailto:%E0%A4%A',
      'SMSTO::hi',
      'tel:',
      'geo:200,2',
      'geo:abc',
    ])('reads %j as text', (text) => {
      const scanned = analyzer.analyze(text);

      expect(scanned.kind).toBe('text');
      expect(scanned).toHaveProperty('content', new TextContent({ text }));
    });
  });

  describe('links', () => {
    it('attaches the URL report', () => {
      const scanned = analyzer.analyze('javascript:alert(1)');

      expect(scanned.kind === 'url' && scanned.report.linkable).toBe(false);
    });
  });

  describe('positions', () => {
    it('reads latitude, longitude and the optional query', () => {
      expect(analyzer.analyze('GEO:-33.8688,151.2093,12;u=35?q=Op%C3%A9ra')).toEqual({
        kind: 'geo',
        raw: 'GEO:-33.8688,151.2093,12;u=35?q=Op%C3%A9ra',
        latitude: -33.8688,
        longitude: 151.2093,
        query: 'Opéra',
      });
    });

    it('has an empty query when there is none or it is badly encoded', () => {
      expect(analyzer.analyze('geo:1,2')).toMatchObject({ query: '' });
      expect(analyzer.analyze('geo:1,2?q=%E0%A4%A')).toMatchObject({ query: '' });
    });

    it('refuses an out-of-range longitude', () => {
      expect(analyzer.analyze('geo:1,181').kind).toBe('text');
    });
  });
});
