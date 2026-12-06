import { normalizedPath, shortPath } from './JsonPaths';

describe('paths', () => {
  it('writes the root', () => {
    expect(normalizedPath([])).toBe('$');
    expect(shortPath([])).toBe('$');
  });

  it('writes the normalized path of RFC 9535', () => {
    expect(normalizedPath(['tools', 1, 'name'])).toBe("$['tools'][1]['name']");
  });

  it('shortens plain names and keeps brackets for the others', () => {
    expect(shortPath(['tools', 1, 'name'])).toBe('$.tools[1].name');
    expect(shortPath(['first name', '1st', 'é'])).toBe("$['first name']['1st']['é']");
  });

  it('escapes quotes, backslashes and control characters', () => {
    expect(normalizedPath(["it's", 'a\\b', 'x\ny', '\t\b\f\r', '\u0001'])).toBe(
      String.raw`$['it\'s']['a\\b']['x\ny']['\t\b\f\r']['\u0001']`,
    );
  });
});
