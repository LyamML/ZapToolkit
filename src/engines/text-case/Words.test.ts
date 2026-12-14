import { splitWords } from './Words';

describe('splitWords', () => {
  it('splits on spaces and every kind of separator', () => {
    expect(splitWords('hello world')).toEqual(['hello', 'world']);
    expect(splitWords('snake_case-kebab.dot/path  and\nlines')).toEqual([
      'snake',
      'case',
      'kebab',
      'dot',
      'path',
      'and',
      'lines',
    ]);
    expect(splitWords('  --__  ')).toEqual([]);
    expect(splitWords('')).toEqual([]);
  });

  it('splits camelCase and PascalCase humps', () => {
    expect(splitWords('helloWorld')).toEqual(['hello', 'World']);
    expect(splitWords('HelloWorldAgain')).toEqual(['Hello', 'World', 'Again']);
  });

  it('keeps an acronym whole and ends it before the word that follows', () => {
    expect(splitWords('XMLHttpRequest')).toEqual(['XML', 'Http', 'Request']);
    expect(splitWords('parseHTML')).toEqual(['parse', 'HTML']);
    expect(splitWords('HTTPServer')).toEqual(['HTTP', 'Server']);
    expect(splitWords('CONSTANT_CASE')).toEqual(['CONSTANT', 'CASE']);
  });

  it('keeps digits with the letters they follow, and splits at a new hump', () => {
    expect(splitWords('base64Encode')).toEqual(['base64', 'Encode']);
    expect(splitWords('UTF8String')).toEqual(['UTF8', 'String']);
    expect(splitWords('version 2fa')).toEqual(['version', '2fa']);
    expect(splitWords('v1.2.10')).toEqual(['v1', '2', '10']);
  });

  it('reads accented letters as letters, in either composition', () => {
    expect(splitWords('déjàVu étéÉcole')).toEqual(['déjà', 'Vu', 'été', 'École']);
    expect(splitWords('e\u0301te\u0301')).toEqual(['\u00e9t\u00e9']);
  });

  it('keeps scripts without case in one piece', () => {
    expect(splitWords('日本語 テスト')).toEqual(['日本語', 'テスト']);
  });
});
