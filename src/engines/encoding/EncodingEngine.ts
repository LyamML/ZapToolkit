import { Base32Codec } from './Base32';
import { Base64Codec } from './Base64';
import type { Codec } from './Codec';
import {
  ENCODING_LIMITS,
  type CodecId,
  type CodecOptionsById,
  type CodecRequest,
  type CodecResult,
} from './EncodingTypes';
import { binaryCodec, decimalCodec, hexCodec, octalCodec } from './Radix';
import {
  CodePointCodec,
  EscapeCodec,
  HtmlEntityCodec,
  Rot13Codec,
  UrlCodec,
  type HtmlDecoder,
} from './TextCodecs';
import { Utf8 } from './Utf8';

export type EncodingLimits = { readonly [Key in keyof typeof ENCODING_LIMITS]: number };

/** Loads the table of HTML entities: a separate file, fetched the first time it is needed. */
export type HtmlDecoderLoader = () => Promise<HtmlDecoder>;

export const loadHtmlDecoder: HtmlDecoderLoader = async () => {
  const { decodeHTML, DecodingMode } = await import('entities/decode');
  // As a browser reads a text: with or without the final `;` (spec 8).
  return (html) => decodeHTML(html, DecodingMode.Legacy);
};

type Codecs = { readonly [C in CodecId]: Codec<CodecOptionsById[C]> };

/**
 * The encoder (spec § 6): the registry of the eleven codings and the limits checked before any
 * work. Pure and synchronous once `prepare` has loaded what a request needs.
 */
export class EncodingEngine {
  private readonly codecs: Codecs;
  private htmlDecoder: HtmlDecoder | undefined;

  constructor(
    private readonly limits: EncodingLimits = ENCODING_LIMITS,
    private readonly loadHtml: HtmlDecoderLoader = loadHtmlDecoder,
  ) {
    const max = limits.maxOutput;
    this.codecs = {
      base64: new Base64Codec(max),
      base32: new Base32Codec(max),
      hex: hexCodec(max),
      binary: binaryCodec(max),
      octal: octalCodec(max),
      decimal: decimalCodec(max),
      'code-points': new CodePointCodec(max),
      escapes: new EscapeCodec(max),
      url: new UrlCodec(max),
      html: new HtmlEntityCodec(max, () => {
        if (this.htmlDecoder === undefined) throw new Error('HTML entities are not loaded');
        return this.htmlDecoder;
      }),
      rot13: new Rot13Codec(max),
    };
  }

  /** Whether a request needs a part loaded first (the HTML entities, to decode). */
  needsPreparing(request: CodecRequest): boolean {
    return (
      request.codec === 'html' && request.direction === 'decode' && this.htmlDecoder === undefined
    );
  }

  async prepare(request: CodecRequest): Promise<void> {
    if (this.needsPreparing(request)) this.htmlDecoder = await this.loadHtml();
  }

  run<C extends CodecId>(request: CodecRequest<C>): CodecResult {
    const { input } = request;
    const size = input.kind === 'text' ? Utf8.length(input.text) : input.bytes.length;
    const limit = input.kind === 'text' ? this.limits.maxTextBytes : this.limits.maxFileBytes;
    if (size > limit) {
      return { kind: 'fault', fault: { code: 'input-too-large', bytes: size, limit } };
    }
    const codec = this.codecs[request.codec] as Codec<CodecOptionsById[C]>;
    if (request.direction === 'encode' || request.codec === 'rot13') {
      return codec.encode(input, request.options);
    }
    // Decoding reads a text; the page only ever sends one.
    const text = input.kind === 'text' ? input.text : new TextDecoder().decode(input.bytes);
    return codec.decode(text, request.options, request.target);
  }
}
