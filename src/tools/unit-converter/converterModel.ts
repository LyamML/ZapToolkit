import type { NumberDisplay } from '../../engines/units/NumberDisplay';
import { NumberReader, type Notation } from '../../engines/units/NumberReader';
import type { Unit } from '../../engines/units/Unit';
import { UnitCatalog, type CategoryId, type UnitPair } from '../../engines/units/UnitCatalog';
import {
  UnitConverter,
  type ConversionError,
  type Formula,
} from '../../engines/units/UnitConverter';

export type Side = 'from' | 'to';

/**
 * What the page remembers: the category, the two units and the text of the field typed last,
 * which is the one that counts (spec A1). The other field is worked out from it.
 */
export interface ConverterState {
  readonly category: CategoryId;
  readonly from: string;
  readonly to: string;
  readonly edited: Side;
  readonly text: string;
}

/** Why there is no result, in the words of the spec (2.6). */
export type FieldError = 'not-a-number' | ConversionError;

export type RowValue =
  | { readonly kind: 'value'; readonly value: number }
  | { readonly kind: 'error'; readonly error: 'too-large' | 'too-small' }
  | { readonly kind: 'none' };

export interface ConverterView {
  readonly fromUnit: Unit;
  readonly toUnit: Unit;
  /** The text of each field. */
  readonly fromText: string;
  readonly toText: string;
  /** The values behind the fields, when there is one. */
  readonly fromValue: number | undefined;
  readonly toValue: number | undefined;
  /**
   * What went wrong, on the field it concerns: the field typed, or the other one when the
   * result is too large or too small to write there (E4, E5).
   */
  readonly error:
    { readonly side: Side; readonly kind: FieldError; readonly value?: number } | undefined;
  /** How the typed number was written, to show it back when there is a doubt. */
  readonly notation: Notation | undefined;
  readonly typedValue: number | undefined;
  readonly formula: Formula;
  readonly rows: readonly { readonly unit: Unit; readonly value: RowValue }[];
}

/** The state a category opens on: its pair and its example (spec A4). */
export function stateFor(category: CategoryId, pair?: UnitPair): ConverterState {
  const { from, to, value } = pair ?? UnitCatalog.category(category).example;
  return { category, from, to, edited: 'from', text: String(value) };
}

function unitOf(state: ConverterState, id: string): Unit {
  const unit = UnitCatalog.unit(state.category, id);
  if (unit === undefined) throw new RangeError(`No unit ${id} in ${state.category}`);
  return unit;
}

/** The text typed in a field (spec 2.1, A1). */
export function typed(state: ConverterState, side: Side, text: string): ConverterState {
  return { ...state, edited: side, text };
}

/** A new unit on one side; the unit of the other side swaps the two (spec A2). */
export function chooseUnit(state: ConverterState, side: Side, id: string): ConverterState {
  const other = side === 'from' ? state.to : state.from;
  if (id === other) return { ...state, from: state.to, to: state.from };
  return side === 'from' ? { ...state, from: id } : { ...state, to: id };
}

/**
 * ⇄: the units swap, the number of « De » stays (spec A3). When « De » has no number because
 * « Vers » cannot be read, the text of « Vers » moves with its unit rather than being lost.
 */
export function swap(state: ConverterState, display: NumberDisplay): ConverterState {
  const view = viewOf(state, display);
  const keepTyped = state.edited === 'to' && view.fromValue === undefined;
  return {
    ...state,
    from: state.to,
    to: state.from,
    edited: 'from',
    text: keepTyped ? state.text : view.fromText,
  };
}

/** A sign alone (`-`), the start of a number being typed: no error yet. */
function isSignAlone(text: string): boolean {
  const trimmed = text.trim();
  return trimmed === '-' || trimmed === '+' || trimmed === '\u2212';
}

/** A result too large or too small to write: shown on the field it goes to (E4, E5). */
function isSizeError(error: FieldError): error is 'too-large' | 'too-small' {
  return error === 'too-large' || error === 'too-small';
}

/** Everything the page shows, worked out from the state (spec 2). */
export function viewOf(state: ConverterState, display: NumberDisplay): ConverterView {
  const fromUnit = unitOf(state, state.from);
  const toUnit = unitOf(state, state.to);
  const typedUnit = state.edited === 'from' ? fromUnit : toUnit;
  const otherUnit = state.edited === 'from' ? toUnit : fromUnit;
  const read = NumberReader.read(isSignAlone(state.text) ? '' : state.text);

  let error: ConverterView['error'];
  let typedValue: number | undefined;
  let otherValue: number | undefined;
  if (read.ok) {
    typedValue = read.value;
    const conversion = UnitConverter.convert(read.value, typedUnit, otherUnit);
    const other: Side = state.edited === 'from' ? 'to' : 'from';
    if (conversion.ok) otherValue = conversion.value;
    else if (isSizeError(conversion.error)) error = { side: other, kind: conversion.error };
    else error = { side: state.edited, kind: conversion.error, value: read.value };
  } else if (read.error !== 'empty') {
    error = { side: state.edited, kind: read.error };
  }

  const usable = error === undefined && typedValue !== undefined;
  // A result too large or too small for « Vers » leaves « De » usable: the list still shows
  // the units it fits in (E4, E5).
  const sizeOnly = error !== undefined && error.side !== state.edited;
  const fromValue =
    state.edited === 'from'
      ? usable || sizeOnly
        ? typedValue
        : undefined
      : usable
        ? otherValue
        : undefined;
  const toValue = usable ? (state.edited === 'to' ? typedValue : otherValue) : undefined;
  const otherText = usable && otherValue !== undefined ? display.field(otherValue) : '';

  return {
    fromUnit,
    toUnit,
    fromText: state.edited === 'from' ? state.text : otherText,
    toText: state.edited === 'to' ? state.text : otherText,
    fromValue,
    toValue,
    error,
    notation: read.ok ? read.notation : undefined,
    typedValue,
    formula: UnitConverter.formula(fromUnit, toUnit),
    rows: UnitCatalog.unitsOf(state.category).map((unit) => ({
      unit,
      value: rowValue(fromValue, fromUnit, unit),
    })),
  };
}

function rowValue(value: number | undefined, from: Unit, to: Unit): RowValue {
  if (value === undefined) return { kind: 'none' };
  const conversion = UnitConverter.convert(value, from, to);
  if (conversion.ok) return { kind: 'value', value: conversion.value };
  // The value was accepted for « De », so only the size of the result can fail here.
  return conversion.error === 'too-large' || conversion.error === 'too-small'
    ? { kind: 'error', error: conversion.error }
    : { kind: 'none' };
}

/** Whether to show the value read under the field (spec 2.3): a separator, or a doubt. */
export function showsReading(notation: Notation | undefined, decimalSign: ',' | '.'): boolean {
  if (notation === undefined) return false;
  return (
    notation.grouped ||
    notation.ambiguous ||
    (notation.decimal !== undefined && notation.decimal !== decimalSign)
  );
}
