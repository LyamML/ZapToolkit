import { SvgSignature } from './SvgSignature';
import { timeLimit } from '../../test-timing';

const encode = (text: string): Uint8Array => new TextEncoder().encode(text);

describe('SvgSignature.looksLikeSvg', () => {
  it.each([
    ['a bare root', '<svg xmlns="http://www.w3.org/2000/svg"></svg>'],
    ['an XML prolog', '<?xml version="1.0"?>\n<svg></svg>'],
    ['a byte order mark and spaces', '\ufeff  \n<svg/>'],
    ['a comment first', '<!-- drawn by hand --><svg></svg>'],
    ['a DOCTYPE, refused later but still an SVG', '<!DOCTYPE svg><svg></svg>'],
  ])('recognises an SVG with %s', (_, text) => {
    expect(SvgSignature.looksLikeSvg(encode(text))).toBe(true);
  });

  it.each([
    ['an HTML page', '<!doctype html><html><svg></svg></html>'],
    ['plain text', 'svg drawing'],
    ['a PNG', '\u0089PNG'],
    ['an empty file', ''],
  ])('does not take %s for an SVG', (_, text) => {
    expect(SvgSignature.looksLikeSvg(encode(text))).toBe(false);
  });
});

describe('SvgSignature.read', () => {
  it('reads the declared width and height, in pixels or without unit', () => {
    expect(SvgSignature.read('<svg width="640px" height="480" stroke-width="3"></svg>')).toEqual({
      size: { width: 640, height: 480 },
    });
  });

  it('takes the other side from the viewBox when only one is given', () => {
    expect(SvgSignature.read('<svg width="300" viewBox="0 0 100 50"/>')).toEqual({
      size: { width: 300, height: 150 },
    });
    expect(SvgSignature.read("<svg height='100' viewBox='0,0,100,50'/>")).toEqual({
      size: { width: 200, height: 100 },
    });
  });

  it('draws 1 024 px wide when no size is declared, with the viewBox proportions', () => {
    expect(SvgSignature.read('<svg viewBox="0 0 200 100"></svg>')).toEqual({
      size: { width: 1024, height: 512 },
    });
    expect(SvgSignature.read('<svg width="50%" height="2em"></svg>')).toEqual({
      size: { width: 1024, height: 1024 },
    });
  });

  it.each([
    ['no svg root', '<html></html>'],
    ['a DOCTYPE (internal entities)', '<!DOCTYPE svg [<!ENTITY a "aaaa">]><svg></svg>'],
    ['an entity declared further down', '<svg><!ENTITY lol "lol"></svg>'],
    ['a root that never closes', '<svg width="10"'],
    ['a root named otherwise', '<svgx></svgx>'],
  ])('refuses %s (E7)', (_, text) => {
    expect(SvgSignature.read(text)).toBeUndefined();
  });

  it('ignores a viewBox it cannot read', () => {
    expect(SvgSignature.read('<svg width="10" viewBox="nope"></svg>')).toEqual({
      size: { width: 1024, height: 1024 },
    });
  });
});

describe('SvgSignature.declaredSize', () => {
  it('reads width and height, or the viewBox, or nothing', () => {
    expect(SvgSignature.declaredSize('<svg width="300" viewBox="0 0 100 50"/>')).toEqual({
      width: 300,
      height: 150,
    });
    expect(SvgSignature.declaredSize('<svg viewBox="0,0,24,12.4"/>')).toEqual({
      width: 24,
      height: 12,
    });
    expect(SvgSignature.declaredSize('<svg viewBox="0 0 nope"/>')).toBeUndefined();
    expect(SvgSignature.declaredSize('<svg/>')).toBeUndefined();
    expect(SvgSignature.declaredSize('<p>not an svg</p>')).toBeUndefined();
  });
});

describe('SvgSignature units and long attributes', () => {
  it('converts absolute units to pixels and reads exponents', () => {
    expect(SvgSignature.read('<svg width="1in" height="2.54cm"/>')).toEqual({
      size: { width: 96, height: 96 },
    });
    expect(SvgSignature.read('<svg width="72pt" height="6pc"/>')).toEqual({
      size: { width: 96, height: 96 },
    });
    expect(SvgSignature.read('<svg width="25.4mm" height="1e2"/>')).toEqual({
      size: { width: 96, height: 100 },
    });
    expect(SvgSignature.declaredSize('<svg width=" 1.5e1px " height="2E1"/>')).toEqual({
      width: 15,
      height: 20,
    });
  });

  it('reads an attribute full of spaces in linear time (no ReDoS)', () => {
    const text = `<svg width="1${' '.repeat(60_000)}x" height="2">`;
    const started = performance.now();
    expect(SvgSignature.read(text)).toEqual({ size: { width: 1024, height: 1024 } });
    expect(SvgSignature.describe(text)).toEqual({
      size: { width: 1024, height: 1024 },
      declared: undefined,
    });
    expect(performance.now() - started).toBeLessThan(timeLimit(200));
  });

  it('describes the drawn and the declared size in one reading', () => {
    expect(SvgSignature.describe('<svg viewBox="0 0 200 100"/>')).toEqual({
      size: { width: 1024, height: 512 },
      declared: { width: 200, height: 100 },
    });
    expect(SvgSignature.describe('<p/>')).toBeUndefined();
  });
});
