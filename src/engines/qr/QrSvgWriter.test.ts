import { HexColor } from './HexColor';
import { QrLibEncoder } from './QrLibEncoder';
import { QrMatrix } from './QrMatrix';
import { QrStyle } from './QrStyle';
import { QrSvgWriter } from './QrSvgWriter';

const writer = new QrSvgWriter();
const LOGO = 'iVBORw0KGgo=';

/** A 21 × 21 symbol with only its top-left module dark, and one dark run on row 2. */
function tinyMatrix(): QrMatrix {
  const rows = Array.from({ length: 21 }, () => Array.from({ length: 21 }, () => false));
  (rows[0] as boolean[])[0] = true;
  (rows[2] as boolean[]).fill(true, 3, 6);
  return QrMatrix.fromRows(rows);
}

function parse(svg: string): Document {
  return new DOMParser().parseFromString(svg, 'image/svg+xml');
}

describe('QrSvgWriter', () => {
  it('draws the symbol and its margin in modules, background first', () => {
    const svg = parse(writer.write(tinyMatrix(), QrStyle.standard()));
    const root = svg.documentElement;

    expect(root.getAttribute('viewBox')).toBe('0 0 29 29');
    expect(root.querySelector('rect')?.getAttribute('fill')).toBe('#FFFFFF');
    expect(root.querySelector('path')?.getAttribute('fill')).toBe('#1C1A14');
  });

  it('groups each run of dark modules into one rectangle of the path', () => {
    const svg = parse(writer.write(tinyMatrix(), QrStyle.standard()));

    expect(svg.querySelector('path')?.getAttribute('d')).toBe('M4 4h1v1h-1zM7 6h3v1h-3z');
  });

  it('follows the margin of the style', () => {
    const svg = parse(writer.write(tinyMatrix(), QrStyle.standard().with({ marginModules: 0 })));

    expect(svg.documentElement.getAttribute('viewBox')).toBe('0 0 21 21');
    expect(svg.querySelector('path')?.getAttribute('d')).toMatch(/^M0 0h1/);
  });

  it('uses the colours of the style, and nothing else from the user', () => {
    const style = QrStyle.standard().with({
      foreground: HexColor.parse('#123456'),
      background: HexColor.parse('#fedcba'),
    });
    const svg = writer.write(tinyMatrix(), style);

    expect(svg).toContain('fill="#123456"');
    expect(svg).toContain('fill="#FEDCBA"');
    // Only numbers, path commands, the two colours and the SVG vocabulary.
    expect(svg.replace(/"[#0-9A-F .a-z-]*"/g, '""')).not.toMatch(/[^<>/=" a-zA-Z0-9:.-]/);
  });

  it('holds no script, no event attribute, no link to Zap and no metadata', () => {
    const encoded = new QrLibEncoder().encode('https://exemple.fr', 'M');
    const svg = writer.write(encoded, QrStyle.standard().with({ logoSize: 'large' }), LOGO);
    const document = parse(svg);
    const attributes = [...document.querySelectorAll('*')].flatMap((element) =>
      [...element.attributes].map((attribute) => attribute.name),
    );

    expect(document.querySelector('script, foreignObject, metadata, title, a')).toBeNull();
    expect(attributes.filter((name) => name.startsWith('on'))).toEqual([]);
    expect(svg).not.toMatch(/zap/i);
  });

  it('puts the redrawn logo on a background square in the middle', () => {
    const style = QrStyle.standard().with({ logoSize: 'medium' });
    const document = parse(writer.write(tinyMatrix(), style, LOGO));
    const image = document.querySelector('image');
    const plate = document.querySelectorAll('rect')[1];

    expect(image?.getAttribute('href')).toBe(`data:image/png;base64,${LOGO}`);
    expect(plate?.getAttribute('x')).toBe('12.4');
    expect(plate?.getAttribute('width')).toBe('4.2');
    expect(plate?.getAttribute('fill')).toBe('#FFFFFF');
  });

  it('leaves the logo out when the style has none', () => {
    expect(writer.write(tinyMatrix(), QrStyle.standard(), LOGO)).not.toContain('<image');
  });

  it('refuses logo data that is not base64', () => {
    const style = QrStyle.standard().with({ logoSize: 'small' });

    expect(() => writer.write(tinyMatrix(), style, '"><script>alert(1)</script>')).toThrow(
      RangeError,
    );
  });
});
