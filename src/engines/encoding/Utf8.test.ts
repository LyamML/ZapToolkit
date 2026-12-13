import { describe, expect, it } from 'vitest';

import {
  Utf8,
  countCodePoints,
  countInvisible,
  countLoneSurrogates,
  isInvisible,
  positionOf,
} from './Utf8';

describe('Utf8', () => {
  it('writes the UTF-8 of a text', () => {
    expect([...Utf8.encode('é€😀').bytes]).toEqual([
      0xc3, 0xa9, 0xe2, 0x82, 0xac, 0xf0, 0x9f, 0x98, 0x80,
    ]);
    expect(Utf8.encode('a').loneSurrogates).toBe(0);
  });

  it('counts the half surrogates that become U+FFFD', () => {
    const lone = Utf8.encode('a\ud83db\ude00');
    expect(lone.loneSurrogates).toBe(2);
    expect([...lone.bytes]).toEqual([0x61, 0xef, 0xbf, 0xbd, 0x62, 0xef, 0xbf, 0xbd]);
    expect(countLoneSurrogates('😀')).toBe(0);
  });

  it('measures a text without writing it', () => {
    for (const text of ['', 'a', 'é', '€', '😀', 'Café crème à 2 € ✓', '\ud83d', 'x\ude00y']) {
      expect(Utf8.length(text)).toBe(new TextEncoder().encode(text).length);
    }
  });

  it('reads strict UTF-8, BOM kept', () => {
    expect(Utf8.decodeStrict(new Uint8Array([0xef, 0xbb, 0xbf, 0x61]))).toEqual({
      ok: true,
      text: '﻿a',
    });
    expect(Utf8.decodeStrict(new Uint8Array([0, 0x61]))).toEqual({ ok: true, text: '\0a' });
  });

  it('finds the first byte that breaks UTF-8 (E3)', () => {
    expect(Utf8.decodeStrict(new Uint8Array([0xff, 0xfe, 0xfd]))).toEqual({ ok: false, byte: 1 });
    expect(Utf8.decodeStrict(new Uint8Array([0x61, 0xc3, 0x41]))).toEqual({ ok: false, byte: 2 });
    expect(Utf8.decodeStrict(new Uint8Array([0x61, 0x62, 0xe2, 0x82]))).toEqual({
      ok: false,
      byte: 3,
    });
    expect(Utf8.decodeStrict(new Uint8Array([0x61, 0x80]))).toEqual({ ok: false, byte: 2 });
    expect(Utf8.decodeStrict(new Uint8Array([0xf0, 0x9f, 0x98, 0x80, 0xc0]))).toEqual({
      ok: false,
      byte: 5,
    });
  });
});

describe('positions', () => {
  it('counts characters, an emoji once', () => {
    expect(countCodePoints('a😀b')).toBe(3);
    expect(countCodePoints('\ud83d')).toBe(1);
    expect(positionOf('a😀b$', 4)).toBe(4);
    expect(positionOf('abc', 0)).toBe(1);
  });
});

describe('invisible characters', () => {
  it('notes controls, bidi marks and zero-width characters (Trojan Source)', () => {
    expect(isInvisible('‮')).toBe(true);
    expect(isInvisible('​')).toBe(true);
    expect(isInvisible('\0')).toBe(true);
    expect(isInvisible('﻿')).toBe(true);
  });

  it('leaves line breaks, tabs, spaces and letters alone', () => {
    for (const char of ['\n', '\r', '\t', ' ', ' ', ' ', 'é', 'a', '😀']) {
      expect(isInvisible(char)).toBe(false);
    }
    expect(countInvisible('a‮b​c\n')).toBe(2);
  });
});
