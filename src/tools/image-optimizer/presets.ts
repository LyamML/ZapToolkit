import {
  DEFAULT_SETTINGS,
  type EncodeSettings,
  type OutputFormat,
} from '../../engines/image/EncodeSettings';
import type { SourceFormat } from '../../engines/image/ImageInspector';

/**
 * What changes from one address of the image tool to another (D-025, spec § 1): the settings
 * at first, whether "Other size…" is open, and the formats the drop zone expects.
 */
export interface ImagePreset {
  readonly settings: EncodeSettings;
  readonly otherSizeOpen: boolean;
  /** Formats named in the drop zone; every image is still taken. */
  readonly expects: readonly SourceFormat[] | undefined;
}

function convert(from: readonly SourceFormat[], to: OutputFormat): ImagePreset {
  return { settings: { ...DEFAULT_SETTINGS, format: to }, otherSizeOpen: false, expects: from };
}

export const PRESETS = {
  optimize: { settings: DEFAULT_SETTINGS, otherSizeOpen: false, expects: undefined },
  web: {
    settings: { ...DEFAULT_SETTINGS, format: 'webp', size: { kind: 'longest', side: 2560 } },
    otherSizeOpen: false,
    expects: undefined,
  },
  convert: {
    settings: { ...DEFAULT_SETTINGS, format: 'jpeg', quality: 85 },
    otherSizeOpen: false,
    expects: undefined,
  },
  resize: {
    settings: { ...DEFAULT_SETTINGS, size: { kind: 'longest', side: 1920 } },
    otherSizeOpen: true,
    expects: undefined,
  },
  'jpg-to-png': convert(['jpeg'], 'png'),
  'png-to-jpg': convert(['png'], 'jpeg'),
  'jpg-to-webp': convert(['jpeg'], 'webp'),
  'png-to-webp': convert(['png'], 'webp'),
  'webp-to-jpg': convert(['webp'], 'jpeg'),
  'webp-to-png': convert(['webp'], 'png'),
  'avif-to-jpg': convert(['avif'], 'jpeg'),
  'avif-to-png': convert(['avif'], 'png'),
  'bmp-to-png': convert(['bmp'], 'png'),
  'gif-to-png': convert(['gif'], 'png'),
  'svg-to-png': convert(['svg'], 'png'),
} as const satisfies Readonly<Record<string, ImagePreset>>;

/** The entry points of the tool; an alias can only name one of these. */
export type ImagePresetName = keyof typeof PRESETS;

export function isPresetName(name: string): name is ImagePresetName {
  return Object.hasOwn(PRESETS, name);
}

/** The preset of an alias. An unknown name is a bug in the tool definition: fail loudly. */
export function presetFor(name: string): ImagePreset {
  if (!isPresetName(name)) {
    throw new RangeError(`Unknown image preset "${name}"`);
  }
  return PRESETS[name];
}
