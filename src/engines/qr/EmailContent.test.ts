import { EmailContent } from './EmailContent';

describe('EmailContent', () => {
  it('writes a mailto: link with the subject and body percent-encoded (RFC 6068)', () => {
    const content = new EmailContent({
      address: 'lea@exemple.fr',
      subject: 'Réunion & café ?',
      body: 'Ligne 1\nLigne #2 100%',
    });

    expect(content.kind).toBe('email');
    expect(content.toText()).toBe(
      'mailto:lea@exemple.fr?subject=R%C3%A9union%20%26%20caf%C3%A9%20%3F' +
        '&body=Ligne%201%0D%0ALigne%20%232%20100%25',
    );
  });

  it('leaves out empty subject and body', () => {
    expect(new EmailContent({ address: 'a@b.fr' }).toText()).toBe('mailto:a@b.fr');
    expect(new EmailContent({ address: 'a@b.fr', body: 'x' }).toText()).toBe(
      'mailto:a@b.fr?body=x',
    );
  });

  it('needs an address of the form x@y', () => {
    expect(new EmailContent({ address: '' }).validate()).toEqual([
      { field: 'address', code: 'required' },
    ]);
    expect(new EmailContent({ address: 'lea.exemple.fr' }).validate()).toEqual([
      { field: 'address', code: 'email-format' },
    ]);
    expect(new EmailContent({ address: 'a@b?c' }).validate()).toEqual([
      { field: 'address', code: 'email-format' },
    ]);
    expect(new EmailContent({ address: 'a@b.fr' }).validate()).toEqual([]);
  });

  describe('parsing', () => {
    it('reads back what it writes', () => {
      const content = new EmailContent({
        address: 'lea@exemple.fr',
        subject: 'Réunion & café ?',
        body: 'Ligne 1\nLigne #2 + 100%',
      });

      expect(EmailContent.parse(content.toText())).toEqual(content);
    });

    it('reads parameters in any case and keeps + as a plus sign', () => {
      expect(EmailContent.parse('MAILTO:a@b.fr?Subject=1+1&BODY=ok&cc=c@d.fr')).toEqual(
        new EmailContent({ address: 'a@b.fr', subject: '1+1', body: 'ok' }),
      );
    });

    it('reads the MATMSG format', () => {
      expect(EmailContent.parse('MATMSG:TO:a@b.fr;SUB:Salut\\;toi;BODY:Texte;;')).toEqual(
        new EmailContent({ address: 'a@b.fr', subject: 'Salut;toi', body: 'Texte' }),
      );
    });

    it('gives nothing back for a MATMSG without recipient (E15)', () => {
      expect(EmailContent.parse('MATMSG:SUB:hi;;')).toBeUndefined();
    });

    it('percent-encodes a non-ASCII address in UTF-8 and reads it back (RFC 6068 § 2)', () => {
      const content = new EmailContent({ address: 'élodie@exemple.fr' });

      expect(content.toText()).toBe('mailto:%C3%A9lodie@exemple.fr');
      expect(EmailContent.parse(content.toText())).toEqual(content);
    });

    it('gives nothing back for broken percent-encoding or another prefix', () => {
      expect(EmailContent.parse('mailto:a@b.fr?subject=%E0%A4%A')).toBeUndefined();
      expect(EmailContent.parse('tel:123')).toBeUndefined();
    });

    it('skips parameters without a value', () => {
      expect(EmailContent.parse('mailto:a@b.fr?subject&body=x')?.body).toBe('x');
    });
  });
});
