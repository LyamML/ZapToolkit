import { ColorContrastSession } from './ColorContrastSession';

function session(text = '#000000', background = '#ffffff'): ColorContrastSession {
  return new ColorContrastSession({ text, background });
}

describe('ColorContrastSession', () => {
  it('opens on a pair that reaches AA but not AAA, with its suggestions', () => {
    const { check, suggestions } = new ColorContrastSession().getState();
    expect(check?.ratio).toBeGreaterThan(4.5);
    expect(check?.ratio).toBeLessThan(7);
    expect(suggestions?.text.aa.status).toBe('met');
    expect(suggestions?.text.aaa.status).toBe('found');
  });

  it('measures a pair as soon as both colours read, in any syntax', () => {
    const tool = session('', '#ffffff');
    expect(tool.getState().check).toBeUndefined();
    tool.setColor('text', 'rgb(0 0 0)');
    expect(tool.getState().check?.ratio).toBeCloseTo(21, 5);
    tool.setColor('background', 'hsl(0, 0%, 0%)');
    expect(tool.getState().check?.ratio).toBe(1);
  });

  it('keeps what was typed when it is not a colour, and measures nothing', () => {
    const tool = session();
    tool.setColor('text', '#12');
    const state = tool.getState();
    expect(state.text).toEqual({ input: '#12', color: undefined });
    expect(state.check).toBeUndefined();
    expect(state.suggestions).toBeUndefined();
    expect(state.background.color?.toHex()).toBe('#ffffff');
  });

  it('has nothing to suggest for a pair that reaches AAA', () => {
    expect(session().getState().suggestions).toBeUndefined();
  });

  it('swaps the two fields as typed', () => {
    const tool = session('Tomato', '#fff');
    tool.swap();
    const { text, background } = tool.getState();
    expect([text.input, background.input]).toEqual(['#fff', 'Tomato']);
    expect(text.color?.toHex()).toBe('#ffffff');
  });

  it('puts a suggested colour in place of the one typed, which then passes', () => {
    const tool = session('#999999', '#ffffff');
    const suggestion = tool.getState().suggestions?.text.aa;
    if (suggestion?.status !== 'found') throw new Error('no suggestion');
    tool.useColor('text', suggestion.color);
    expect(tool.getState().text.input).toBe(suggestion.color.toHex());
    expect(tool.getState().check?.verdicts[0]?.passes).toBe(true);
  });

  it('tells its listeners, until they leave', () => {
    const tool = session();
    const listener = vi.fn();
    const leave = tool.subscribe(listener);
    tool.setColor('text', '#333');
    expect(listener).toHaveBeenCalledTimes(1);
    leave();
    tool.setColor('text', '#444');
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
