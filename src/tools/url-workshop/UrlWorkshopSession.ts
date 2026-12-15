import { readGitHubUrl, type GitHubResult } from '../../engines/url/GitHubUrl';
import { parseQuery, stringifyQuery, type QueryParam } from '../../engines/url/Query';
import { trackingGroupOf } from '../../engines/url/Tracking';
import { cleanLines, cleanedText, parseNames, type CleanRow } from '../../engines/url/UrlCleaner';
import {
  readUrl,
  type BuildResult,
  type ReadResult,
  type UrlData,
  type UrlParts,
} from '../../engines/url/UrlParts';
import {
  buildUtm,
  EMPTY_UTM,
  type UtmField,
  type UtmFields,
  type UtmResult,
} from '../../engines/url/UtmBuilder';
import type { Store } from '../../ui/store';

export const URL_MODES = ['parse', 'query', 'clean', 'utm', 'github'] as const;
export type UrlMode = (typeof URL_MODES)[number];

/** What the address field holds, read. */
export type AddressReading =
  | { readonly status: 'empty' }
  | { readonly status: 'invalid'; readonly reason: 'invalid' | 'several' }
  | {
      readonly status: 'read';
      readonly parts: UrlParts;
      /** The address the parts make now, or what keeps them from making one. */
      readonly built: BuildResult;
      readonly assumedScheme: boolean;
    };

export interface CleanedBatch {
  readonly rows: readonly CleanRow[];
  readonly text: string;
  /** How many parameters went, over every line. */
  readonly removedCount: number;
}

export interface UrlWorkshopState {
  readonly mode: UrlMode;
  readonly address: string;
  readonly reading: AddressReading;
  readonly query: string;
  readonly queryParams: readonly QueryParam[];
  readonly batch: string;
  readonly extraNames: string;
  readonly cleaned: CleanedBatch;
  readonly utmAddress: string;
  readonly utm: UtmFields;
  readonly utmResult: UtmResult;
  readonly github: string;
  readonly githubResult: GitHubResult;
}

export const EXAMPLES = {
  address:
    'https://www.example.com:8080/blog/hello%20world?utm_source=newsletter&utm_medium=email&id=42&q=caf%C3%A9+cr%C3%A8me#comments',
  query: 'q=caf%C3%A9+cr%C3%A8me&page=2&utm_source=newsletter&fbclid=IwAR0abc',
  batch: [
    'https://shop.example.com/item?id=42&utm_source=newsletter&utm_medium=email',
    'https://news.example.org/a-story?fbclid=IwAR0abc&ref=home',
    'https://www.example.net/?q=zap',
    'https://youtu.be/dQw4w9WgXcQ?si=abc123&t=43',
  ].join('\n'),
  utmAddress: 'https://example.com/spring-sale',
  utm: {
    source: 'newsletter',
    medium: 'email',
    campaign: 'spring_sale',
    term: '',
    content: 'hero_button',
  } satisfies UtmFields,
  github: 'https://github.com/facebook/react/blob/main/packages/react/index.js#L10-L20',
} as const;

/** A query string, or an address whose query string is wanted. */
function paramsOf(text: string): QueryParam[] {
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(text.trim())) {
    const read = readUrl(text);
    return read.ok ? [...read.parts.params] : [];
  }
  return parseQuery(text.trim());
}

function reading(read: ReadResult): AddressReading {
  if (!read.ok) {
    return read.reason === 'empty'
      ? { status: 'empty' }
      : { status: 'invalid', reason: read.reason };
  }
  return {
    status: 'read',
    parts: read.parts,
    built: read.parts.build(),
    assumedScheme: read.assumedScheme,
  };
}

/**
 * The URL workshop: one address read into parts, a query string, a list of addresses to
 * clean, a campaign to build, a GitHub address. Each mode keeps what was typed in it. Nothing
 * is stored, and nothing is sent.
 */
export class UrlWorkshopSession implements Store<UrlWorkshopState> {
  #state: UrlWorkshopState;
  readonly #listeners = new Set<() => void>();

  constructor(mode: UrlMode) {
    this.#state = {
      mode,
      address: '',
      reading: { status: 'empty' },
      query: '',
      queryParams: [],
      batch: '',
      extraNames: '',
      cleaned: { rows: [], text: '', removedCount: 0 },
      utmAddress: '',
      utm: EMPTY_UTM,
      utmResult: { kind: 'empty' },
      github: '',
      githubResult: { ok: false, reason: 'empty' },
    };
  }

  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }

  getState(): UrlWorkshopState {
    return this.#state;
  }

  setMode(mode: UrlMode): void {
    if (mode === this.#state.mode) return;
    this.#set({ mode });
  }

  setAddress(address: string): void {
    this.#set({ address, reading: reading(readUrl(address)) });
  }

  /** Changes some parts of the address read; the address field follows when they make one. */
  setParts(patch: Partial<UrlData>): void {
    const current = this.#state.reading;
    if (current.status !== 'read') return;
    const parts = current.parts.with(patch);
    const built = parts.build();
    this.#set({
      reading: { ...current, parts, built },
      address: built.ok ? built.href : this.#state.address,
    });
  }

  setQuery(query: string): void {
    this.#set({ query, queryParams: paramsOf(query) });
  }

  /** Sets the parameters of the address read, or of the query string, as the mode says. */
  setParams(params: readonly QueryParam[]): void {
    if (this.#state.mode === 'query') {
      this.#set({ query: stringifyQuery(params), queryParams: params });
    } else {
      this.setParts({ params });
    }
  }

  /** Takes the tracking parameters out of the address read, or of the query string. */
  removeTracking(): void {
    const { reading: current, queryParams, mode } = this.#state;
    if (mode === 'query') {
      this.setParams(queryParams.filter((param) => trackingGroupOf(param.name) === undefined));
    } else if (current.status === 'read') {
      const { parts } = current;
      this.setParams(
        parts.params.filter((param) => trackingGroupOf(param.name, parts.host) === undefined),
      );
    }
  }

  setBatch(batch: string): void {
    this.#set({ batch }, true);
  }

  setExtraNames(extraNames: string): void {
    this.#set({ extraNames }, true);
  }

  setUtmAddress(utmAddress: string): void {
    this.#set({ utmAddress }, true);
  }

  setUtmField(field: UtmField, value: string): void {
    this.#set({ utm: { ...this.#state.utm, [field]: value } }, true);
  }

  setGithub(github: string): void {
    this.#set({ github, githubResult: readGitHubUrl(github) });
  }

  /** Fills the current mode with a sample, to see what it does. */
  loadExample(): void {
    switch (this.#state.mode) {
      case 'parse':
        this.setAddress(EXAMPLES.address);
        break;
      case 'query':
        this.setQuery(EXAMPLES.query);
        break;
      case 'clean':
        this.setBatch(EXAMPLES.batch);
        break;
      case 'utm':
        this.#set({ utmAddress: EXAMPLES.utmAddress, utm: EXAMPLES.utm }, true);
        break;
      case 'github':
        this.setGithub(EXAMPLES.github);
        break;
    }
  }

  /** Empties the current mode. */
  clear(): void {
    switch (this.#state.mode) {
      case 'parse':
        this.setAddress('');
        break;
      case 'query':
        this.setQuery('');
        break;
      case 'clean':
        this.#set({ batch: '', extraNames: '' }, true);
        break;
      case 'utm':
        this.#set({ utmAddress: '', utm: EMPTY_UTM }, true);
        break;
      case 'github':
        this.setGithub('');
        break;
    }
  }

  /** The cleaning and the campaign are computed from the inputs, whenever they change. */
  #set(patch: Partial<UrlWorkshopState>, derive = false): void {
    const next = { ...this.#state, ...patch };
    if (derive) {
      const rows = cleanLines(next.batch, { extra: parseNames(next.extraNames) });
      this.#state = {
        ...next,
        cleaned: {
          rows,
          text: cleanedText(rows),
          removedCount: rows.reduce(
            (sum, row) => sum + (row.kind === 'cleaned' ? row.removed.length : 0),
            0,
          ),
        },
        utmResult: buildUtm(next.utmAddress, next.utm),
      };
    } else {
      this.#state = next;
    }
    for (const listener of this.#listeners) listener();
  }
}
