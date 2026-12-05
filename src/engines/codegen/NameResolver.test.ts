import { describe, expect, it } from 'vitest';

import { isIdentifier, itemName, pascalCase, singular } from './NameResolver';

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
