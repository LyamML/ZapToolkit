import type { FormatChoice, OutputFormat } from './EncodeSettings';
import type { SourceFormat } from './ImageInspector';

/** The format an image is written in, and whether the one asked for had to be replaced. */
export interface ResolvedFormat {
  readonly format: OutputFormat;
  /** The format asked for cannot be written here (A4, E14): JPEG instead. */
  readonly replaced: boolean;
}

/** "Keep" of a format Zap cannot write gives PNG, which keeps every pixel and transparency. */
const KEPT: Readonly<Record<SourceFormat, OutputFormat>> = {
  jpeg: 'jpeg',
  png: 'png',
  webp: 'webp',
  avif: 'avif',
  gif: 'png',
  bmp: 'png',
  svg: 'png',
};

/** Formats that can hold transparent pixels (BMP rarely does; Zap treats it as opaque). */
const WITH_ALPHA = new Set<SourceFormat>(['png', 'webp', 'gif', 'avif', 'svg']);

const EXTENSIONS: Readonly<Record<OutputFormat, string>> = {
  jpeg: 'jpg',
  png: 'png',
  webp: 'webp',
  avif: 'avif',
};

/** The rules of output formats (spec § 4.2), testable without a browser. */
export const OutputFormats = {
  /** The format a source is written in for a choice, given what this browser can write. */
  resolve(
    source: SourceFormat,
    choice: FormatChoice,
    writable: ReadonlySet<OutputFormat>,
  ): ResolvedFormat {
    const wanted = choice === 'keep' ? KEPT[source] : choice;
    return writable.has(wanted)
      ? { format: wanted, replaced: false }
      : { format: 'jpeg', replaced: true };
  },

  /** Whether transparent areas of this source need the background colour (A2). */
  needsBackground(source: SourceFormat, output: OutputFormat): boolean {
    return output === 'jpeg' && WITH_ALPHA.has(source);
  },

  extension(format: OutputFormat): string {
    return EXTENSIONS[format];
  },

  mimeType(format: OutputFormat): string {
    return `image/${format}`;
  },
};
