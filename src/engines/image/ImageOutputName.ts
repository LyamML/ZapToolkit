import type { OutputFormat } from './EncodeSettings';
import { OutputFormats } from './OutputFormats';

const MAX_LENGTH = 120;
const FALLBACK = 'image';
// Characters Windows refuses in file names, plus control characters.
// eslint-disable-next-line no-control-regex -- control characters are exactly what we replace
const FORBIDDEN = /[<>:"/\\|?*\u0000-\u001f\u007f]/g;
// Direction marks and overrides: "photo\u202egnp.exe" would read "photoexe.png" on screen.
const BIDI = /[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;
// Names Windows keeps for devices, before the first dot: "CON.png" cannot be created there.
const RESERVED = /^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])$/i;

function clean(text: string): string {
  return text
    .replace(FORBIDDEN, '-')
    .replace(BIDI, '')
    .replace(/^[\s.]+|[\s.]+$/g, '')
    .slice(0, MAX_LENGTH)
    .trim();
}

/** The names of the images the tool produces (spec § 2.4), safe on every system. */
export const ImageOutputName = {
  /**
   * Same base name, the extension of the real format, and the suffix chosen in the panel:
   * "plage-ete.jpg" in WebP gives "plage-ete.webp".
   */
  for(sourceName: string, format: OutputFormat, suffix: string): string {
    const dot = sourceName.lastIndexOf('.');
    const stem = dot > 0 ? sourceName.slice(0, dot) : sourceName;
    const name = `${clean(stem) || FALLBACK}${clean(suffix)}`;
    const device = RESERVED.test(name.split('.')[0]?.trim() ?? '');
    return `${device ? '_' : ''}${name}.${OutputFormats.extension(format)}`;
  },
};
