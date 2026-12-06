import { z } from 'zod';
import { describe, expect, it } from 'vitest';

import { sampleOf } from './testSample';
import { TypeInferrer } from './TypeInferrer';
import { ZOD_DEFAULTS, ZodEmitter } from './ZodEmitter';

/**
 * Runs the generated Zod code, the import and the type lines left out. Test only: the
 * code comes from the emitter under test, never from a user.
 */
function schemaOf(json: string): z.ZodType {
  const emitter = new ZodEmitter();
  const naming = emitter.naming();
  const model = new TypeInferrer(naming.reserved, naming.inference).infer(sampleOf(json), 'Root');
  const code = emitter.emitFiles(model, ZOD_DEFAULTS)[0]?.content ?? '';
  const body = code
    .split('\n')
    .filter((line) => !line.startsWith('import ') && !line.startsWith('export type '))
    .map((line) => line.replace(/^export const /, 'const '))
    .join('\n');
  // eslint-disable-next-line @typescript-eslint/no-implied-eval -- runs the emitter's own output, in a test.
  const build = new Function('z', `${body}\nreturn RootSchema;`) as (zod: typeof z) => z.ZodType;
  return build(z);
}

/** JSON that once gave a schema refusing the JSON it came from (review of lot 1). */
const TRAPS: Readonly<Record<string, string>> = {
  'a date-time with an offset': '{"at": "2026-12-06T10:00:00+01:00"}',
  'a date-time with a fraction and Z': '{"at": "2026-12-06T10:00:00.123456Z"}',
  'an integer past 2^53': '{"id": 9007199254740993}',
  'an integer past 2^63': '{"id": 123456789012345678901234567890}',
  'a uuid without version bits': '{"id": "00000000-0000-0000-0000-000000000001"}',
  'a uuid of version 4': '{"id": "8f14e45f-ceea-467a-9575-6c1b2c3d4e5f"}',
  'an e-mail with %': '{"mail": "a%b@example.com"}',
  'an e-mail with a digit in the last label': '{"mail": "a@example.c0m"}',
  'an e-mail': '{"mail": "jeanne@example.com"}',
  'a url': '{"site": "https://lyamml.fr/a?b=c#d"}',
  'a url on a single host name': '{"site": "http://localhost/x"}',
  'a leap day': '{"day": "2024-02-29"}',
  'nested arrays, nulls and unions': '{"a": [[1, null], [2.5]], "b": [1, "x", null], "c": {}}',
  'a dictionary': '{"users": {"1": {"name": "a"}, "2": {"name": "b", "age": 3}}}',
  'keys a JavaScript object would not keep': '{"__proto__": 1, "constructor": {"a": 1}}',
};

describe('Zod schemas from the emitter', () => {
  it.each(Object.entries(TRAPS))('accept the JSON they come from: %s', (_name, json) => {
    const result = schemaOf(json).safeParse(JSON.parse(json));
    expect(result.error?.issues ?? []).toEqual([]);
  });

  it('accept every item of the array they come from', () => {
    const json = JSON.stringify([
      { id: 1, at: '2026-12-06T10:00:00Z', mail: 'a@example.com' },
      { id: 2, at: '2026-12-06T10:00:00-05:30', mail: 'b.c@example.org', extra: null },
    ]);
    expect(schemaOf(json).safeParse(JSON.parse(json)).success).toBe(true);
  });
});
