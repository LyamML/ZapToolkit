import { SmsContent } from './SmsContent';

describe('SmsContent', () => {
  it('writes SMSTO:number:message, with the separators of the number removed', () => {
    const content = new SmsContent({ number: '+33 6 12-34', message: 'Rdv à 10:30 ?' });

    expect(content.kind).toBe('sms');
    expect(content.toText()).toBe('SMSTO:+3361234:Rdv à 10:30 ?');
  });

  it('keeps the colon when there is no message', () => {
    expect(new SmsContent({ number: '0612' }).toText()).toBe('SMSTO:0612:');
  });

  it('needs a number made of phone characters', () => {
    expect(new SmsContent({ number: '' }).validate()).toEqual([
      { field: 'number', code: 'required' },
    ]);
    expect(new SmsContent({ number: '06 AB' }).validate()).toEqual([
      { field: 'number', code: 'phone-characters' },
    ]);
    expect(new SmsContent({ number: '06 12' }).validate()).toEqual([]);
  });

  describe('parsing', () => {
    it('reads back what it writes, colons in the message included', () => {
      const content = new SmsContent({ number: '+3361234', message: 'Rdv à 10:30 ?' });

      expect(SmsContent.parse(content.toText())).toEqual(content);
    });

    it('reads the SMS: form and a number without a message', () => {
      expect(SmsContent.parse('SMS:0612:Salut')).toEqual(
        new SmsContent({ number: '0612', message: 'Salut' }),
      );
      expect(SmsContent.parse('smsto:0612')).toEqual(new SmsContent({ number: '0612' }));
    });

    it('reads the sms: URI form with a body parameter', () => {
      expect(SmsContent.parse('sms:+33612?body=Salut%20toi')).toEqual(
        new SmsContent({ number: '+33612', message: 'Salut toi' }),
      );
      expect(SmsContent.parse('sms:0612?other=1')).toEqual(new SmsContent({ number: '0612' }));
    });

    it('gives nothing back without a number or with broken encoding', () => {
      expect(SmsContent.parse('SMSTO::hello')).toBeUndefined();
      expect(SmsContent.parse('sms:0612?body=%E0%A4%A')).toBeUndefined();
      expect(SmsContent.parse('tel:0612')).toBeUndefined();
    });
  });
});
