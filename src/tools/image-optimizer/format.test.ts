import { numbersFor } from './format';

describe('ImageNumbers', () => {
  const fr = numbersFor('fr');
  const en = numbersFor('en');

  it('writes sizes in kilobytes, then megabytes with one decimal', () => {
    expect(fr.bytes(412 * 1024)).toBe('412\u00a0Ko');
    expect(en.bytes(3.2 * 1024 * 1024)).toBe('3.2\u00a0MB');
    expect(fr.bytes(10)).toBe('1\u00a0Ko');
  });

  it('writes the gain with a real minus sign, or a plus when heavier', () => {
    expect(fr.gain(1000, 130)).toBe('\u221287\u00a0%');
    expect(en.gain(100, 112)).toBe('+12%');
    expect(en.gain(0, 0)).toBe('0%');
  });

  it('writes dimensions and percentages', () => {
    expect(en.size({ width: 4032, height: 3024 })).toBe('4,032 × 3,024');
    expect(fr.percent(80)).toBe('80\u00a0%');
    expect(en.percent(80)).toBe('80%');
  });

  it('builds the numbers of a language once', () => {
    expect(numbersFor('fr')).toBe(fr);
  });
});
