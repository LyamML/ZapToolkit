import { FieldEscaper } from './FieldEscaper';
import type { FieldIssue } from './FieldIssue';
import type { QrContent } from './QrContent';

/** `WPA` covers WPA, WPA2 and WPA3 (D-043: `T:WPA` is the best understood). */
export type WifiSecurity = 'WPA' | 'WEP' | 'none';

export interface WifiFields {
  readonly ssid: string;
  readonly security: WifiSecurity;
  /** Ignored for an open network. */
  readonly password: string;
  readonly hidden: boolean;
}

const PREFIX = /^WIFI:/i;
const PRINTABLE_ASCII = /^[\x20-\x7E]*$/;
const HEX = /^[0-9a-fA-F]*$/;
const MAX_SSID_BYTES = 32;

/** A Wi-Fi network, in the `WIFI:T:…;S:…;P:…;H:…;;` format read by phone cameras. */
export class WifiContent implements QrContent {
  readonly kind = 'wifi';
  readonly ssid: string;
  readonly security: WifiSecurity;
  readonly password: string;
  readonly hidden: boolean;

  constructor(fields: WifiFields) {
    ({
      ssid: this.ssid,
      security: this.security,
      password: this.password,
      hidden: this.hidden,
    } = fields);
  }

  /** Reads a `WIFI:` text back into its fields; `undefined` when it is not one. */
  static parse(text: string): WifiContent | undefined {
    if (!PREFIX.test(text)) {
      return undefined;
    }
    const values = new Map<string, string>();
    for (const part of FieldEscaper.split(text.slice('WIFI:'.length), ';')) {
      const colon = part.indexOf(':');
      if (colon > 0) {
        values.set(
          part.slice(0, colon).toUpperCase(),
          FieldEscaper.unMeCard(part.slice(colon + 1)),
        );
      }
    }
    const ssid = values.get('S') ?? '';
    if (ssid === '') {
      return undefined;
    }
    return new WifiContent({
      ssid,
      security: WifiContent.securityOf(values.get('T') ?? ''),
      password: values.get('P') ?? '',
      hidden: values.get('H')?.toLowerCase() === 'true',
    });
  }

  validate(): FieldIssue[] {
    const issues: FieldIssue[] = [];
    const ssidBytes = new TextEncoder().encode(this.ssid).length;
    if (ssidBytes === 0) {
      issues.push({ field: 'ssid', code: 'required' });
    } else if (ssidBytes > MAX_SSID_BYTES) {
      issues.push({ field: 'ssid', code: 'ssid-length' });
    }
    const passwordIssue = this.passwordIssue();
    if (passwordIssue !== undefined) {
      issues.push(passwordIssue);
    }
    return issues;
  }

  toText(): string {
    const fields = [
      `T:${this.security === 'none' ? 'nopass' : this.security}`,
      `S:${FieldEscaper.meCard(this.ssid)}`,
    ];
    if (this.security !== 'none') {
      fields.push(`P:${FieldEscaper.meCard(this.password)}`);
    }
    if (this.hidden) {
      fields.push('H:true');
    }
    return `WIFI:${fields.join(';')};;`;
  }

  private passwordIssue(): FieldIssue | undefined {
    if (this.security === 'none') {
      return undefined;
    }
    if (this.password === '') {
      return { field: 'password', code: 'required' };
    }
    const valid =
      this.security === 'WPA'
        ? WifiContent.isWpaKey(this.password)
        : WifiContent.isWepKey(this.password);
    if (valid) {
      return undefined;
    }
    return { field: 'password', code: this.security === 'WPA' ? 'wpa-password' : 'wep-password' };
  }

  /** 8 to 63 printable ASCII characters, or a raw key of 64 hex digits. */
  private static isWpaKey(key: string): boolean {
    const passphrase = key.length >= 8 && key.length <= 63 && PRINTABLE_ASCII.test(key);
    return passphrase || (key.length === 64 && HEX.test(key));
  }

  /** 5 or 13 ASCII characters, or 10 or 26 hex digits. */
  private static isWepKey(key: string): boolean {
    const ascii = (key.length === 5 || key.length === 13) && PRINTABLE_ASCII.test(key);
    return ascii || ((key.length === 10 || key.length === 26) && HEX.test(key));
  }

  private static securityOf(type: string): WifiSecurity {
    const upper = type.toUpperCase();
    if (upper === '' || upper === 'NOPASS') {
      return 'none';
    }
    return upper === 'WEP' ? 'WEP' : 'WPA';
  }
}
