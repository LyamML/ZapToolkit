import { PhoneContent } from './PhoneContent';

describe('PhoneContent', () => {
  it('writes tel: with the separators removed', () => {
    const content = new PhoneContent({ number: '+33 (0)1 23.45' });

    expect(content.kind).toBe('phone');
    expect(content.toText()).toBe('tel:+33012345');
  });

  it('needs a number made of phone characters', () => {
    expect(new PhoneContent({ number: '' }).validate()).toEqual([
      { field: 'number', code: 'required' },
    ]);
    expect(new PhoneContent({ number: 'abc' }).validate()).toEqual([
      { field: 'number', code: 'phone-characters' },
    ]);
  });

  it('reads back what it writes, and percent-encoded numbers', () => {
    expect(PhoneContent.parse('tel:+33012345')).toEqual(new PhoneContent({ number: '+33012345' }));
    expect(PhoneContent.parse('TEL:%2B33')).toEqual(new PhoneContent({ number: '+33' }));
  });

  it('gives nothing back without a number, with broken encoding or another prefix', () => {
    expect(PhoneContent.parse('tel:')).toBeUndefined();
    expect(PhoneContent.parse('tel:%E0%A4%A')).toBeUndefined();
    expect(PhoneContent.parse('sms:1')).toBeUndefined();
  });
});
