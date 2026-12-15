import { Color } from './Color';

function colour(text: string): Color {
  const color = Color.parse(text);
  if (color === undefined) throw new Error(`not a colour: ${text}`);
  return color;
}

function hex(text: string): string {
  return colour(text).toHex();
}

describe('Color.parse', () => {
  it('reads hex colours of 3, 4, 6 and 8 digits, with or without the #', () => {
    expect(hex('#fff')).toBe('#ffffff');
    expect(hex('#1A2B3C')).toBe('#1a2b3c');
    expect(hex('1a2b3c')).toBe('#1a2b3c');
    expect(hex('#f008')).toBe('#ff000088');
    expect(hex('#11223344')).toBe('#11223344');
  });

  it('reads rgb() in the comma and space syntaxes, with numbers and percentages', () => {
    expect(hex('rgb(255, 0, 128)')).toBe('#ff0080');
    expect(hex('rgb(255 0 128)')).toBe('#ff0080');
    expect(hex('RGB(100%, 0%, 50%)')).toBe('#ff0080');
    expect(hex('rgba(0, 0, 0, 0.5)')).toBe('#00000080');
    expect(hex('rgb(0 0 0 / 50%)')).toBe('#00000080');
    expect(hex('rgb(300, -5, 0)')).toBe('#ff0000');
  });

  it('reads hsl() with its angle units, and its alpha', () => {
    expect(hex('hsl(0, 100%, 50%)')).toBe('#ff0000');
    expect(hex('hsl(120deg 100% 25%)')).toBe('#008000');
    expect(hex('hsl(0.5turn, 100%, 50%)')).toBe('#00ffff');
    expect(hex('hsl(-120, 100%, 50%)')).toBe('#0000ff');
    expect(hex('hsla(240, 100%, 50%, 0.2)')).toBe('#0000ff33');
    expect(hex('hsl(210 50% 40% / 1)')).toBe('#336699');
  });

  it('reads CSS colour names in any case, and transparent', () => {
    expect(hex('rebeccapurple')).toBe('#663399');
    expect(hex('  Tomato ')).toBe('#ff6347');
    expect(hex('transparent')).toBe('#00000000');
    expect(hex('grey')).toBe(hex('gray'));
  });

  it.each([
    '',
    '#ff',
    '#fffff',
    '#ggg',
    'rgb(1, 2)',
    'rgb(1, 2, 3, 4, 5)',
    'hsl(red, 1, 2)',
    'blurple',
  ])('refuses %j', (text) => {
    expect(Color.parse(text)).toBeUndefined();
  });
});

describe('Color output', () => {
  const color = colour('#336699');

  it('writes CSS rgb() and hsl() strings', () => {
    expect(color.toRgb()).toBe('rgb(51, 102, 153)');
    expect(color.toHsl()).toBe('hsl(210, 50%, 40%)');
    expect(colour('#33669980').toRgb()).toBe('rgb(51 102 153 / 50%)');
    expect(colour('#33669980').toHsl()).toBe('hsl(210 50% 40% / 50%)');
  });

  it('keeps alpha out of the opaque hex a native picker needs', () => {
    expect(colour('#33669980').toHex6()).toBe('#336699');
  });
});

describe('Color alpha', () => {
  it('blends a translucent colour over a background', () => {
    const half = colour('#00000080');
    expect(half.over(colour('#ffffff')).toHex()).toBe('#7f7f7f');
    expect(colour('#ff0000').over(colour('#00ff00')).toHex()).toBe('#ff0000');
    expect(half.isOpaque).toBe(false);
  });
});

describe('Color.parse angles', () => {
  it('reads hues in radians and gradians as well', () => {
    expect(hex('hsl(3.14159rad, 100%, 50%)')).toBe('#00ffff');
    expect(hex('hsl(200grad 100% 50%)')).toBe('#00ffff');
  });
});
