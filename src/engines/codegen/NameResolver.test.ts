import { describe, expect, it } from 'vitest';

import {
  isIdentifier,
  itemName,
  MemberNamer,
  memberName,
  NameRegistry,
  packageSegments,
  pascalCase,
  RESERVED_MEMBERS,
  RESERVED_NAMES,
  singular,
  WINDOWS_DEVICE_NAMES,
  words,
  MAX_IDENTIFIER,
} from './NameResolver';

describe('isIdentifier', () => {
  it.each(['name', '_id', '$ref', 'a1'])('accepts %s', (name) => {
    expect(isIdentifier(name)).toBe(true);
  });

  it.each(['first-name', '1st', '', 'a b', 'é'])('refuses %j', (name) => {
    expect(isIdentifier(name)).toBe(false);
  });
});

describe('pascalCase', () => {
  it.each([
    ['first-name', 'FirstName'],
    ['first_name', 'FirstName'],
    ['firstName', 'FirstName'],
    ['données', 'Donnees'],
    ['1st', '_1st'],
    ['user id', 'UserId'],
  ])('turns %j into %j', (key, expected) => {
    expect(pascalCase(key)).toBe(expected);
  });

  it('falls back when nothing is left', () => {
    expect(pascalCase('---')).toBe('Item');
    expect(pascalCase('', 'Root')).toBe('Root');
  });
});

describe('singular', () => {
  it.each([
    ['Categories', 'Category'],
    ['Boxes', 'Box'],
    ['Matches', 'Match'],
    ['Tools', 'Tool'],
  ])('turns %s into %s', (plural, expected) => {
    expect(singular(plural)).toBe(expected);
  });

  it.each(['Address', 'Status', 'Data', 'S'])('leaves %s alone', (name) => {
    expect(singular(name)).toBeUndefined();
  });
});

describe('itemName', () => {
  it('uses the singular of the key', () => {
    expect(itemName('tools')).toBe('Tool');
  });

  it('adds Item when the key is not plural', () => {
    expect(itemName('data')).toBe('DataItem');
  });
});

describe('NameRegistry', () => {
  it('refuses the reserved names of the language, exactly as written', () => {
    const names = new NameRegistry(RESERVED_NAMES.typescript);
    for (const name of ['Error', 'Date', 'Promise', 'JSON', 'interface']) {
      expect(names.isFree(name)).toBe(false);
    }
    expect(names.isFree('Tool')).toBe(true);
    expect(new NameRegistry(RESERVED_NAMES.java).isFree('Optional')).toBe(false);
  });

  it('refuses a name already taken, whatever its case', () => {
    const names = new NameRegistry(new Set());
    names.take('Data');
    expect(names.isFree('DATA')).toBe(false);
    expect(names.isFree('Data2')).toBe(true);
  });
});

describe('words', () => {
  it.each([
    ['released_on', ['released', 'on']],
    ['releasedOn', ['released', 'On']],
    ['HTTPServer', ['HTTP', 'Server']],
    ['user2Id', ['user2', 'Id']],
    ['données-clés', ['donnees', 'cles']],
    ['__proto__', ['proto']],
  ])('cuts %j into %j', (key, expected) => {
    expect(words(key)).toEqual(expected);
  });
});

describe('memberName', () => {
  it.each([
    ['released_on', 'camel', 'releasedOn'],
    ['releasedOn', 'snake', 'released_on'],
    ['first-name', 'pascal', 'FirstName'],
    ['HTTPServer', 'camel', 'httpServer'],
    ['userID', 'camel', 'userID'],
    ['1st', 'camel', 'field1st'],
    ['1st', 'snake', 'field_1st'],
    ['1st', 'pascal', 'Field1st'],
    ['', 'camel', 'field'],
    ['---', 'snake', 'field'],
    ['日本', 'pascal', 'Field'],
  ] as const)('turns %j into a %s name %j', (key, style, expected) => {
    expect(memberName(key, style)).toBe(expected);
  });

  it('keeps nothing of a hostile key but letters and digits', () => {
    const hostile = 'a*/ static { x(); } /*\n\r\u2028\u202e\u2066\u200b"`${b}';
    for (const style of ['camel', 'snake', 'pascal'] as const) {
      expect(memberName(hostile, style)).toMatch(/^[A-Za-z_][A-Za-z0-9_]*$/);
    }
  });
});

describe('MemberNamer', () => {
  it('suffixes a reserved name and numbers a name already given, whatever its case', () => {
    const namer = new MemberNamer('camel', RESERVED_MEMBERS.java);
    expect(namer.name('class')).toBe('class_');
    expect(namer.name('id')).toBe('id');
    expect(namer.name('ID')).toBe('id2');
    expect(namer.name('Id')).toBe('id3');
  });

  it('avoids the names the class already uses', () => {
    const namer = new MemberNamer('pascal', RESERVED_MEMBERS.csharp, ['Name']);
    expect(namer.name('name')).toBe('Name2');
    expect(namer.name('to_string')).toBe('ToString_');
  });
});

describe('packageSegments', () => {
  it('keeps the segments of a package as identifiers', () => {
    expect(packageSegments('fr.lyamml.zap', RESERVED_MEMBERS.java)).toEqual([
      'fr',
      'lyamml',
      'zap',
    ]);
  });

  it('never gives a path that climbs out of the ZIP', () => {
    expect(packageSegments('..;/x', RESERVED_MEMBERS.java)).toEqual(['x']);
    expect(packageSegments('/etc/../passwd.é1', RESERVED_MEMBERS.java)).toEqual([
      'etc',
      'passwd',
      'e1',
    ]);
    expect(packageSegments('', RESERVED_MEMBERS.java)).toEqual([]);
  });

  it('suffixes keywords and prefixes digits', () => {
    expect(packageSegments('com.class.1x', RESERVED_MEMBERS.java)).toEqual([
      'com',
      'class_',
      '_1x',
    ]);
  });
});

describe('NameRegistry with file names', () => {
  it('refuses Windows device names whatever their case', () => {
    const names = new NameRegistry(new Set(), WINDOWS_DEVICE_NAMES);
    expect(names.isFree('Con')).toBe(false);
    expect(names.isFree('COM1')).toBe(false);
    expect(names.isFree('Console')).toBe(true);
  });

  it('knows the reserved names of every language', () => {
    expect(RESERVED_NAMES.kotlin.has('Any')).toBe(true);
    expect(RESERVED_NAMES.csharp.has('Guid')).toBe(true);
    expect(RESERVED_NAMES.python.has('None')).toBe(true);
    expect(RESERVED_NAMES.go.has('struct')).toBe(true);
  });
});

describe('identifier length', () => {
  it('cuts type and field names at 64 characters, a number keeping them apart', () => {
    const long = 'word'.repeat(50);
    expect(pascalCase(long)).toHaveLength(MAX_IDENTIFIER);
    expect(memberName(long, 'camel')).toHaveLength(MAX_IDENTIFIER);
    const namer = new MemberNamer('camel', new Set());
    const first = namer.name(`${long}a`);
    const second = namer.name(`${long}b`);
    expect(first).toHaveLength(MAX_IDENTIFIER);
    expect(second).toBe(`${first}2`);
  });
});
