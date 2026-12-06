/**
 * A sample of data, read from any format (JSON today; YAML or CSV for the future type
 * converter, D-052). Objects keep their members in an array: no key of the data is ever
 * used as a property of a JavaScript object. Numbers keep their text (`1.0` is a decimal).
 * The workshop's `JsonNode` has exactly this shape, so it can be passed as it is.
 */
export type Sample =
  SampleObject | SampleArray | SampleString | SampleNumber | SampleBoolean | SampleNull;

export interface SampleObject {
  readonly kind: 'object';
  readonly entries: readonly { readonly key: string; readonly value: Sample }[];
}

export interface SampleArray {
  readonly kind: 'array';
  readonly items: readonly Sample[];
}

export interface SampleString {
  readonly kind: 'string';
  readonly value: string;
}

export interface SampleNumber {
  readonly kind: 'number';
  readonly raw: string;
}

export interface SampleBoolean {
  readonly kind: 'boolean';
  readonly value: boolean;
}

export interface SampleNull {
  readonly kind: 'null';
}

/** The member of an object; the last one when a key is written twice. */
export function memberOf(sample: Sample, key: string): Sample | undefined {
  return sample.kind === 'object'
    ? sample.entries.findLast((entry) => entry.key === key)?.value
    : undefined;
}
