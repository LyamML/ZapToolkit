import type { PasswordsMode } from './PasswordsSession';

/** What changes from one entry point of the tool to another (D-025): the mode it opens on. */
export const PRESETS = {
  password: 'password',
  passphrase: 'passphrase',
  pin: 'pin',
} as const satisfies Readonly<Record<string, PasswordsMode>>;

/** The entry points of the tool; the tool definition can only name one of these. */
export type PasswordsPresetName = keyof typeof PRESETS;

export function isPresetName(name: string): name is PasswordsPresetName {
  return Object.hasOwn(PRESETS, name);
}

/** The mode of an alias. An unknown name is a bug in the tool definition: fail loudly. */
export function presetFor(name: string): PasswordsMode {
  if (!isPresetName(name)) {
    throw new RangeError(`Unknown passwords preset "${name}"`);
  }
  return PRESETS[name];
}
