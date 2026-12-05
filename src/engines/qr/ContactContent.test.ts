import { ContactContent } from './ContactContent';

const CRLF = '\r\n';

const full = {
  firstName: 'Léa',
  lastName: 'Martin',
  organization: 'Zap, SARL',
  title: 'Développeuse',
  mobilePhone: '+33 6 12 34 56 78',
  workPhone: '01.23.45.67.89',
  email: 'lea@exemple.fr',
  website: 'https://exemple.fr/a,b',
  address: '1 rue de la Paix\n75002 Paris',
  note: 'Pas le lundi; merci',
};

describe('ContactContent', () => {
  describe('vCard 3.0', () => {
    it('writes every filled field, in order, with CRLF line ends', () => {
      expect(new ContactContent(full).toText()).toBe(
        [
          'BEGIN:VCARD',
          'VERSION:3.0',
          'N:Martin;Léa;;;',
          'FN:Léa Martin',
          'ORG:Zap\\, SARL',
          'TITLE:Développeuse',
          'TEL;TYPE=CELL:+33612345678',
          'TEL;TYPE=WORK:0123456789',
          'EMAIL:lea@exemple.fr',
          'URL:https://exemple.fr/a,b',
          'ADR:;;1 rue de la Paix\\n75002 Paris;;;;',
          'NOTE:Pas le lundi\\; merci',
          'END:VCARD',
        ].join(CRLF),
      );
    });

    it('leaves empty fields out but keeps N and FN, which vCard 3.0 requires', () => {
      expect(new ContactContent({ organization: 'Zap' }).toText()).toBe(
        ['BEGIN:VCARD', 'VERSION:3.0', 'N:;;;;', 'FN:Zap', 'ORG:Zap', 'END:VCARD'].join(CRLF),
      );
    });

    it('does not fold long lines', () => {
      const note = 'x'.repeat(200);

      expect(new ContactContent({ lastName: 'A', note }).toText()).toContain(`NOTE:${note}${CRLF}`);
    });

    it('defaults to the vCard format and has the contact kind', () => {
      const content = new ContactContent({ lastName: 'A' });

      expect(content.format).toBe('vcard3');
      expect(content.kind).toBe('contact');
    });
  });

  describe('MeCard', () => {
    it('writes the compact format with MeCard escapes', () => {
      expect(new ContactContent({ ...full, title: '' }, 'mecard').toText()).toBe(
        'MECARD:N:Martin,Léa;ORG:Zap\\, SARL;TEL:+33612345678;TEL:0123456789;' +
          'EMAIL:lea@exemple.fr;URL:https\\://exemple.fr/a\\,b;' +
          'ADR:1 rue de la Paix\n75002 Paris;NOTE:Pas le lundi\\; merci;;',
      );
    });

    it('writes N only when there is a name', () => {
      expect(new ContactContent({ organization: 'Zap' }, 'mecard').toText()).toBe(
        'MECARD:ORG:Zap;;',
      );
    });
  });

  describe('validation', () => {
    it('accepts a full contact', () => {
      expect(new ContactContent(full).validate()).toEqual([]);
    });

    it('needs a first name, a last name or an organisation', () => {
      expect(new ContactContent({ email: 'a@b.fr' }).validate()).toEqual([
        { field: 'name', code: 'name-or-organization' },
      ]);
      expect(new ContactContent({ firstName: 'Léa' }).validate()).toEqual([]);
      expect(new ContactContent({ organization: 'Zap' }).validate()).toEqual([]);
    });

    it('checks the e-mail address and the phone numbers when they are filled', () => {
      const content = new ContactContent({
        lastName: 'A',
        email: 'not an address',
        mobilePhone: '06 AB',
        workPhone: 'x',
      });

      expect(content.validate()).toEqual([
        { field: 'email', code: 'email-format' },
        { field: 'mobilePhone', code: 'phone-characters' },
        { field: 'workPhone', code: 'phone-characters' },
      ]);
    });
  });

  describe('.vcf file (D-043 § 6)', () => {
    it('is a vCard 3.0 with folded lines and a final CRLF, even for a MeCard', () => {
      const file = new ContactContent(
        { lastName: 'A', note: 'x'.repeat(100) },
        'mecard',
      ).toVcfFile();

      expect(file.startsWith(`BEGIN:VCARD${CRLF}VERSION:3.0${CRLF}`)).toBe(true);
      expect(file.endsWith(`END:VCARD${CRLF}`)).toBe(true);
      expect(file).toContain(`NOTE:${'x'.repeat(70)}${CRLF} x`);
    });

    it('is rewritten from the fields read, never from the raw text: read → fields → file → read', () => {
      const read = 'MECARD:N:Martin,Léa;TEL:0612;EMAIL:lea@exemple.fr;X-SCRIPT:<script>;;';
      const parsed = ContactContent.parse(read);
      const file = parsed?.toVcfFile() ?? '';

      expect(file).not.toContain('script');
      expect(ContactContent.parse(file)?.fields).toEqual(parsed?.fields);
    });
  });

  describe('trapped codes (spec § 6, A12)', () => {
    /** Names of the properties of a vCard file, one per logical line. */
    function propertiesOf(file: string): string[] {
      return file
        .replace(/\r\n[ \t]/g, '')
        .split('\r\n')
        .filter((line) => line !== '')
        .map((line) => line.split(/[;:]/)[0] ?? '');
    }

    it('cannot inject properties through a MeCard phone number', () => {
      const read =
        'MECARD:N:Doe,J;TEL:0612\r\nURL:javascript:alert(1)\r\nPHOTO;VALUE=uri:http://t.example/x;;';
      const file = ContactContent.parse(read)?.toVcfFile() ?? '';

      expect(propertiesOf(file)).toEqual(['BEGIN', 'VERSION', 'N', 'FN', 'END']);
      expect(file).not.toMatch(/javascript|PHOTO/);
    });

    it('cannot inject properties through a name with a line break', () => {
      const read = 'MECARD:N:Doe\r\nURL:javascript:alert(1),J;;';
      const file = ContactContent.parse(read)?.toVcfFile() ?? '';

      expect(propertiesOf(file)).toEqual(['BEGIN', 'VERSION', 'N', 'FN', 'END']);
    });

    it('drops PHOTO, KEY and every property it does not know', () => {
      const read = [
        'BEGIN:VCARD',
        'VERSION:3.0',
        'N:Doe;J;;;',
        'PHOTO;VALUE=uri:http://t.example/x.png',
        'KEY;TYPE=PGP:http://t.example/key',
        'X-EVIL:1',
        'END:VCARD',
      ].join('\r\n');
      const file = ContactContent.parse(read)?.toVcfFile() ?? '';

      expect(propertiesOf(file)).toEqual(['BEGIN', 'VERSION', 'N', 'FN', 'END']);
    });

    it('never writes a website that is not http(s), nor an invalid phone or e-mail', () => {
      const content = new ContactContent({
        lastName: 'Doe',
        website: 'javascript:alert(1)',
        mobilePhone: '06 12 AB',
        email: 'not an address',
      });

      expect(propertiesOf(content.toVcfFile())).toEqual(['BEGIN', 'VERSION', 'N', 'FN', 'END']);
    });
  });

  describe('fromScanned', () => {
    it('keeps valid fields and lists the ones it drops', () => {
      const scanned = new ContactContent(
        {
          lastName: 'Doe',
          website: 'javascript:alert(1)',
          mobilePhone: '0612\r\nURL:x',
          workPhone: '01 23',
          email: 'bad',
        },
        'mecard',
      );
      const { content, dropped } = ContactContent.fromScanned(scanned);

      expect(content.fields).toMatchObject({
        lastName: 'Doe',
        website: '',
        mobilePhone: '',
        workPhone: '01 23',
        email: '',
      });
      expect(content.format).toBe('mecard');
      expect(dropped).toEqual(['mobilePhone', 'email', 'website']);
    });

    it('keeps an https website and drops nothing from a clean contact', () => {
      const scanned = new ContactContent({ lastName: 'Doe', website: 'https://exemple.fr' });

      expect(ContactContent.fromScanned(scanned)).toEqual({ content: scanned, dropped: [] });
    });
  });

  describe('vCard 2.1 quoted-printable', () => {
    it('decodes UTF-8 values, soft line breaks included', () => {
      const read = [
        'BEGIN:VCARD',
        'VERSION:2.1',
        'N;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:Dupr=C3=A9;L=C3=A9a',
        'NOTE;ENCODING=QUOTED-PRINTABLE:Une note tr=C3=A8s =',
        'longue',
        'ADR;QUOTED-PRINTABLE:;;1 rue=0A75002 Paris;;;;',
        'END:VCARD',
      ].join('\r\n');

      expect(ContactContent.parse(read)?.fields).toMatchObject({
        lastName: 'Dupré',
        firstName: 'Léa',
        note: 'Une note très longue',
        address: '1 rue\n75002 Paris',
      });
    });

    it('decodes another charset when the browser knows it', () => {
      const read = 'BEGIN:VCARD\nN;CHARSET=ISO-8859-1;ENCODING=QUOTED-PRINTABLE:Dupr=E9\nEND:VCARD';

      expect(ContactContent.parse(read)?.fields.lastName).toBe('Dupré');
    });

    it('falls back to UTF-8 for an unknown charset', () => {
      const read = 'BEGIN:VCARD\nN;CHARSET=X-NOPE;ENCODING=QUOTED-PRINTABLE:Dupr=C3=A9\nEND:VCARD';

      expect(ContactContent.parse(read)?.fields.lastName).toBe('Dupré');
    });
  });

  describe('parsing', () => {
    it('reads back its own vCard, escapes and line breaks included', () => {
      const content = new ContactContent({
        ...full,
        mobilePhone: '+33612345678',
        workPhone: '0123456789',
        organization: 'A;B,C\\D',
      });

      expect(ContactContent.parse(content.toText())).toEqual(content);
    });

    it('reads back its own MeCard (no title in MeCard)', () => {
      const content = new ContactContent(
        { ...full, title: '', mobilePhone: '+33612345678', workPhone: '0123456789' },
        'mecard',
      );

      expect(ContactContent.parse(content.toText())).toEqual(content);
    });

    it('reads a vCard from elsewhere: LF line ends, folded lines, groups, vCard 2.1 types', () => {
      const text = [
        'begin:vcard',
        'VERSION:2.1',
        'FN:Jean Dupont',
        'item1.TEL;WORK;VOICE:01 23',
        'TEL;CELL:06 12',
        'NOTE:une note',
        '  pliée',
        'ORG:Société;Service',
        'ADR;TYPE=HOME:;;2 rue;Lyon;;69001;France',
        'END:VCARD',
      ].join('\n');
      const parsed = ContactContent.parse(text);

      expect(parsed?.fields).toMatchObject({
        firstName: 'Jean Dupont',
        lastName: '',
        workPhone: '01 23',
        mobilePhone: '06 12',
        note: 'une note pliée',
        organization: 'Société, Service',
        address: '2 rue, Lyon, 69001, France',
      });
      expect(parsed?.format).toBe('vcard3');
    });

    it('fills the mobile slot first for phones without a known type', () => {
      const text = 'BEGIN:VCARD\nN:A;;;;\nTEL:1\nTEL:2\nTEL:3\nEND:VCARD';

      expect(ContactContent.parse(text)?.fields).toMatchObject({
        mobilePhone: '1',
        workPhone: '2',
      });
    });

    it('gives nothing back for a vCard without END or without any name', () => {
      expect(ContactContent.parse('BEGIN:VCARD\nN:A;B\n')).toBeUndefined();
      expect(ContactContent.parse('BEGIN:VCARD\nEMAIL:a@b.fr\nEND:VCARD')).toBeUndefined();
      expect(ContactContent.parse('MECARD:EMAIL:a@b.fr;;')).toBeUndefined();
      expect(ContactContent.parse('hello')).toBeUndefined();
    });

    it('skips lines and fields it cannot read', () => {
      const vcard = 'BEGIN:VCARD\nno colon here\nX-FOO:bar\nN:A;;;;\nEND:VCARD';
      const mecard = 'MECARD:junk;N:A;SOUND:x;;';

      expect(ContactContent.parse(vcard)?.fields.lastName).toBe('A');
      expect(ContactContent.parse(mecard)?.fields.lastName).toBe('A');
    });
  });
});
