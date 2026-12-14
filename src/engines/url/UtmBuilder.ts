import { readUrl } from './UrlParts';
import { type QueryParam } from './Query';

export const UTM_FIELDS = ['source', 'medium', 'campaign', 'term', 'content'] as const;
export type UtmField = (typeof UTM_FIELDS)[number];
export type UtmFields = Readonly<Record<UtmField, string>>;

export const EMPTY_UTM: UtmFields = { source: '', medium: '', campaign: '', term: '', content: '' };

/** Google Analytics needs these three to tell where a visit came from. */
export const REQUIRED_UTM_FIELDS: readonly UtmField[] = ['source', 'medium', 'campaign'];

/** Something in a value that makes the same campaign show up as two in the reports. */
export interface UtmNote {
  readonly field: UtmField;
  readonly note: 'uppercase' | 'spaces';
}

export type UtmResult =
  | { readonly kind: 'empty' }
  | { readonly kind: 'invalid'; readonly reason: 'invalid' | 'several' | 'not-web' }
  | {
      readonly kind: 'ok';
      readonly href: string;
      readonly assumedScheme: boolean;
      /** The utm_ parameters the address had, which the new ones replaced. */
      readonly replaced: readonly string[];
      /** The required fields still empty. */
      readonly missing: readonly UtmField[];
      readonly notes: readonly UtmNote[];
    };

/** An address with the campaign fields added as `utm_` parameters. */
export function buildUtm(address: string, fields: UtmFields): UtmResult {
  const read = readUrl(address);
  if (!read.ok) {
    return read.reason === 'empty' ? { kind: 'empty' } : { kind: 'invalid', reason: read.reason };
  }
  const { parts } = read;
  if (parts.protocol !== 'http' && parts.protocol !== 'https') {
    return { kind: 'invalid', reason: 'not-web' };
  }
  const own = new Set<string>(UTM_FIELDS.map((field) => `utm_${field}`));
  const replaced: string[] = [];
  const params: QueryParam[] = parts.params.filter((param) => {
    if (!own.has(param.name.toLowerCase())) return true;
    replaced.push(param.name);
    return false;
  });
  const notes: UtmNote[] = [];
  for (const field of UTM_FIELDS) {
    const value = fields[field].trim();
    if (value === '') continue;
    params.push({ name: `utm_${field}`, value });
    if (value !== value.toLowerCase()) notes.push({ field, note: 'uppercase' });
    if (/\s/.test(value)) notes.push({ field, note: 'spaces' });
  }
  const built = parts.with({ params }).build();
  if (!built.ok) return { kind: 'invalid', reason: 'invalid' };
  return {
    kind: 'ok',
    href: built.href,
    assumedScheme: read.assumedScheme,
    replaced,
    missing: REQUIRED_UTM_FIELDS.filter((field) => fields[field].trim() === ''),
    notes,
  };
}
