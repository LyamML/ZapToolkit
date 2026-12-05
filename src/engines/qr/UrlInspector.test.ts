import { UrlInspector } from './UrlInspector';

const inspector = new UrlInspector();

describe('UrlInspector', () => {
  describe('links that can be opened', () => {
    it('opens only http and https, through the normalised href', () => {
      const report = inspector.inspect('HTTPS://Exemple.FR/a b');

      expect(report).toMatchObject({
        scheme: 'https',
        host: 'exemple.fr',
        asciiHost: 'exemple.fr',
        linkable: true,
        href: 'https://exemple.fr/a%20b',
        warnings: [],
      });
    });

    it('warns about plain http', () => {
      expect(inspector.inspect('http://exemple.fr').warnings).toEqual(['not-https']);
    });
  });

  describe('links that are never opened', () => {
    it.each([
      'javascript:alert(1)',
      'JaVaScRiPt:alert(1)',
      '  \u0001javascript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'file:///etc/passwd',
      'intent://scan/#Intent;scheme=zxing;end',
      'vbscript:msgbox(1)',
    ])('refuses %s', (raw) => {
      const report = inspector.inspect(raw);

      expect(report.linkable).toBe(false);
      expect(report.href).toBeUndefined();
      expect(report.warnings).toContain('not-web');
    });

    it('names the scheme in lower case', () => {
      expect(inspector.inspect('JaVaScRiPt:alert(1)').scheme).toBe('javascript');
    });

    it('refuses an http link the URL parser cannot read', () => {
      const report = inspector.inspect('http://exa mple.fr');

      expect(report.linkable).toBe(false);
      expect(report.warnings).toEqual(['malformed']);
      expect(report.scheme).toBe('http');
    });
  });

  describe('look-alike and misleading links', () => {
    it('shows a non-Latin domain in Punycode too, with a warning', () => {
      const report = inspector.inspect('https://p\u0430ypal.com/login');

      expect(report.host).toBe('p\u0430ypal.com');
      expect(report.asciiHost.startsWith('xn--')).toBe(true);
      expect(report.warnings).toEqual(['non-ascii-host']);
      expect(report.linkable).toBe(true);
    });

    it('also warns when the domain is already written in Punycode', () => {
      expect(inspector.inspect('https://xn--pypal-4ve.com').warnings).toEqual(['non-ascii-host']);
    });

    it('names the real site of a user@host link', () => {
      const report = inspector.inspect('https://banque.fr@pirate.example/');

      expect(report.host).toBe('pirate.example');
      expect(report.warnings).toEqual(['credentials']);
    });

    it.each(['https://192.168.1.1/', 'https://0x7f.1/', 'https://[::1]/', 'http://3232235777/'])(
      'warns about an IP address: %s',
      (raw) => {
        expect(inspector.inspect(raw).warnings).toContain('ip-host');
      },
    );

    it('warns about a link over 2 000 characters', () => {
      const prefix = 'https://exemple.fr/';

      expect(inspector.inspect(prefix + 'a'.repeat(2000 - prefix.length)).warnings).toEqual([]);
      expect(inspector.inspect(prefix + 'a'.repeat(2001 - prefix.length)).warnings).toEqual([
        'too-long',
      ]);
    });

    it('warns about invisible, direction or control characters, line breaks included', () => {
      expect(inspector.inspect('https://exemple.fr/\u202Efdp.exe').warnings).toEqual([
        'hidden-characters',
      ]);
      expect(inspector.inspect('https://exem\nple.fr/').warnings).toEqual(['hidden-characters']);
    });

    it('lists several warnings in a fixed order', () => {
      expect(inspector.inspect('http://a@10.0.0.1/\u200B').warnings).toEqual([
        'not-https',
        'credentials',
        'ip-host',
        'hidden-characters',
      ]);
    });
  });

  describe('telling a link from text', () => {
    it.each([
      'https://exemple.fr',
      'http://x',
      '  javascript:alert("a b")',
      'data:text/plain,hello world',
      'otpauth://totp/x?secret=y',
      'bitcoin:abc123',
    ])('reads %s as a link', (text) => {
      expect(UrlInspector.isUrlLike(text)).toBe(true);
    });

    it.each(['exemple.fr', 'Note: acheter du pain', '12:30', 'hello', ''])(
      'reads %s as text',
      (text) => {
        expect(UrlInspector.isUrlLike(text)).toBe(false);
      },
    );
  });
});
