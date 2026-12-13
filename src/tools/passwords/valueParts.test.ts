import { passwordParts, phraseWords, pinGroups } from './valueParts';

describe('passwordParts', () => {
  it('groups runs of letters, digits and symbols', () => {
    expect(passwordParts('vT#q8Rm{{Lz2')).toEqual([
      { text: 'vT', kind: 'plain' },
      { text: '#', kind: 'symbol' },
      { text: 'q', kind: 'plain' },
      { text: '8', kind: 'digit' },
      { text: 'Rm', kind: 'plain' },
      { text: '{{', kind: 'symbol' },
      { text: 'Lz', kind: 'plain' },
      { text: '2', kind: 'digit' },
    ]);
  });

  it('keeps the text the same', () => {
    const value = '<script>&amp;';
    expect(
      passwordParts(value)
        .map((part) => part.text)
        .join(''),
    ).toBe(value);
  });
});

describe('phraseWords', () => {
  it('keeps each separator with the word before it, the digit apart', () => {
    expect(phraseWords('Gravel.Unwind4.Oval', '.')).toEqual([
      [
        { text: 'Gravel', kind: 'plain' },
        { text: '.', kind: 'separator' },
      ],
      [
        { text: 'Unwind', kind: 'plain' },
        { text: '4', kind: 'digit' },
        { text: '.', kind: 'separator' },
      ],
      [{ text: 'Oval', kind: 'plain' }],
    ]);
  });
});

describe('pinGroups', () => {
  it.each([
    ['1234', ['1234']],
    ['12345', ['12345']],
    ['402719', ['402', '719']],
    ['1234567', ['1234', '567']],
    ['12345678', ['1234', '5678']],
    ['123456789', ['123', '456', '789']],
    ['1234567890', ['1234', '567', '890']],
    ['123456789012', ['1234', '5678', '9012']],
  ])('%s → %o', (pin, groups) => {
    expect(pinGroups(pin)).toEqual(groups);
    expect(pinGroups(pin).join('')).toBe(pin);
  });
});
