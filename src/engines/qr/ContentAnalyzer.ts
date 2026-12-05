import { ContactContent } from './ContactContent';
import { EmailContent } from './EmailContent';
import { EventContent } from './EventContent';
import { PhoneContent } from './PhoneContent';
import { SmsContent } from './SmsContent';
import { TextContent } from './TextContent';
import { UriComponent } from './UriComponent';
import { UrlInspector } from './UrlInspector';
import type { UrlReport } from './UrlInspector';
import { WifiContent } from './WifiContent';

interface Scanned<Kind extends string, Content> {
  readonly kind: Kind;
  /** The text exactly as read. */
  readonly raw: string;
  /** Fields recognised, ready to show or to recreate the code from (D-025). */
  readonly content: Content;
}

export interface ScannedUrl {
  readonly kind: 'url';
  readonly raw: string;
  readonly report: UrlReport;
}

export interface ScannedGeo {
  readonly kind: 'geo';
  readonly raw: string;
  readonly latitude: number;
  readonly longitude: number;
  /** Place name given after `?q=`, or empty. */
  readonly query: string;
}

/** What a QR code was found to hold. */
export type ScannedContent =
  | ScannedUrl
  | ScannedGeo
  | Scanned<'text', TextContent>
  | Scanned<'wifi', WifiContent>
  | Scanned<'contact', ContactContent>
  | Scanned<'email', EmailContent>
  | Scanned<'sms', SmsContent>
  | Scanned<'phone', PhoneContent>
  | Scanned<'event', EventContent>;

type Recogniser = (raw: string, trimmed: string) => ScannedContent | undefined;

const GEO = /^geo:(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)(?:,[^;?]*)?(?:;[^?]*)?(?:\?(.*))?$/i;

/**
 * Recognises the type of a text read from a QR code and extracts its fields: the inverse
 * of the encoders. Prudent: a malformed content becomes plain text, never an error (E15).
 */
export class ContentAnalyzer {
  /** Each recogniser claims a prefix; the first that claims the text decides its type. */
  private readonly recognisers: readonly [RegExp, Recogniser][];

  constructor(private readonly urlInspector: UrlInspector = new UrlInspector()) {
    this.recognisers = [
      [/^WIFI:/i, (raw, text) => ContentAnalyzer.wrap('wifi', raw, WifiContent.parse(text))],
      [
        /^(MECARD:|BEGIN:VCARD)/i,
        (raw, text) => ContentAnalyzer.wrap('contact', raw, ContactContent.parse(text)),
      ],
      [
        /^BEGIN:(VEVENT|VCALENDAR)/i,
        (raw, text) => ContentAnalyzer.wrap('event', raw, EventContent.parse(text)),
      ],
      [
        /^(MATMSG:|mailto:)/i,
        (raw, text) => ContentAnalyzer.wrap('email', raw, EmailContent.parse(text)),
      ],
      [/^(SMSTO|SMS):/i, (raw, text) => ContentAnalyzer.wrap('sms', raw, SmsContent.parse(text))],
      [/^tel:/i, (raw, text) => ContentAnalyzer.wrap('phone', raw, PhoneContent.parse(text))],
      [/^geo:/i, (raw, text) => ContentAnalyzer.geo(raw, text)],
    ];
  }

  analyze(raw: string): ScannedContent {
    const trimmed = raw.trimStart();
    for (const [prefix, recognise] of this.recognisers) {
      if (prefix.test(trimmed)) {
        return recognise(raw, trimmed) ?? ContentAnalyzer.text(raw);
      }
    }
    if (UrlInspector.isUrlLike(raw)) {
      return { kind: 'url', raw, report: this.urlInspector.inspect(raw) };
    }
    return ContentAnalyzer.text(raw);
  }

  private static wrap<Kind extends ScannedContent['kind'], Content>(
    kind: Kind,
    raw: string,
    content: Content | undefined,
  ): Scanned<Kind, Content> | undefined {
    return content === undefined ? undefined : { kind, raw, content };
  }

  private static text(raw: string): Scanned<'text', TextContent> {
    return { kind: 'text', raw, content: new TextContent({ text: raw }) };
  }

  /** `geo:lat,lon[,alt][;params][?q=place]` (RFC 5870), with coordinates in range. */
  private static geo(raw: string, text: string): ScannedGeo | undefined {
    const match = GEO.exec(text);
    if (match === null) {
      return undefined;
    }
    const latitude = Number(match[1]);
    const longitude = Number(match[2]);
    if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
      return undefined;
    }
    const query = UriComponent.query(match[3] ?? '')?.get('q') ?? '';
    return { kind: 'geo', raw, latitude, longitude, query };
  }
}
