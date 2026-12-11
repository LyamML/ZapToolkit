import { XMLValidator } from 'fast-xml-parser';

import { printJson } from '../../json/JsonPrinter';
import { DataError } from '../DataError';
import { DATA_LIMITS } from '../DataLimits';
import {
  DEFAULT_READ_OPTIONS,
  DEFAULT_WRITE_OPTIONS,
  type XmlReadOptions,
  type XmlWriteOptions,
} from '../DataOptions';
import { JsonDataReader } from '../json/JsonDataReader';
import { isXmlName, xmlName } from './XmlNames';
import { XmlReader } from './XmlReader';
import { scanXml } from './XmlScanner';
import { XmlWriter } from './XmlWriter';

function failure(run: () => unknown): DataError {
  try {
    run();
  } catch (error) {
    if (error instanceof DataError) return error;
    throw error;
  }
  throw new Error('Expected a DataError');
}

const read = (text: string, options: Partial<XmlReadOptions> = {}) =>
  new XmlReader().read(text, { ...DEFAULT_READ_OPTIONS.xml, ...options });
const toJson = (text: string, options: Partial<XmlReadOptions> = {}) =>
  printJson(read(text, options).tree);
const json = (text: string) => new JsonDataReader().read(text).tree;
const write = (text: string, options: Partial<XmlWriteOptions> = {}) =>
  new XmlWriter().write(json(text), { ...DEFAULT_WRITE_OPTIONS.xml, ...options });

const BOOK = '<book id="1"><title>Zap</title><tag>a</tag><tag>b</tag><empty/></book>';

describe('XmlReader', () => {
  it('follows the convention of spec § 9', () => {
    const result = read(BOOK);
    expect(printJson(result.tree)).toBe(
      '{"book":{"@id":"1","title":"Zap","tag":["a","b"],"empty":null}}',
    );
    expect(result.losses).toEqual([{ kind: 'xml-attributes', count: 1 }]);
    expect(result.stats).toEqual({ elements: 5 });
  });

  it('puts the text of an element with attributes in #text', () => {
    expect(toJson('<a x="1">hi</a>')).toBe('{"a":{"@x":"1","#text":"hi"}}');
  });

  it('reports text mixed with elements, its order lost', () => {
    const result = read('<p>Hello <b>you</b> there<i>!</i></p>');
    expect(printJson(result.tree)).toBe('{"p":{"b":"you","i":"!","#text":"Hello there"}}');
    expect(result.losses).toEqual([{ kind: 'xml-mixed-content', count: 1, where: ['p'] }]);
  });

  it('decodes the predefined entities and character references, CDATA as text', () => {
    expect(toJson('<a t="&quot;&lt;&#65;">x &amp; y &#x1F600; <![CDATA[<raw> &amp;]]></a>')).toBe(
      '{"a":{"@t":"\\"<A","#text":"x & y 😀 <raw> &amp;"}}',
    );
  });

  it('refuses an undeclared entity and a reference to a forbidden character', () => {
    expect(failure(() => read('<a>\n x &nbsp;</a>')).details).toEqual({
      reason: 'xml-unknown-entity',
      position: { line: 2, column: 4 },
      name: '&nbsp;',
    });
    expect(failure(() => read('<a>&#1;</a>')).details).toMatchObject({ reason: 'xml-character' });
  });

  it('keeps namespaces as written', () => {
    expect(toJson('<r xmlns:ns="urn:x"><ns:item>1</ns:item></r>')).toBe(
      '{"r":{"@xmlns:ns":"urn:x","ns:item":"1"}}',
    );
  });

  it('drops the spaces of the layout, trims texts unless asked', () => {
    expect(toJson('<a>\n  <b>  x  </b>\n  <c>   </c>\n</a>')).toBe('{"a":{"b":"x","c":null}}');
    expect(toJson('<a>\n  <b>  x  </b>\n</a>', { keepWhitespace: true })).toBe(
      '{"a":{"b":"  x  "}}',
    );
  });

  it('makes arrays of every child element when asked', () => {
    expect(toJson('<a><b>1</b></a>', { alwaysArray: true })).toBe('{"a":{"b":["1"]}}');
  });

  it('guesses types only when asked (question 7)', () => {
    expect(toJson('<a n="12"><b>007</b><c>1.5</c><d>true</d></a>')).toBe(
      '{"a":{"@n":"12","b":"007","c":"1.5","d":"true"}}',
    );
    const result = read(
      '<a n="12"><b>007</b><c>1.5</c><d>true</d><e>12345678901234567890</e></a>',
      {
        guessTypes: true,
      },
    );
    expect(printJson(result.tree)).toBe(
      '{"a":{"@n":12,"b":"007","c":1.5,"d":true,"e":"12345678901234567890"}}',
    );
    expect(result.losses).toContainEqual({
      kind: 'type-guessed',
      count: 3,
      breakdown: { number: 2, boolean: 1 },
    });
  });

  it('drops comments and instructions, and says so', () => {
    const result = read('<?xml version="1.0"?><!-- a --><?style x?><r><!-- b --><?pi y?>1</r>');
    expect(printJson(result.tree)).toBe('{"r":"1"}');
    expect(result.losses).toEqual([
      { kind: 'xml-processing-instruction', count: 2, items: ['style', 'pi'] },
      { kind: 'comments-dropped', count: 2 },
    ]);
  });

  it('ignores a DOCTYPE without entities, never loading anything (E7)', () => {
    const result = read(
      '<?xml version="1.0"?>\n<!DOCTYPE note SYSTEM "http://example.com/x.dtd">\n<note>x</note>',
    );
    expect(printJson(result.tree)).toBe('{"note":"x"}');
    expect(result.losses).toEqual([{ kind: 'xml-doctype', count: 1 }]);
  });

  it('refuses a DOCTYPE that declares entities: XXE and billion laughs (E7, spec § 5)', () => {
    expect(
      failure(() => read('<!DOCTYPE x [<!ENTITY a SYSTEM "file:///etc/passwd">]><x>&a;</x>')).code,
    ).toBe('xml-entities');
    const laughs = [
      '<?xml version="1.0"?>',
      '<!DOCTYPE lolz [',
      ' <!ENTITY lol "lol">',
      ' <!ENTITY lol2 "&lol;&lol;&lol;&lol;&lol;&lol;&lol;&lol;&lol;&lol;">',
      ' <!ENTITY lol3 "&lol2;&lol2;&lol2;&lol2;&lol2;&lol2;&lol2;&lol2;&lol2;&lol2;">',
      ']>',
      '<lolz>&lol3;</lolz>',
    ].join('\n');
    expect(failure(() => read(laughs)).code).toBe('xml-entities');
    expect(failure(() => read('<!DOCTYPE x [<!-- c --> <!ENTITY a "b">]><x/>')).code).toBe(
      'xml-entities',
    );
  });

  it('refuses a DOCTYPE out of place, or never closed', () => {
    expect(failure(() => read('<a><!DOCTYPE x></a>')).details).toMatchObject({
      reason: 'xml-structure',
    });
    expect(failure(() => read('<!DOCTYPE x [ <a/>')).details).toMatchObject({
      reason: 'xml-structure',
    });
  });

  it('refuses many numeric references only as far as they are valid', () => {
    const many = '<a>' + '&#65;'.repeat(100_000) + '</a>';
    expect(printJson(read(many).tree)).toBe(`{"a":"${'A'.repeat(100_000)}"}`);
  });

  it('gives the place of a badly formed document (E2)', () => {
    expect(failure(() => read('<a>\n<b></a>')).details).toEqual({
      reason: 'xml-tag',
      position: { line: 2, column: 4 },
    });
    expect(failure(() => read('<a x="1" x="2"/>')).details).toMatchObject({
      reason: 'xml-attribute',
    });
    expect(failure(() => read('<a/>\n<b/>')).details).toEqual({
      reason: 'xml-structure',
      position: { line: 2, column: 1 },
    });
    expect(failure(() => read('<a>1</a>text')).details).toMatchObject({ reason: 'xml-structure' });
    expect(failure(() => read('text')).details).toMatchObject({ reason: 'xml-character' });
  });

  it('refuses nesting past 128 levels and too many elements (E4, E5)', () => {
    expect(failure(() => read('<a>'.repeat(129) + '</a>'.repeat(129))).code).toBe('too-deep');
    expect(() => read('<a>'.repeat(128) + '</a>'.repeat(128))).not.toThrow();
    expect(failure(() => read('<a>'.repeat(10_000) + '</a>'.repeat(10_000))).code).toBe('too-deep');
    const reader = new XmlReader({ ...DATA_LIMITS, maxElements: 3 });
    expect(failure(() => reader.read('<a><b/><b/><b/></a>', DEFAULT_READ_OPTIONS.xml)).code).toBe(
      'too-many-elements',
    );
  });

  it('keeps __proto__ and constructor as ordinary names (spec § 5)', () => {
    expect(toJson('<r constructor="c"><__proto__>x</__proto__><prototype/></r>')).toBe(
      '{"r":{"@constructor":"c","__proto__":"x","prototype":null}}',
    );
    expect(({} as Record<string, unknown>)['x']).toBeUndefined();
  });

  it('shows markup in values as text, never as HTML', () => {
    expect(toJson('<a>&lt;script&gt;alert(1)&lt;/script&gt;</a>')).toBe(
      '{"a":"<script>alert(1)</script>"}',
    );
  });
});

describe('XmlWriter', () => {
  it('writes the convention back (spec § 9)', () => {
    const { tree } = read(BOOK);
    expect(
      new XmlWriter().write(tree, {
        ...DEFAULT_WRITE_OPTIONS.xml,
        declaration: false,
        indent: 'minify',
      }).text,
    ).toBe(BOOK);
  });

  it('indents, declares, and wraps a root that is not one key', () => {
    expect(write('{"a":1,"b":[true,null],"c":{"@x":"y","#text":"t","d":"e"}}').text).toBe(
      [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<root>',
        '  <a>1</a>',
        '  <b>true</b>',
        '  <b/>',
        '  <c x="y">t',
        '    <d>e</d>',
        '  </c>',
        '</root>',
        '',
      ].join('\n'),
    );
    expect(write('[1,[2]]', { rootName: 'list', declaration: false, indent: 'tab' }).text).toBe(
      '<list>\n\t<item>1</item>\n\t<item>\n\t\t<item>2</item>\n\t</item>\n</list>\n',
    );
    expect(write('"x"', { declaration: false, lineEnding: 'crlf', indent: 4 }).text).toBe(
      '<root>x</root>\r\n',
    );
    expect(write('{"a":[1]}', { declaration: false, rootName: ' ' }).text).toBe(
      '<root>\n  <a>1</a>\n</root>\n',
    );
  });

  it('writes empty values as empty elements', () => {
    expect(
      write('{"r":{"a":"","b":{},"c":[],"d":{"@x":"1"}}}', { declaration: false, indent: 'minify' })
        .text,
    ).toBe('<r><a></a><b/><c/><d x="1"/></r>');
  });

  it('escapes texts and attributes, writes hidden characters as references (spec § 5)', () => {
    expect(
      write('{"r":{"@q":"a\\"b<c>\\t\\n","#text":"x & y < z ]]> \\u202e\\r"}}', {
        declaration: false,
        indent: 'minify',
      }).text,
    ).toBe('<r q="a&quot;b&lt;c&gt;&#9;&#10;">x &amp; y &lt; z ]]&gt; &#x202E;&#13;</r>');
  });

  it('refuses a character XML 1.0 forbids, naming the path (E9)', () => {
    expect(failure(() => write('{"a":{"b":"bell\\u0007"}}')).details).toEqual({
      path: 'a.b',
      unrepresentable: 'xml-character',
      character: 'U+0007',
    });
  });

  it('makes invalid names valid, and says so', () => {
    const result = write('{"r":{"1a":1,"a b":2,"":3,"<x>":4,"@":5,"@ x":6,"#text":{"k":1}}}', {
      declaration: false,
      indent: 'minify',
    });
    expect(result.text).toBe(
      '<r _x="6"><_1a>1</_1a><a_b>2</a_b><_>3</_><_x_>4</_x_><_>5</_><_text><k>1</k></_text></r>',
    );
    expect(result.losses).toEqual([
      {
        kind: 'xml-name-sanitized',
        count: 7,
        items: [' x', '1a', 'a b', '', '<x>', '@', '#text'],
        where: ['_x', '_1a', 'a_b', '_', '_x_', '_', '_text'],
      },
    ]);
  });

  it('stops at the output limit', () => {
    const writer = new XmlWriter({ ...DATA_LIMITS, maxOutputBytes: 20 });
    expect(
      failure(() => writer.write(json('{"a":"' + 'x'.repeat(30) + '"}'), DEFAULT_WRITE_OPTIONS.xml))
        .code,
    ).toBe('output-too-large');
  });

  it('writes what the validator accepts and the reader reads back', () => {
    const source =
      '{"tools":{"@site":"https://lyamml.fr","tool":[{"@family":"data","name":"données"},{"@family":"pdf","name":"a < b & c"}]}}';
    const text = write(source).text;
    // eslint-disable-next-line @typescript-eslint/no-deprecated -- the validator the reader uses
    expect(XMLValidator.validate(text)).toBe(true);
    expect(printJson(read(text).tree)).toBe(printJson(json(source)));
  });
});

describe('XML helpers', () => {
  it('xmlName and isXmlName', () => {
    expect(xmlName('ns:item')).toBe('ns:item');
    expect(xmlName('-a')).toBe('_-a');
    expect(isXmlName('élément')).toBe(true);
    expect(isXmlName('1a')).toBe(false);
  });

  it('scanXml counts elements and skips quoted >', () => {
    expect(scanXml('<a x=">"><b/><!-- <c> --><![CDATA[<d>]]></a>', DATA_LIMITS)).toMatchObject({
      elements: 2,
      doctype: false,
    });
    expect(scanXml('\u{feff}<!-- c --><!DOCTYPE a>\n<a/>', DATA_LIMITS).text).toBe(
      '\u{feff}<!-- c -->            \n<a/>',
    );
  });
});

describe('XML, review fixes', () => {
  const writeResult = (text: string) =>
    new XmlWriter().write(json(text), {
      ...DEFAULT_WRITE_OPTIONS.xml,
      declaration: false,
      indent: 'minify',
    });

  it('joins text and CDATA without adding spaces, trimming only the ends', () => {
    expect(toJson('<a>x<![CDATA[ y ]]>z</a>')).toBe('{"a":"x y z"}');
    expect(toJson('<a><![CDATA[a]]]]><![CDATA[>b]]></a>')).toBe('{"a":"a]]>b"}');
    expect(toJson('<a>x<!-- c -->y<?pi?>z</a>')).toBe('{"a":"xyz"}');
    expect(toJson('<a>  x  <![CDATA[ y ]]></a>')).toBe('{"a":"x   y "}');
    expect(toJson('<a>\n  <b>1</b>\n  t<![CDATA[u]]>\n</a>')).toBe('{"a":{"b":"1","#text":"tu"}}');
  });

  it('reads a declaration after blank lines', () => {
    expect(toJson('\n\n  <?xml version="1.0"?>\n<a>1</a>')).toBe('{"a":"1"}');
  });

  it('refuses text after the root element, with its place', () => {
    expect(failure(() => read('<a/>\njunk')).details).toEqual({
      reason: 'xml-structure',
      position: { line: 2, column: 1 },
    });
    expect(toJson('<a/>\n  <!-- end -->\n')).toBe('{"a":null}');
  });

  it('writes only the name characters of XML 1.0', () => {
    expect(xmlName('m²')).toBe('m_');
    expect(xmlName('µs')).toBe('_s');
    expect(xmlName('ªb')).toBe('_b');
    expect(xmlName('a\u{200d}b')).toBe('a_b');
    expect(xmlName('été-1.x·y')).toBe('été-1.x·y');
    expect(xmlName('\u{2070}a')).toBe('\u{2070}a');
    expect(writeResult('{"r":{"m²":1}}').losses).toEqual([
      { kind: 'xml-name-sanitized', count: 1, items: ['m²'], where: ['m_'] },
    ]);
  });

  it('never writes the same attribute twice', () => {
    const result = writeResult('{"r":{"@a b":1,"@a_b":2,"@a?b":3}}');
    expect(result.text).toBe('<r a_b="1" a_b_2="2" a_b_3="3"/>');
    // eslint-disable-next-line @typescript-eslint/no-deprecated -- the validator the reader uses
    expect(XMLValidator.validate(result.text)).toBe(true);
    expect(result.losses).toContainEqual({
      kind: 'duplicate-key',
      count: 2,
      items: ['a_b'],
      where: ['a_b_2', 'a_b_3'],
    });
  });

  it('reports nested lists and empty values', () => {
    const result = writeResult('{"r":{"m":[[1,2]],"e":[],"o":{},"n":null,"s":"","z":0}}');
    expect(result.text).toBe(
      '<r><m><item>1</item><item>2</item></m><e/><o/><n/><s></s><z>0</z></r>',
    );
    expect(result.losses).toEqual([
      { kind: 'xml-array-item', count: 1, where: ['r.m[0]'] },
      { kind: 'xml-empty-value', count: 4, where: ['r.e', 'r.o', 'r.n', 'r.s'] },
    ]);
  });
});
