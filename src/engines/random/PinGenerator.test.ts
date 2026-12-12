import { CryptoRandomSource } from './CryptoRandomSource';
import { entropyOf } from './Entropy';
import { MAX_TRIES } from './PasswordGenerator';
import { PinGenerator } from './PinGenerator';
import { DEFAULT_PIN_OPTIONS, PinPolicy, isEasyPin } from './PinPolicy';
import { RandomError } from './RandomError';
import { UniformPicker } from './UniformPicker';
import { ConstantSource, ScriptedSource } from './testing';

const generator = new PinGenerator(new UniformPicker(CryptoRandomSource.fromGlobal()));

describe('isEasyPin', () => {
  it.each(['0000', '9876', '012345', '111111', '0123456789'])('%s is easy', (pin) => {
    expect(isEasyPin(pin)).toBe(true);
  });

  it.each(['1235', '402719', '8901', '1212', '12a4', ''])('%s is not', (pin) => {
    expect(isEasyPin(pin)).toBe(false);
  });
});

describe('PinPolicy', () => {
  it('counts easy codes like an exhaustive search', () => {
    for (const digits of [4, 5]) {
      let easy = 0;
      for (let n = 0; n < 10 ** digits; n++) {
        if (isEasyPin(String(n).padStart(digits, '0'))) easy += 1;
      }
      expect(new PinPolicy({ digits, avoidEasy: true }).easyCount()).toBe(easy);
    }
    expect(new PinPolicy({ digits: 4, avoidEasy: true }).easyCount()).toBe(24);
    expect(new PinPolicy({ digits: 6, avoidEasy: true }).easyCount()).toBe(20);
    expect(new PinPolicy({ digits: 12, avoidEasy: true }).easyCount()).toBe(10);
  });

  it('gives the entropy of the codes left', () => {
    expect(entropyOf(new PinPolicy({ digits: 4, avoidEasy: true }))).toBeCloseTo(
      Math.log2(9976),
      9,
    );
    expect(new PinPolicy().combinations()).toBe(999_980n);
    expect(new PinPolicy({ digits: 6, avoidEasy: false }).combinations()).toBe(1_000_000n);
  });
});

describe('PinGenerator', () => {
  it('draws 6 digits by default', () => {
    for (let i = 0; i < 500; i++) {
      const pin = generator.generate(new PinPolicy());
      expect(pin).toMatch(/^\d{6}$/);
      expect(isEasyPin(pin)).toBe(false);
    }
    expect(DEFAULT_PIN_OPTIONS).toEqual({ digits: 6, avoidEasy: true });
  });

  it('draws again an easy code', () => {
    const digits = (pin: string): number[] => Array.from(pin, Number);
    const source = new ScriptedSource([
      ...digits('111111'),
      ...digits('123456'),
      ...digits('402719'),
    ]);
    expect(new PinGenerator(new UniformPicker(source)).generate(new PinPolicy())).toBe('402719');
  });

  it('keeps an easy code when not asked to avoid it', () => {
    const stuck = new PinGenerator(new UniformPicker(new ConstantSource(0)));
    expect(stuck.generate(new PinPolicy({ digits: 4, avoidEasy: false }))).toBe('0000');
    expect(() => stuck.generate(new PinPolicy({ digits: 4, avoidEasy: true }))).toThrow(
      expect.objectContaining({ code: 'retry-limit' }) as RandomError,
    );
    expect(MAX_TRIES).toBe(1000);
  });

  it.each([3, 13, 4.5])('refuses %s digits', (digits) => {
    expect(() => generator.generate(new PinPolicy({ digits, avoidEasy: true }))).toThrow(
      RandomError,
    );
  });
});
