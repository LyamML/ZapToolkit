import type { OutputFormat } from './EncodeSettings';
import { OutputFormats } from './OutputFormats';

const MAX_LENGTH = 120;
const FALLBACK = 'image';
// Characters Windows refuses in file names, plus control characters.
// eslint-disable-next-line no-control-regex -- control characters are exactly what we replace
const FORBIDDEN = /[<>:"/\\|?*\u0000-\u001f\u007f]/g;

function clean(text: string): string {
  return text
    .replace(FORBIDDEN, '-')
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
    const base = clean(stem) || FALLBACK;
    return `${base}${clean(suffix)}.${OutputFormats.extension(format)}`;
  },
};
