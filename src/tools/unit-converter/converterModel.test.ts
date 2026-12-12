import { describe, expect, it } from 'vitest';

import { NumberDisplay } from '../../engines/units/NumberDisplay';
import { presetState, UNIT_ALIASES } from './aliases';
import { chooseUnit, showsReading, stateFor, swap, typed, viewOf } from './converterModel';

const fr = new NumberDisplay('fr');

describe('converterModel', () => {
  it('opens on the example of the category, already converted (nominal)', () => {
    const view = viewOf(stateFor('length'), fr);
    expect(view.fromText).toBe('1');
    expect(view.toText).toBe('1,609344');
    const centimetres = view.rows.find((row) => row.unit.id === 'cm')?.value;
    expect(centimetres?.kind === 'value' && fr.display(centimetres.value)).toEqual({
      kind: 'plain',
      text: '160\u202f934,4',
    });
  });

  it('works « De » out from « Vers » when « Vers » is typed (A1)', () => {
    const view = viewOf(typed(stateFor('length'), 'to', '3,218688'), fr);
    expect(view.fromText).toBe('2');
    expect(view.toText).toBe('3,218688');
    expect(view.fromValue).toBeCloseTo(2, 12);
  });

  it('swaps the units when « De » takes the unit of « Vers » (A2)', () => {
    const state = chooseUnit(stateFor('length'), 'from', 'km');
    expect([state.from, state.to]).toEqual(['km', 'mi']);
    expect(chooseUnit(stateFor('length'), 'to', 'cm').to).toBe('cm');
    expect(chooseUnit(stateFor('length'), 'to', 'mi')).toMatchObject({ from: 'km', to: 'mi' });
  });

  it('swaps the units and keeps the number of « De » (A3)', () => {
    const state = swap(stateFor('data'), fr);
    expect(state).toMatchObject({ from: 'gib', to: 'gb', edited: 'from', text: '500' });
    const fromTyped = swap(typed(stateFor('length'), 'to', '3,218688'), fr);
    expect(fromTyped).toMatchObject({ from: 'km', to: 'mi', text: '2' });
  });

  it('leaves both fields and the list empty when nothing is typed (A9)', () => {
    const view = viewOf(typed(stateFor('length'), 'from', ''), fr);
    expect(view.toText).toBe('');
    expect(view.error).toBeUndefined();
    expect(view.rows.every((row) => row.value.kind === 'none')).toBe(true);
  });

  it('marks a text that is not a number, with no partial result (E1)', () => {
    const view = viewOf(typed(stateFor('length'), 'from', '12,,5'), fr);
    expect(view.error).toEqual({ side: 'from', kind: 'not-a-number' });
    expect(view.toText).toBe('');
    expect(view.rows.every((row) => row.value.kind === 'none')).toBe(true);
  });

  it('refuses a temperature below the absolute zero (E3)', () => {
    const view = viewOf(typed(stateFor('temperature'), 'from', '-500'), fr);
    expect(view.error).toEqual({ side: 'from', kind: 'below-absolute-zero', value: -500 });
    expect(view.toValue).toBeUndefined();
  });

  it('says a result is too large, and still shows the units it fits in (E4)', () => {
    const state = {
      category: 'length',
      from: 'km',
      to: 'nm',
      edited: 'from',
      text: '1e300',
    } as const;
    const view = viewOf(state, fr);
    // On the field the result goes to; the text typed stays as it is (E4).
    expect(view.error).toMatchObject({ side: 'to', kind: 'too-large' });
    expect(view.fromText).toBe('1e300');
    expect(view.rows.find((row) => row.unit.id === 'nm')?.value).toEqual({
      kind: 'error',
      error: 'too-large',
    });
    expect(view.rows.find((row) => row.unit.id === 'mi')?.value.kind).toBe('value');
  });

  it('says a result is too small to show on its line (E5)', () => {
    const state = {
      category: 'length',
      from: 'nm',
      to: 'm',
      edited: 'from',
      text: '1e-315',
    } as const;
    const view = viewOf(state, fr);
    expect(view.rows.find((row) => row.unit.id === 'km')?.value).toEqual({
      kind: 'error',
      error: 'too-small',
    });
  });

  it('puts a result too small for « De » on « De » when « Vers » is typed (E5)', () => {
    const state = {
      category: 'length',
      from: 'km',
      to: 'nm',
      edited: 'to',
      text: '1e-320',
    } as const;
    const view = viewOf(state, fr);
    expect(view.error).toMatchObject({ side: 'from', kind: 'too-small' });
    expect(view.toText).toBe('1e-320');
  });

  it('shows no error for a sign alone, while the number is being typed', () => {
    for (const text of ['-', '\u2212', '+', ' - ']) {
      const view = viewOf(typed(stateFor('length'), 'from', text), fr);
      expect(view.error).toBeUndefined();
      expect(view.toText).toBe('');
    }
  });

  it('keeps a text that is not a number, typed in « Vers », through ⇄ (A3)', () => {
    const state = swap(typed(stateFor('length'), 'to', 'abc'), fr);
    expect(state).toMatchObject({ from: 'km', to: 'mi', edited: 'from', text: 'abc' });
  });

  it('refuses a fuel economy that is not above 0 (E6)', () => {
    const view = viewOf(typed(stateFor('fuel'), 'from', '0'), fr);
    expect(view.error).toMatchObject({ kind: 'not-positive' });
  });

  it('gives the rows no value when « Vers » cannot be read back into « De »', () => {
    const view = viewOf(typed(stateFor('fuel'), 'to', '-3'), fr);
    expect(view.error).toMatchObject({ side: 'to', kind: 'not-positive' });
    expect(view.rows.every((row) => row.value.kind === 'none')).toBe(true);
  });

  it('shows the value read when the number is grouped, doubtful or written the other way', () => {
    const notation = (text: string) => viewOf(typed(stateFor('length'), 'from', text), fr).notation;
    expect(showsReading(notation('1 234,5'), ',')).toBe(true);
    expect(showsReading(notation('1,234'), ',')).toBe(true);
    expect(showsReading(notation('1.5'), ',')).toBe(true);
    expect(showsReading(notation('1,5'), ',')).toBe(false);
    expect(showsReading(notation('12'), ',')).toBe(false);
    expect(showsReading(undefined, ',')).toBe(false);
  });

  it('opens each alias on its own category, pair and value', () => {
    for (const alias of UNIT_ALIASES) {
      const [category, from, to, value] = alias.preset.split(':');
      expect(presetState(alias.preset)).toEqual({
        category,
        from,
        to,
        edited: 'from',
        text: value,
      });
    }
  });

  it('names every category page « … converter » in English, like the other tools', () => {
    for (const alias of UNIT_ALIASES.slice(1)) {
      expect(alias.title.en).toMatch(/ converter$/);
      expect(alias.title.fr).toMatch(/^Convertir /);
    }
  });

  it('falls back to the example when a preset is unknown', () => {
    expect(presetState(undefined)).toEqual(stateFor('length'));
    expect(presetState('money:eur:usd:1')).toEqual(stateFor('length'));
    expect(presetState('mass:lb:lb:1')).toEqual(stateFor('mass'));
    expect(presetState('mass:lb:zz:1')).toEqual(stateFor('mass'));
    expect(presetState('mass:lb:kg:')).toEqual(stateFor('mass'));
  });

  it('refuses a state whose unit is not in its category', () => {
    expect(() => viewOf({ ...stateFor('length'), from: 'kg' }, fr)).toThrow(RangeError);
  });
});
