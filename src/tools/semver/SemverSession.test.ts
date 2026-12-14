import { SemverSession } from './SemverSession';

describe('SemverSession, comparing', () => {
  it('sorts the pasted versions and sets the wrong ones aside', () => {
    const session = new SemverSession('compare');
    session.setList('1.10.0 1.2.0 nope 1.0.0-rc.1');
    const { compare } = session.getState();
    expect(compare.sorted.map((entry) => entry.text)).toEqual(['1.0.0-rc.1', '1.2.0', '1.10.0']);
    expect(compare.invalid.map((entry) => entry.text)).toEqual(['nope']);
    expect(compare.highest?.text).toBe('1.10.0');
  });

  it('sorts the other way on demand', () => {
    const session = new SemverSession('compare');
    session.setList('1.0.0 2.0.0');
    session.setDirection('desc');
    expect(session.getState().compare.sorted.map((entry) => entry.text)).toEqual([
      '2.0.0',
      '1.0.0',
    ]);
  });

  it('shows nothing for an empty list', () => {
    const session = new SemverSession('compare');
    expect(session.getState().compare.total).toBe(0);
  });
});

describe('SemverSession, reading one version', () => {
  it('waits for a version', () => {
    expect(new SemverSession('parse').getState().parse.status).toBe('idle');
  });

  it('reads a version and computes the next ones', () => {
    const session = new SemverSession('parse');
    session.setVersion('1.2.3-beta.1+sha.5');
    const { parse } = session.getState();
    if (parse.status !== 'valid') throw new Error(parse.status);
    expect(parse.version.prerelease).toEqual(['beta', '1']);
    expect(parse.bumps.map((bump) => [bump.kind, bump.result])).toEqual([
      ['major', '2.0.0'],
      ['minor', '1.3.0'],
      ['patch', '1.2.3'],
      ['prerelease', '1.2.3-beta.2'],
    ]);
  });

  it('names the pre-release the next one starts with', () => {
    const session = new SemverSession('parse');
    session.setVersion('1.2.3');
    session.setPreid('rc');
    const { parse } = session.getState();
    if (parse.status !== 'valid') throw new Error(parse.status);
    expect(parse.bumps.at(-1)?.result).toBe('1.2.4-rc.0');
    expect(parse.preidValid).toBe(true);
    session.setPreid('01');
    const wrong = session.getState().parse;
    if (wrong.status !== 'valid') throw new Error(wrong.status);
    expect(wrong.preidValid).toBe(false);
    expect(wrong.bumps.at(-1)?.result).toBe('1.2.4-0');
  });

  it('explains why a text is not a version, and suggests the fix for a leading v', () => {
    const session = new SemverSession('parse');
    session.setVersion('v1.2.3');
    const { parse } = session.getState();
    if (parse.status !== 'invalid') throw new Error(parse.status);
    expect(parse.problem.code).toBe('leading-v');
    expect(parse.suggestion).toBe('1.2.3');
    session.setVersion('1.2');
    const other = session.getState().parse;
    expect(other.status === 'invalid' && other.suggestion).toBeUndefined();
  });

  it('trims the spaces around a pasted version', () => {
    const session = new SemverSession('parse');
    session.setVersion('  1.2.3\n');
    expect(session.getState().parse.status).toBe('valid');
  });
});

describe('SemverSession, checking a range', () => {
  it('waits for a range', () => {
    expect(new SemverSession('range').getState().range.status).toBe('idle');
  });

  it('checks the pasted versions against the range, with the highest one', () => {
    const session = new SemverSession('range');
    session.setRangeText('^1.2.3');
    session.setCandidates('1.2.2 1.2.3 1.9.0 2.0.0 1.10.0-beta.1');
    const { range } = session.getState();
    if (range.status !== 'ok') throw new Error(range.status);
    expect(range.range.toString()).toBe('>=1.2.3 <2.0.0');
    expect(range.check?.max?.text).toBe('1.9.0');
    expect(range.check?.count).toBe(2);
    session.setIncludePrerelease(true);
    const included = session.getState().range;
    expect(included.status === 'ok' && included.check?.max?.text).toBe('1.10.0-beta.1');
  });

  it('has no check without versions', () => {
    const session = new SemverSession('range');
    session.setRangeText('^1.2.3');
    const { range } = session.getState();
    expect(range.status === 'ok' && range.check).toBeUndefined();
  });

  it('says which term of a wrong range is wrong', () => {
    const session = new SemverSession('range');
    session.setRangeText('^1.2.3 || nope');
    const { range } = session.getState();
    expect(range.status === 'invalid' && range.problem.term).toBe('nope');
  });
});

describe('SemverSession, the page', () => {
  it('keeps what was typed in each mode when the mode changes', () => {
    const session = new SemverSession('compare');
    session.setList('1.0.0');
    session.setMode('range');
    session.setRangeText('^1.0.0');
    session.setMode('compare');
    expect(session.getState().list).toBe('1.0.0');
    expect(session.getState().rangeText).toBe('^1.0.0');
  });

  it('empties the inputs of the current mode only', () => {
    const session = new SemverSession('range');
    session.setRangeText('^1.0.0');
    session.setCandidates('1.0.0');
    session.setList('2.0.0');
    session.clear();
    expect(session.getState().rangeText).toBe('');
    expect(session.getState().candidates).toBe('');
    expect(session.getState().list).toBe('2.0.0');
  });

  it('loads an example for the current mode', () => {
    const session = new SemverSession('compare');
    session.loadExample();
    expect(session.getState().compare.sorted.length).toBeGreaterThan(3);
    session.setMode('range');
    session.loadExample();
    expect(session.getState().range.status).toBe('ok');
    session.setMode('parse');
    session.loadExample();
    expect(session.getState().parse.status).toBe('valid');
  });

  it('tells its listeners when something changes', () => {
    const session = new SemverSession('compare');
    const listener = vi.fn();
    const stop = session.subscribe(listener);
    session.setList('1.0.0');
    expect(listener).toHaveBeenCalledTimes(1);
    stop();
    session.setList('2.0.0');
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
