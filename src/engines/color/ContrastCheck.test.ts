import { Color } from './Color';
import { ContrastCheck, type Suggestion } from './ContrastCheck';
import { toOklch } from './Oklch';

function colour(text: string): Color {
  const color = Color.parse(text);
  if (color === undefined) throw new Error(`not a colour: ${text}`);
  return color;
}

function check(text: string, background: string): ContrastCheck {
  return new ContrastCheck(colour(text), colour(background));
}

describe('ContrastCheck ratio', () => {
  it('is 21 for black on white and 1 for a colour on itself, whichever way round', () => {
    expect(check('#000', '#fff').ratio).toBeCloseTo(21, 10);
    expect(check('#fff', '#000').ratio).toBeCloseTo(21, 10);
    expect(check('#6b8e23', '#6b8e23').ratio).toBe(1);
  });

  it('matches the values WebAIM gives', () => {
    expect(check('#777', '#fff').ratio).toBeCloseTo(4.48, 2);
    expect(check('#767676', '#fff').ratio).toBeCloseTo(4.54, 2);
    expect(check('#0000ff', '#fff').ratio).toBeCloseTo(8.59, 2);
    expect(check('#ff0000', '#fff').ratio).toBeCloseTo(4.0, 2);
  });

  it('is never rounded up to a threshold it does not reach', () => {
    // 4.4778 is shown cut, as 4.47: a ratio under a threshold never reads as the threshold.
    expect(check('#777', '#fff').shownRatio).toBe(4.47);
    expect(check('#000', '#fff').shownRatio).toBe(21);
    const near = check('#757575', '#fff');
    expect(near.ratio).toBeGreaterThan(4.5);
    expect(near.verdicts.find((v) => v.id === 'aa-normal')?.passes).toBe(true);
  });
});

describe('ContrastCheck verdicts', () => {
  it('judges normal text, large text and components against the WCAG thresholds', () => {
    const grey = check('#777', '#fff'); // 4.48
    const byId = Object.fromEntries(grey.verdicts.map((v) => [v.id, v]));
    expect(grey.verdicts.map((v) => v.id)).toEqual([
      'aa-normal',
      'aa-large',
      'aaa-normal',
      'aaa-large',
      'ui',
    ]);
    expect(byId['aa-normal']).toMatchObject({ required: 4.5, passes: false });
    expect(byId['aa-large']).toMatchObject({ required: 3, passes: true });
    expect(byId['aaa-normal']).toMatchObject({ required: 7, passes: false });
    expect(byId['aaa-large']).toMatchObject({ required: 4.5, passes: false });
    expect(byId['ui']).toMatchObject({ required: 3, passes: true });
  });

  it('passes everything for black on white', () => {
    expect(check('#000', '#fff').verdicts.every((v) => v.passes)).toBe(true);
  });
});

describe('ContrastCheck with alpha', () => {
  it('blends a translucent text over its background before measuring', () => {
    const half = check('#00000080', '#fff');
    expect(half.text.toHex()).toBe('#7f7f7f');
    expect(half.ratio).toBeCloseTo(check('#7f7f7f', '#fff').ratio, 10);
    expect(half.isBlended).toBe(true);
    expect(check('#000', '#fff').isBlended).toBe(false);
  });

  it('blends a translucent background over a white page, then the text over that', () => {
    const result = check('#000000', '#00000080');
    expect(result.background.toHex()).toBe('#7f7f7f');
    expect(result.isBlended).toBe(true);
    expect(result.ratio).toBeCloseTo(check('#000', '#7f7f7f').ratio, 10);
  });
});

describe('ContrastCheck APCA', () => {
  it('gives the Lc of the published APCA-W3 algorithm, positive for dark on light', () => {
    expect(check('#888', '#fff').apca).toBeCloseTo(63.06, 1);
    expect(check('#fff', '#888').apca).toBeCloseTo(-68.54, 1);
    expect(check('#000', '#fff').apca).toBeCloseTo(106.04, 1);
    expect(check('#fff', '#000').apca).toBeCloseTo(-107.88, 1);
  });

  it('is 0 when the two colours are the same', () => {
    expect(check('#abc', '#abc').apca).toBe(0);
  });
});

function found(suggestion: Suggestion): Color {
  if (suggestion.status !== 'found') throw new Error(suggestion.status);
  return suggestion.color;
}

describe('ContrastCheck suggestions', () => {
  it('says "met" when the pair already reaches the level', () => {
    expect(check('#000', '#fff').suggest('text', 'aaa')).toEqual({ status: 'met' });
    expect(check('#767676', '#fff').suggest('background', 'aa')).toEqual({ status: 'met' });
  });

  it('darkens the text just enough to reach AA, keeping its hue', () => {
    const pair = check('#e05555', '#ffffff');
    const better = found(pair.suggest('text', 'aa'));
    const after = new ContrastCheck(better, colour('#ffffff'));
    expect(after.ratio).toBeGreaterThanOrEqual(4.5);
    expect(after.ratio).toBeLessThan(4.6);
    expect(Math.abs(toOklch(better).h - toOklch(colour('#e05555')).h)).toBeLessThan(6);
    expect(toOklch(better).l).toBeLessThan(toOklch(colour('#e05555')).l);
  });

  it('asks for more to reach AAA than AA', () => {
    const pair = check('#999', '#fff');
    const aa = new ContrastCheck(found(pair.suggest('text', 'aa')), colour('#fff'));
    const aaa = new ContrastCheck(found(pair.suggest('text', 'aaa')), colour('#fff'));
    expect(aa.ratio).toBeGreaterThanOrEqual(4.5);
    expect(aaa.ratio).toBeGreaterThanOrEqual(7);
    expect(aaa.ratio).toBeGreaterThan(aa.ratio);
  });

  it('lightens a dark text on a dark background', () => {
    const pair = check('#445566', '#112233');
    const better = found(pair.suggest('text', 'aa'));
    expect(new ContrastCheck(better, colour('#112233')).ratio).toBeGreaterThanOrEqual(4.5);
    expect(toOklch(better).l).toBeGreaterThan(toOklch(colour('#445566')).l);
  });

  it('adjusts the background instead, and reports the new ratio', () => {
    const pair = check('#ffffff', '#777777');
    const suggestion = pair.suggest('background', 'aa');
    const better = found(suggestion);
    expect(new ContrastCheck(colour('#fff'), better).ratio).toBeGreaterThanOrEqual(4.5);
    expect(suggestion.status === 'found' && suggestion.shownRatio).toBeGreaterThanOrEqual(4.5);
  });

  it('finds nothing when no lightness can reach the level', () => {
    // A mid grey background: no text colour reaches 7 on it, in either direction.
    expect(check('#888', '#777').suggest('text', 'aaa')).toEqual({ status: 'none' });
  });

  it('keeps the alpha of what it adjusts, and may then find nothing', () => {
    const faint = check('#33333399', '#fff');
    expect(found(faint.suggest('text', 'aa')).alpha).toBeCloseTo(0.6, 2);
    expect(check('#00000010', '#fff').suggest('text', 'aa')).toEqual({ status: 'none' });
  });
});

describe('ContrastCheck APCA, below what can be seen', () => {
  it('reads 0 for colours too close to tell apart, in both polarities', () => {
    expect(check('#fafafa', '#fff').apca).toBe(0);
    expect(check('#050505', '#000').apca).toBe(0);
  });
});
