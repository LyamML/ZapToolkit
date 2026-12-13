import { describe, expect, it } from 'vitest';

import { ENCODER_ALIASES, presetOf } from './aliases';

describe('encoder aliases', () => {
  it('has the 16 aliases of the backlog and the 3 inverse directions, under one page', () => {
    expect(ENCODER_ALIASES).toHaveLength(20);
    const slugs = ENCODER_ALIASES.map((alias) => alias.slug);
    const paths = ENCODER_ALIASES.map((alias) => alias.path);
    expect(new Set(slugs).size).toBe(slugs.length);
    expect(new Set(paths).size).toBe(paths.length);
    expect(paths[0]).toBe('/developer/encode');
    for (const path of paths) expect(path.startsWith('/developer/encode')).toBe(true);
  });

  it('presets a coding, a direction and a tab for every alias', () => {
    for (const alias of ENCODER_ALIASES) expect(presetOf(alias.preset)).toBeDefined();
    expect(presetOf('octal:decode')).toEqual({
      codec: 'octal',
      direction: 'decode',
      tab: 'text',
      dataUri: false,
    });
    expect(presetOf('base64:encode:file-uri')).toEqual({
      codec: 'base64',
      direction: 'encode',
      tab: 'file',
      dataUri: true,
    });
    expect(presetOf('base64:decode:file')).toMatchObject({ tab: 'file', dataUri: false });
    expect(presetOf('rot13:decode')).toMatchObject({ direction: 'encode' });
  });

  it('refuses an unknown preset, and a file for another coding than Base64', () => {
    expect(presetOf(undefined)).toBeUndefined();
    expect(presetOf('morse:encode')).toBeUndefined();
    expect(presetOf('hex:sideways')).toBeUndefined();
    expect(presetOf('hex:encode:file')).toBeUndefined();
    expect(presetOf('base64:encode:folder')).toBeUndefined();
  });
});
