import { PhoneNumber } from './PhoneNumber';

describe('PhoneNumber', () => {
  it('accepts +, digits, spaces, dots, dashes and brackets', () => {
    expect(PhoneNumber.isValid('+33 (0)6 12.34-56 78')).toBe(true);
  });

  it('refuses letters, other symbols and numbers without digits', () => {
    expect(PhoneNumber.isValid('06 12 AB')).toBe(false);
    expect(PhoneNumber.isValid('06;12')).toBe(false);
    expect(PhoneNumber.isValid('+ ()')).toBe(false);
    expect(PhoneNumber.isValid('')).toBe(false);
  });

  it('accepts + only at the start', () => {
    expect(PhoneNumber.isValid('06+12')).toBe(false);
  });

  it('reports a missing or invalid required number under the given field', () => {
    expect(PhoneNumber.issues('number', ' ')).toEqual([{ field: 'number', code: 'required' }]);
    expect(PhoneNumber.issues('number', 'x')).toEqual([
      { field: 'number', code: 'phone-characters' },
    ]);
    expect(PhoneNumber.issues('number', '06')).toEqual([]);
  });

  it('removes separators when encoding', () => {
    expect(PhoneNumber.normalize(' +33 (0)6 12.34-56 78 ')).toBe('+330612345678');
  });
});
