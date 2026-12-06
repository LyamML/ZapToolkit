// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { LOCALES } from '../../app/i18n/Locale';
import type { JsonIssue, JsonIssueCode } from '../../engines/json/JsonParser';
import type { RepairKind } from '../../engines/json/JsonRepair';
import { formatCount, formatSize, WorkshopMessages, type PageFailure } from './messages';
import { presetFor, PRESETS } from './presets';
import { texts } from './texts';

const ISSUES: readonly JsonIssueCode[] = [
  'single-quotes',
  'smart-quotes',
  'trailing-comma',
  'missing-comma',
  'missing-colon',
  'unquoted-key',
  'comment',
  'unexpected-end',
  'unexpected',
  'trailing-text',
  'bad-number',
  'bad-literal',
  'control-character',
  'bad-escape',
];

const FAILURES: readonly PageFailure[] = [
  { code: 'too-large', bytes: 12 * 1024 * 1024, which: 'document' },
  { code: 'too-deep', which: 'document' },
  { code: 'empty', which: 'schema' },
  { code: 'forbidden-key', key: '__proto__' },
  { code: 'flat-conflict', key: 'a', lines: [2, 3] },
  { code: 'not-flat' },
  { code: 'not-escaped' },
  { code: 'not-repairable' },
  { code: 'query-syntax', column: 3 },
  { code: 'external-ref', ref: 'https://example.com/a.json' },
  { code: 'schema-invalid' },
  { code: 'schema-loop' },
  { code: 'flat-ambiguous', key: 'a.b' },
  { code: 'flat-ambiguous', key: '' },
  { code: 'timeout', kind: 'analyze' },
  { code: 'timeout', kind: 'sample' },
  { code: 'timeout', kind: 'tree' },
  { code: 'timeout', kind: 'query' },
  { code: 'timeout', kind: 'validate' },
  { code: 'worker-failed' },
  { code: 'no-worker' },
  { code: 'not-text' },
  { code: 'first-only' },
];

const REPAIRS: readonly RepairKind[] = [
  'single-quotes',
  'smart-quotes',
  'trailing-comma',
  'comment',
  'unquoted-key',
  'literal',
];

const KEYWORDS = [
  'type',
  'enum',
  'const',
  'required',
  'dependentRequired',
  'additional',
  'minLength',
  'maxLength',
  'minimum',
  'maximum',
  'exclusiveMinimum',
  'exclusiveMaximum',
  'multipleOf',
  'minItems',
  'maxItems',
  'minProperties',
  'maxProperties',
  'pattern',
  'format',
  'uniqueItems',
  'anyOf',
  'oneOf',
  'not',
  'if',
];

function issue(code: JsonIssueCode, extra: Partial<JsonIssue> = {}): JsonIssue {
  return { code, offset: 0, length: 1, line: 2, column: 8, ...extra };
}

describe.each(LOCALES)('WorkshopMessages (%s)', (locale) => {
  const m = new WorkshopMessages(locale);

  it('explains every fault of a JSON text', () => {
    for (const code of ISSUES) {
      expect(m.issue(issue(code, { text: 'x', expected: '}' }))).not.toBe('');
      expect(m.issue(issue(code))).not.toBe('');
    }
    expect(m.position(issue('comment'))).toMatch(/2.*8/);
  });

  it('has a sentence for every failure, nothing for a request replaced', () => {
    for (const failure of FAILURES) {
      expect(m.failure(failure), failure.code).not.toBe('');
    }
    expect(m.failure({ code: 'superseded' })).toBe('');
    expect(m.failure({ code: 'invalid-json', issue: issue('comment'), which: 'document' })).toBe(
      m.issue(issue('comment')),
    );
  });

  it('says what Repair changed, and where', () => {
    for (const kind of REPAIRS) {
      expect(m.repair({ kind, count: 2, lines: [1, 4] })).toMatch(/1.*4/);
      expect(m.repair({ kind, count: 1, lines: [3] })).toContain('3');
    }
  });

  it('explains every schema error, even without its details', () => {
    const params = {
      expected: ['string', 'null'],
      actual: 'number',
      values: ['a', 'b'],
      value: 'c',
      key: 'id',
      limit: 3,
      pattern: '^a',
      format: 'email',
    };
    for (const keyword of KEYWORDS) {
      expect(m.schemaIssue({ keyword, params }), keyword).not.toBe('');
      expect(m.schemaIssue({ keyword, params: {} }), keyword).not.toBe('');
    }
  });

  it('counts errors and what is not shown', () => {
    expect(m.errors(1)).not.toBe(m.errors(2));
    expect(m.more(1200)).toMatch(/1.200/);
    expect(m.duplicate('id', [2, 5])).toMatch(/2.*5/);
    expect(m.queryColumn(4)).toContain('4');
    expect(m.type('object')).not.toBe('');
    expect(m.type('unknown-kind')).toBe('unknown-kind');
  });
});

/** Every text a value leads to: strings, and functions called with sample arguments. */
function textsOf(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (typeof value === 'function') {
    const call = value as (...args: unknown[]) => unknown;
    return [...textsOf(call(2, 3)), ...textsOf(call('x', 'y'))];
  }
  if (Array.isArray(value)) return value.flatMap(textsOf);
  if (typeof value === 'object' && value !== null) return Object.values(value).flatMap(textsOf);
  return [];
}

describe('French typography (U11)', () => {
  const m = new WorkshopMessages('fr');
  const written = [
    ...textsOf(texts.fr).filter((text) => !/[{}]/.test(text)),
    ...FAILURES.map((failure) => m.failure(failure)),
    ...ISSUES.map((code) => m.issue(issue(code, { text: 'x', expected: '}' }))),
    m.position(issue('comment')),
    m.duplicate('id', [2, 5]),
    m.queryColumn(4),
    m.schemaPrefix,
  ];

  it('puts a no-break space before a colon, inside guillemets, never a plain one', () => {
    for (const text of written) {
      expect(text, text).not.toMatch(/ [:;!?»]|« /);
    }
  });

  it('writes no backtick, and says what failed', () => {
    for (const text of [...written, ...textsOf(texts.en)]) {
      expect(text, text).not.toContain('`');
    }
    expect(m.failure({ code: 'worker-failed' })).not.toMatch(/mal passé/);
    expect(new WorkshopMessages('en').failure({ code: 'worker-failed' })).not.toMatch(/went wrong/);
  });

  it('counts the TypeScript types, the alias of the root included', () => {
    expect(m.status.types(1)).toBe('1 type');
    expect(m.status.types(3)).toBe('3 types');
    expect(new WorkshopMessages('en').status.types(2)).toBe('2 types');
  });
});

describe('formatSize and formatCount', () => {
  it('write sizes and counts the local way', () => {
    expect(formatSize(612, 'fr')).toBe('612 octets');
    expect(formatSize(612, 'en')).toBe('612 bytes');
    expect(formatSize(14.2 * 1024, 'fr')).toBe('14,2 Ko');
    expect(formatSize(3 * 1024 * 1024, 'en')).toBe('3 MB');
    expect(formatCount(1000, 'en')).toBe('1,000');
  });
});

describe('presetFor', () => {
  it('gives the options of every alias preset', () => {
    for (const name of Object.keys(PRESETS)) {
      expect(presetFor(name)).toBe(PRESETS[name as keyof typeof PRESETS]);
    }
    expect(presetFor('minify').minifyFirst).toBe(true);
    expect(presetFor('schema-validate')).toMatchObject({ tab: 'schema', schemaMode: 'validate' });
  });

  it('refuses a name no alias uses', () => {
    expect(() => presetFor('formatt')).toThrow('Unknown JSON workshop preset: formatt');
  });
});
