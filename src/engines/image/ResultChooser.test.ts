import { ResultChooser, type EncodingFacts } from './ResultChooser';

const heavierPng: EncodingFacts = {
  source: 'png',
  originalBytes: 1000,
  output: 'png',
  encodedBytes: 1200,
  resized: false,
  orientation: 1,
  animated: false,
};

describe('ResultChooser.choose', () => {
  it('keeps the cleaned original when re-encoding only adds weight (A3)', () => {
    expect(ResultChooser.choose(heavierPng)).toEqual({ use: 'original' });
  });

  it('gives the lighter result', () => {
    expect(ResultChooser.choose({ ...heavierPng, encodedBytes: 400 })).toEqual({
      use: 'encoded',
      heavier: false,
    });
  });

  it('gives what was asked for, said heavier, when the format or the size changes', () => {
    expect(ResultChooser.choose({ ...heavierPng, output: 'jpeg' })).toEqual({
      use: 'encoded',
      heavier: true,
    });
    expect(ResultChooser.choose({ ...heavierPng, resized: true })).toEqual({
      use: 'encoded',
      heavier: true,
    });
  });

  it('re-encodes a sideways photo rather than losing its orientation', () => {
    expect(
      ResultChooser.choose({ ...heavierPng, source: 'jpeg', output: 'jpeg', orientation: 6 }),
    ).toEqual({ use: 'encoded', heavier: true });
  });

  it('cannot keep an AVIF original: its metadata cannot be removed without re-encoding', () => {
    expect(ResultChooser.choose({ ...heavierPng, source: 'avif', output: 'avif' })).toEqual({
      use: 'encoded',
      heavier: true,
    });
  });
});
