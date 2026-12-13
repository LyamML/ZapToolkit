import type { ToolAlias } from '../../app/registry/ToolRegistry';
import { isCodecId, type CodecId, type Direction } from '../../engines/encoding/EncodingTypes';

/** Text or File (spec 3): File is for Base64 only. */
export type EncoderTab = 'text' | 'file';

/**
 * What an alias chooses: the coding and the direction, `:file` for the File tab, `:file-uri`
 * for the File tab with « Data URI » checked. A typo does not build.
 */
export type EncoderPreset =
  | `${Exclude<CodecId, 'rot13'>}:${Direction}`
  | 'rot13:encode'
  | 'base64:encode:file-uri'
  | 'base64:decode:file';

export type EncoderAlias = ToolAlias & { readonly preset: EncoderPreset };

export interface EncoderStart {
  readonly codec: CodecId;
  readonly direction: Direction;
  readonly tab: EncoderTab;
  readonly dataUri: boolean;
}

/** The start of a preset; an unknown one gives nothing. */
export function presetOf(preset: string | undefined): EncoderStart | undefined {
  const [codec, direction, file] = (preset ?? '').split(':');
  if (!isCodecId(codec) || (direction !== 'encode' && direction !== 'decode')) return undefined;
  if (file !== undefined && (codec !== 'base64' || (file !== 'file' && file !== 'file-uri'))) {
    return undefined;
  }
  return {
    codec,
    direction: codec === 'rot13' ? 'encode' : direction,
    tab: file === undefined ? 'text' : 'file',
    dataUri: file === 'file-uri',
  };
}

/** The main page: Base64, Encode, Text (spec 1). */
export const DEFAULT_START: EncoderStart = {
  codec: 'base64',
  direction: 'encode',
  tab: 'text',
  dataUri: false,
};

function alias(
  slug: string,
  path: string,
  preset: EncoderPreset,
  title: ToolAlias['title'],
  description: ToolAlias['description'],
): EncoderAlias {
  return { slug, path: `/developer/encode${path}`, title, description, preset };
}

/**
 * The entry points (spec 1, D-025): one page, the alias only chooses the coding, the direction
 * and the tab, and loads the example of the coding. The address never carries a text.
 */
export const ENCODER_ALIASES: readonly EncoderAlias[] = [
  alias(
    'encoder',
    '',
    'base64:encode',
    { en: 'Encoder ⇄ decoder', fr: 'Encodeur ⇄ décodeur' },
    {
      en: 'Base64, hexadecimal, URL, HTML entities and other codings, both ways.',
      fr: 'Base64, hexadécimal, URL, entités HTML et autres codages, dans les deux sens.',
    },
  ),
  alias(
    'base64',
    '/base64',
    'base64:encode',
    { en: 'Base64 encode', fr: 'Encoder en Base64' },
    {
      en: 'Turn a text into Base64, accents and emoji included.',
      fr: 'Passe un texte en Base64, accents et emoji compris.',
    },
  ),
  alias(
    'base64-decode',
    '/base64-decode',
    'base64:decode',
    { en: 'Base64 decode', fr: 'Décoder du Base64' },
    {
      en: 'Read the text behind a Base64 string, base64url included.',
      fr: 'Lis le texte caché derrière un Base64, base64url compris.',
    },
  ),
  alias(
    'base32-encoder',
    '/base32',
    'base32:encode',
    { en: 'Base32 encode', fr: 'Encoder en Base32' },
    {
      en: 'Turn a text into Base32 and back.',
      fr: 'Passe un texte en Base32, et retour.',
    },
  ),
  alias(
    'hex-encoder',
    '/hex',
    'hex:encode',
    { en: 'Text to hex', fr: 'Texte en hexadécimal' },
    {
      en: 'See the UTF-8 bytes of a text in hexadecimal.',
      fr: 'Vois les octets UTF-8 d’un texte en hexadécimal.',
    },
  ),
  alias(
    'hex-decoder',
    '/hex-decode',
    'hex:decode',
    { en: 'Hex to text', fr: 'Hexadécimal en texte' },
    {
      en: 'Turn hexadecimal bytes back into text.',
      fr: 'Repasse des octets hexadécimaux en texte.',
    },
  ),
  alias(
    'binary-converter',
    '/binary',
    'binary:encode',
    { en: 'Text to binary', fr: 'Texte en binaire' },
    {
      en: 'Write the bytes of a text in 0 and 1, and back.',
      fr: 'Écris les octets d’un texte en 0 et 1, et retour.',
    },
  ),
  alias(
    'ascii-converter',
    '/ascii',
    'decimal:encode',
    { en: 'Text to ASCII codes', fr: 'Texte en codes ASCII' },
    {
      en: 'Write each byte of a text as a number from 0 to 255.',
      fr: 'Écris chaque octet d’un texte en nombre de 0 à 255.',
    },
  ),
  alias(
    'octal-converter',
    '/octal',
    'octal:encode',
    { en: 'Text to octal', fr: 'Texte en octal' },
    {
      en: 'Write the bytes of a text in octal.',
      fr: 'Écris les octets d’un texte en octal.',
    },
  ),
  alias(
    'octal-decode',
    '/octal-decode',
    'octal:decode',
    { en: 'Octal to text', fr: 'Octal en texte' },
    {
      en: 'Turn octal bytes back into text.',
      fr: 'Repasse des octets en octal en texte.',
    },
  ),
  alias(
    'unicode-converter',
    '/unicode-escape',
    'escapes:encode',
    { en: 'Unicode escapes', fr: 'Échappements Unicode' },
    {
      en: 'Write the non-ASCII characters of a text as \\u escapes, and back.',
      fr: 'Écris les caractères non ASCII d’un texte en échappements \\u, et retour.',
    },
  ),
  alias(
    'code-point-converter',
    '/code-points',
    'code-points:encode',
    { en: 'Text to code points', fr: 'Texte en points de code' },
    {
      en: 'See each character of a text as U+XXXX.',
      fr: 'Vois chaque caractère d’un texte en U+XXXX.',
    },
  ),
  alias(
    'code-points-decode',
    '/code-points-decode',
    'code-points:decode',
    { en: 'Code points to text', fr: 'Points de code en texte' },
    {
      en: 'Turn U+XXXX code points back into text.',
      fr: 'Repasse des points de code U+XXXX en texte.',
    },
  ),
  alias(
    'url-encoder',
    '/url',
    'url:encode',
    { en: 'URL encode', fr: 'Encoder une URL' },
    {
      en: 'Write a text or an address in percent coding.',
      fr: 'Écris un texte ou une adresse avec des codes en pourcentage.',
    },
  ),
  alias(
    'url-decoder',
    '/url-decode',
    'url:decode',
    { en: 'URL decode', fr: 'Décoder une URL' },
    {
      en: 'Read an address full of %20 and %C3%A9.',
      fr: 'Lis une adresse pleine de %20 et de %C3%A9.',
    },
  ),
  alias(
    'html-entities',
    '/html',
    'html:encode',
    { en: 'HTML entities', fr: 'Entités HTML' },
    {
      en: 'Escape a text to place it in a web page.',
      fr: 'Échappe un texte pour le placer dans une page web.',
    },
  ),
  alias(
    'html-decode',
    '/html-decode',
    'html:decode',
    { en: 'HTML decode', fr: 'Décoder des entités HTML' },
    {
      en: 'Turn &amp;, &eacute; and &#233; back into characters.',
      fr: 'Repasse &amp;, &eacute; et &#233; en caractères.',
    },
  ),
  alias(
    'rot13',
    '/rot13',
    'rot13:encode',
    { en: 'ROT13', fr: 'ROT13' },
    {
      en: 'Shift each letter by 13: the same step hides and shows.',
      fr: 'Décale chaque lettre de 13 : le même geste cache et révèle.',
    },
  ),
  alias(
    'image-to-base64',
    '/image-to-base64',
    'base64:encode:file-uri',
    { en: 'Image to Base64', fr: 'Image en Base64' },
    {
      en: 'Turn an image into a data URI to paste in CSS or HTML.',
      fr: 'Change une image en data URI à coller dans du CSS ou du HTML.',
    },
  ),
  alias(
    'base64-to-image',
    '/base64-to-image',
    'base64:decode:file',
    { en: 'Base64 to image', fr: 'Base64 en image' },
    {
      en: 'See and save the image behind a Base64 string or a data URI.',
      fr: 'Vois et enregistre l’image cachée derrière un Base64 ou une data URI.',
    },
  ),
];
