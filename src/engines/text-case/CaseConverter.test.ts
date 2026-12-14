import { CASE_STYLES, CaseConverter, type CaseStyle } from './CaseConverter';

const convert = (text: string, style: CaseStyle, options = {}): string =>
  new CaseConverter(options).convert(text, style);

describe('identifier cases', () => {
  it.each([
    ['camel', 'xmlHttpRequest'],
    ['pascal', 'XmlHttpRequest'],
    ['snake', 'xml_http_request'],
    ['kebab', 'xml-http-request'],
    ['constant', 'XML_HTTP_REQUEST'],
    ['dot', 'xml.http.request'],
    ['path', 'xml/http/request'],
  ] as const)('writes XMLHttpRequest in %s case', (style, expected) => {
    expect(convert('XMLHttpRequest', style)).toBe(expected);
  });

  it('reads the words from any existing case or separator', () => {
    for (const source of [
      'hello big world',
      'helloBigWorld',
      'HelloBigWorld',
      'hello_big_world',
      'hello-big-world',
      'HELLO_BIG_WORLD',
      'hello.big.world',
      'hello/big/world',
      '  Hello,   big... world!  ',
    ]) {
      expect(convert(source, 'snake'), source).toBe('hello_big_world');
    }
  });

  it('keeps digits with their word', () => {
    expect(convert('base64 encode 2fa', 'camel')).toBe('base64Encode2fa');
    expect(convert('Version 1.2.10', 'snake')).toBe('version_1_2_10');
  });

  it('writes the capitals of a word with an accent as a capital', () => {
    expect(convert('été indien', 'pascal')).toBe('ÉtéIndien');
    expect(convert('ÉCOLE normale', 'camel')).toBe('écoleNormale');
  });

  it('has no word to write for a text with no letter', () => {
    expect(convert('', 'snake')).toBe('');
    expect(convert(' -_- ', 'camel')).toBe('');
  });
});

describe('lower and upper case', () => {
  it('change the letters and nothing else, accents kept', () => {
    expect(convert('Été, ÇA va ? Oui — 42!', 'lower')).toBe('été, ça va ? oui — 42!');
    expect(convert('Été, ça va ? Œuvre', 'upper')).toBe('ÉTÉ, ÇA VA ? ŒUVRE');
    expect(convert('straße', 'upper')).toBe('STRASSE');
  });
});

describe('options', () => {
  it('strips accents from identifiers only, when asked', () => {
    const options = { stripAccents: true, language: 'fr' } as const;
    expect(convert('Élève à l’œuvre', 'snake', options)).toBe('eleve_a_l_oeuvre');
    expect(convert('Élève', 'pascal', options)).toBe('Eleve');
    expect(convert('Élève à l’œuvre', 'lower', options)).toBe('élève à l’œuvre');
    expect(convert('Élève', 'lower', options)).toBe('élève');
    expect(convert('Élève', 'snake')).toBe('élève');
  });

  it('joins the letters of an English contraction, and cuts a French elision', () => {
    expect(convert("Don’t stop, it's", 'snake')).toBe('dont_stop_its');
    expect(convert('Don’t stop', 'snake', { language: 'fr' })).toBe('don_t_stop');
    expect(convert('l’été d’aujourd’hui', 'kebab', { language: 'fr' })).toBe('l-été-d-aujourd-hui');
  });

  it('converts each line on its own, keeping empty lines, to convert a list', () => {
    const list = 'userName\nfirst_name\n\nXMLHttpRequest';
    const options = { lineByLine: true };
    expect(convert(list, 'snake', options)).toBe('user_name\nfirst_name\n\nxml_http_request');
    expect(convert(list, 'upper', options)).toBe('USERNAME\nFIRST_NAME\n\nXMLHTTPREQUEST');
    // As one text, the lines are the words of one identifier.
    expect(convert(list, 'snake')).toBe('user_name_first_name_xml_http_request');
  });

  it('reads a Windows line break as a line break', () => {
    expect(convert('A\r\nB', 'lower', { lineByLine: true })).toBe('a\r\nb');
    expect(convert('a b\r\nc d', 'snake', { lineByLine: true })).toBe('a_b\nc_d');
  });
});

describe('convertAll', () => {
  it('writes the text in every case, in the order of the tool', () => {
    const all = new CaseConverter().convertAll('hello world');
    expect(Object.keys(all)).toEqual([...CASE_STYLES]);
    expect(all.camel).toBe('helloWorld');
    expect(all.upper).toBe('HELLO WORLD');
  });
});

describe('Title Case', () => {
  it('capitalises the words and lowers the rest, punctuation untouched', () => {
    expect(convert('the QUICK brown fox, jumping over 2 dogs!', 'title')).toBe(
      'The Quick Brown Fox, Jumping Over 2 Dogs!',
    );
    expect(convert('well-known état', 'title')).toBe('Well-Known État');
    expect(convert('first line\nsecond line', 'title')).toBe('First Line\nSecond Line');
  });

  it('keeps the small English words in lower case but for the first', () => {
    expect(convert('the lord of the rings and a tale', 'title')).toBe(
      'The Lord of the Rings and a Tale',
    );
    expect(convert('of mice and men', 'title')).toBe('Of Mice and Men');
    expect(convert('Don’t stop', 'title')).toBe('Don’t Stop');
  });

  it('keeps the small French words in lower case but for the first', () => {
    const options = { language: 'fr' } as const;
    expect(convert('le tour du monde en quatre-vingts jours', 'title', options)).toBe(
      'Le Tour du Monde en Quatre-Vingts Jours',
    );
    expect(convert('de la terre à la lune', 'title', options)).toBe('De la Terre à la Lune');
    expect(convert('LA PETITE FADETTE', 'title', options)).toBe('La Petite Fadette');
    // The same words are capitalised in English, which has other small words.
    expect(convert('le tour du monde', 'title')).toBe('Le Tour Du Monde');
  });

  it('cuts a French elision off its word', () => {
    const options = { language: 'fr' } as const;
    expect(convert('l’été et l’hiver, qu’il fait', 'title', options)).toBe(
      'L’Été et l’Hiver, qu’Il Fait',
    );
    expect(convert('aujourd’hui', 'title', options)).toBe('Aujourd’hui');
  });

  it('reads an identifier as the words it is made of', () => {
    expect(convert('helloWorld', 'title')).toBe('Hello World');
    expect(convert('snake_case_name', 'title')).toBe('Snake Case Name');
    expect(convert('XMLHttpRequest', 'title')).toBe('Xml Http Request');
    expect(convert('CONSTANT_CASE_OF_THE_NAME', 'title')).toBe('Constant Case of the Name');
    // A single word with a hyphen is a word, not an identifier.
    expect(convert('Jean-Pierre', 'title')).toBe('Jean-Pierre');
    expect(convert('HELLO', 'title')).toBe('Hello');
  });
});

describe('Sentence case', () => {
  it('capitalises the first letter of each sentence and lowers the rest', () => {
    expect(convert('hELLO there. HOW are you? fine! "quoted" one… next', 'sentence')).toBe(
      'Hello there. How are you? Fine! "Quoted" one… Next',
    );
    expect(convert('  éLAN du matin', 'sentence')).toBe('  Élan du matin');
  });

  it('does not start a sentence after a dot with no space', () => {
    expect(convert('See file.txt and v1.2 now', 'sentence')).toBe('See file.txt and v1.2 now');
  });

  it('reads an identifier as the words it is made of', () => {
    expect(convert('helloBigWorld', 'sentence')).toBe('Hello big world');
    expect(convert('kebab-case-name', 'sentence')).toBe('Kebab-case-name');
  });

  it('works line by line when asked', () => {
    expect(convert('one. two\nthree', 'sentence', { lineByLine: true })).toBe('One. Two\nThree');
  });
});
