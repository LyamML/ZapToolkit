import { NumberBasesSession, type NumberBasesState } from './NumberBasesSession';

function session(preset: 'dec' | 'bin' | 'oct' | 'hex' | 'twos' = 'dec'): NumberBasesSession {
  return new NumberBasesSession(preset);
}

function shown(store: NumberBasesSession): NumberBasesState['texts'] {
  return store.getState().texts;
}

describe('NumberBasesSession', () => {
  it('starts empty, with the bit view on zero in 8 bits', () => {
    const state = session().getState();
    expect(state.value).toBeUndefined();
    expect(state.texts).toEqual({ dec: '', hex: '', bin: '', oct: '', custom: '' });
    expect(state.bitView).toMatchObject({ status: 'ready', width: 8 });
    expect(state.bitView.status === 'ready' && state.bitView.bits.join('')).toBe('00000000');
    expect(state.facts).toBeUndefined();
    expect(state.rows).toBeUndefined();
  });

  it('writes the number in every other field as one is typed in', () => {
    const store = session();
    store.type('dec', '255');
    expect(shown(store)).toEqual({
      dec: '255',
      hex: 'FF',
      bin: '11111111',
      oct: '377',
      custom: '73',
    });
    store.type('hex', 'dead_beef');
    expect(shown(store).dec).toBe('3735928559');
    expect(shown(store).hex).toBe('dead_beef');
    expect(store.getState().edited).toBe('hex');
  });

  it('writes the custom base from its own field, 36 to start with', () => {
    const store = session();
    store.type('custom', 'zz');
    expect(store.getState().customBase).toBe(36);
    expect(store.getState().value).toBe(1295n);
    expect(shown(store).dec).toBe('1295');
  });

  it('settles the text typed into the form every field has, on leaving the field', () => {
    const store = session();
    store.type('hex', '0xff');
    store.settle();
    expect(shown(store).hex).toBe('FF');
    expect(store.getState().edited).toBeUndefined();
  });

  it('keeps the last good number while a field holds an error, and says where it is', () => {
    const store = session();
    store.type('bin', '1010');
    store.type('bin', '10102');
    const state = store.getState();
    expect(state.error).toEqual({
      field: 'bin',
      error: { code: 'invalid-digit', char: '2', index: 4, base: 2 },
    });
    expect(state.texts.bin).toBe('10102');
    expect(state.texts.dec).toBe('10');
    expect(state.value).toBe(10n);
    store.type('bin', '1011');
    expect(store.getState().error).toBeUndefined();
    expect(shown(store).dec).toBe('11');
  });

  it('empties every field when the field is emptied', () => {
    const store = session();
    store.type('dec', '42');
    store.type('dec', '  ');
    expect(store.getState().value).toBeUndefined();
    expect(shown(store).hex).toBe('');
    expect(store.getState().error).toBeUndefined();
  });

  it('clears everything', () => {
    const store = session();
    store.type('dec', '-42');
    store.clear();
    expect(store.getState().value).toBeUndefined();
    expect(store.getState().error).toBeUndefined();
    expect(shown(store).dec).toBe('');
  });

  it('writes a negative number with a minus in every base', () => {
    const store = session();
    store.type('dec', '-255');
    expect(shown(store)).toMatchObject({ hex: '-FF', bin: '-11111111', oct: '-377' });
  });

  it('keeps the format asked: groups, prefix, lowercase, underscores', () => {
    const store = session();
    store.type('dec', '3735928559');
    store.setFormat({ grouping: 'bytes', prefix: true, uppercase: false });
    expect(shown(store)).toMatchObject({
      dec: '3 735 928 559',
      hex: '0xde ad be ef',
      bin: '0b11011110 10101101 10111110 11101111',
    });
    store.setFormat({ separator: 'underscore' });
    expect(shown(store).hex).toBe('0xde_ad_be_ef');
  });

  it('writes the format again except in a field that holds an error', () => {
    const store = session();
    store.type('dec', '255');
    store.type('bin', '12');
    store.setFormat({ prefix: true });
    expect(shown(store).bin).toBe('12');
    expect(shown(store).hex).toBe('0xFF');
  });

  it('changes the custom base, and writes the number in it', () => {
    const store = session();
    store.type('dec', '64');
    store.setCustomBase(3);
    expect(shown(store).custom).toBe('2101');
    store.setCustomBase(99);
    expect(store.getState().customBase).toBe(36);
    store.setCustomBase(1);
    expect(store.getState().customBase).toBe(2);
  });

  it('reads the custom field again in a new base', () => {
    const store = session();
    store.type('custom', '12');
    expect(store.getState().value).toBe(36n + 2n);
    store.setCustomBase(8);
    expect(store.getState().value).toBe(10n);
    store.setCustomBase(2);
    expect(store.getState().error?.error).toMatchObject({ code: 'invalid-digit', char: '2' });
  });

  describe('bit view', () => {
    it('shows the bits of the number, in the narrowest width at first', () => {
      const store = session();
      store.type('dec', '5');
      expect(store.getState().bitView).toEqual({
        status: 'ready',
        width: 8,
        signed: false,
        bits: [0, 0, 0, 0, 0, 1, 0, 1],
      });
    });

    it('grows the width when the number grows, and keeps it when it shrinks', () => {
      const store = session();
      store.type('dec', '300');
      expect(store.getState().width).toBe(16);
      store.type('dec', '5');
      expect(store.getState().width).toBe(16);
      store.type('dec', '70000');
      expect(store.getState().width).toBe(32);
      store.type('dec', '5000000000');
      expect(store.getState().width).toBe(64);
    });

    it('reads a negative number as signed, in two’s complement', () => {
      const store = session();
      store.type('dec', '-2');
      const view = store.getState().bitView;
      expect(view).toMatchObject({ status: 'ready', width: 8, signed: true });
      expect(view.status === 'ready' && view.bits.join('')).toBe('11111110');
    });

    it('says when the number is too big for 64 bits', () => {
      const store = session();
      store.type('dec', '18446744073709551616');
      expect(store.getState().bitView).toEqual({ status: 'too-big', needed: 65 });
    });

    it('says a number that is too big for signed 64 bits, and reads it unsigned on request', () => {
      const store = session();
      store.type('dec', '-1');
      store.type('dec', '18446744073709551615');
      expect(store.getState().bitView.status).toBe('too-big');
      store.setSigned(false);
      expect(store.getState().bitView).toMatchObject({ status: 'ready', width: 64 });
      expect(store.getState().value).toBe(18446744073709551615n);
    });

    it('flips a bit: the number changes in every field', () => {
      const store = session();
      store.toggleBit(0);
      expect(store.getState().value).toBe(1n);
      expect(shown(store).bin).toBe('1');
      store.toggleBit(7);
      expect(store.getState().value).toBe(129n);
      expect(shown(store).hex).toBe('81');
      store.toggleBit(0);
      store.toggleBit(7);
      expect(store.getState().value).toBe(0n);
    });

    it('flips a bit of a number typed, whatever it was', () => {
      const store = session();
      store.type('hex', 'ff');
      store.toggleBit(3);
      expect(store.getState().value).toBe(0xf7n);
      expect(store.getState().edited).toBeUndefined();
    });

    it('flips the sign bit of a signed number', () => {
      const store = session();
      store.type('dec', '-1');
      store.toggleBit(7);
      expect(store.getState().value).toBe(127n);
      store.toggleBit(7);
      expect(store.getState().value).toBe(-1n);
    });

    it('ignores a bit that is not there', () => {
      const store = session();
      store.type('dec', '5');
      store.toggleBit(8);
      expect(store.getState().value).toBe(5n);
    });

    it('changes the width when the number fits, and not when it does not', () => {
      const store = session();
      store.type('dec', '5');
      store.setWidth(32);
      expect(store.getState().width).toBe(32);
      store.type('dec', '300');
      store.setWidth(8);
      expect(store.getState().width).toBe(32);
    });

    it('reads the same bits as the other kind of number when the reading changes', () => {
      const store = session();
      store.type('dec', '255');
      store.setSigned(true);
      expect(store.getState().value).toBe(-1n);
      expect(store.getState().width).toBe(8);
      store.setSigned(false);
      expect(store.getState().value).toBe(255n);
    });

    it('keeps a number that fits whatever the reading', () => {
      const store = session();
      store.type('dec', '100');
      store.setSigned(true);
      expect(store.getState().value).toBe(100n);
    });

    it('reads 200 as -56 in 8 bits once signed: the bits stay, the reading changes', () => {
      const store = session();
      store.type('dec', '200');
      store.setSigned(true);
      expect(store.getState().value).toBe(-56n);
      expect(store.getState().width).toBe(8);
    });

    it('flips bits on zero before any number is typed', () => {
      const store = session();
      store.setSigned(true);
      store.toggleBit(7);
      expect(store.getState().value).toBe(-128n);
    });
  });

  describe('size and two’s complement', () => {
    it('tells the size of the number', () => {
      const store = session();
      store.type('dec', '255');
      expect(store.getState().facts).toEqual({ bits: 8, bytes: 1 });
      store.type('dec', '256');
      expect(store.getState().facts).toEqual({ bits: 9, bytes: 2 });
      store.type('dec', '0');
      expect(store.getState().facts).toEqual({ bits: 1, bytes: 1 });
      store.type('dec', '-1');
      expect(store.getState().facts).toEqual({ bits: 1, bytes: 1 });
    });

    it('gives the four rows of two’s complement for the number', () => {
      const store = session();
      store.type('dec', '-2');
      expect(store.getState().rows?.map(({ width, status }) => [width, status])).toEqual([
        [8, 'signed'],
        [16, 'signed'],
        [32, 'signed'],
        [64, 'signed'],
      ]);
    });
  });

  describe('presets', () => {
    it('puts the field of the address first', () => {
      expect(session('dec').getState().lead).toBe('dec');
      expect(session('bin').getState().lead).toBe('bin');
      expect(session('hex').getState().lead).toBe('hex');
      expect(session('oct').getState().lead).toBe('oct');
    });

    it('opens the two’s complement page on a negative number, read as signed', () => {
      const state = session('twos').getState();
      expect(state.value).toBe(-42n);
      expect(state.bitView).toMatchObject({ status: 'ready', signed: true, width: 8 });
      expect(state.lead).toBe('dec');
    });

    it('changes the preset on the same page, and keeps a number already there', () => {
      const store = session('dec');
      store.type('dec', '7');
      store.applyPreset('twos');
      expect(store.getState().value).toBe(7n);
      store.applyPreset('bin');
      expect(store.getState().lead).toBe('bin');
    });

    it('does not move on a preset already applied', () => {
      const store = session('dec');
      const before = store.getState();
      store.applyPreset('dec');
      expect(store.getState()).toBe(before);
    });
  });

  it('tells its listeners of each change, until they leave', () => {
    const store = session();
    const listener = vi.fn();
    const stop = store.subscribe(listener);
    store.type('dec', '1');
    expect(listener).toHaveBeenCalled();
    const calls = listener.mock.calls.length;
    stop();
    store.type('dec', '2');
    expect(listener).toHaveBeenCalledTimes(calls);
  });
});
