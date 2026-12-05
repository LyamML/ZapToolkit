import { lazy } from 'react';

import { ToolRegistry, type ToolDefinition } from './ToolRegistry';

const page = lazy(() => Promise.reject(new Error('not loaded in tests')));

const organizer: ToolDefinition = {
  id: 'pdf-organizer',
  aliases: [
    {
      slug: 'pdf-organizer',
      path: '/pdf/organize',
      title: { en: 'Organize a PDF', fr: 'Organiser un PDF' },
      description: { en: 'd', fr: 'd' },
      preset: 'organize',
    },
    {
      slug: 'pdf-merge',
      path: '/pdf/merge',
      title: { en: 'Merge PDF files', fr: 'Fusionner des PDF' },
      description: { en: 'd', fr: 'd' },
      preset: 'merge',
    },
  ],
  keywords: ['pdf-reorder'],
  page,
};

describe('ToolRegistry', () => {
  const registry = new ToolRegistry([organizer]);

  it('finds a tool by the path of its main page', () => {
    const match = registry.resolve('/pdf/organize');

    expect(match?.tool.id).toBe('pdf-organizer');
    expect(match?.alias.preset).toBe('organize');
  });

  it('finds a tool by the path of an alias, with that alias preset', () => {
    expect(registry.resolve('/pdf/merge')?.alias.slug).toBe('pdf-merge');
  });

  it('ignores a trailing slash and letter case', () => {
    expect(registry.resolve('/PDF/Merge/')?.alias.slug).toBe('pdf-merge');
  });

  it('returns nothing for an unknown path', () => {
    expect(registry.resolve('/pdf/unknown')).toBeUndefined();
  });

  it('lists the tools with their main alias first', () => {
    expect(registry.tools.map((tool) => tool.aliases[0]?.slug)).toEqual(['pdf-organizer']);
  });

  it('refuses two aliases with the same path', () => {
    const clash: ToolDefinition = { ...organizer, id: 'other' };

    expect(() => new ToolRegistry([organizer, clash])).toThrow(/already used/);
  });

  it('refuses a tool without any alias', () => {
    expect(() => new ToolRegistry([{ ...organizer, aliases: [] }])).toThrow(/no alias/);
  });
});
