import { toolRegistry } from '../../tools';
import { catalog } from '../catalog/catalogData';
import {
  SMALL_CARDS_WITHOUT_LINE,
  MOST_USED,
  PRIVACY_TOOLS,
  QUICK_ACCESS,
  SHOWCASES,
} from './homeContent';

describe('home page content', () => {
  const ids = [
    ...QUICK_ACCESS,
    ...PRIVACY_TOOLS,
    ...MOST_USED.map((item) => item.tool),
    ...SHOWCASES.flatMap((showcase) => [...showcase.featured, ...showcase.others]),
    ...SMALL_CARDS_WITHOUT_LINE,
  ];

  it.each(ids)('names a tool of the catalogue: %s', (id) => {
    expect(catalog.findTool(id)).toBeDefined();
  });

  it('puts forward families of the catalogue only', () => {
    for (const showcase of SHOWCASES) {
      expect(catalog.findCategory(showcase.family)).toBeDefined();
    }
  });

  it('lists each tool once in quick access', () => {
    expect(new Set(QUICK_ACCESS).size).toBe(QUICK_ACCESS.length);
  });

  it('leads each alias of the most used tools to a page of that tool', () => {
    for (const item of MOST_USED) {
      if (item.path !== undefined) {
        expect(toolRegistry.resolve(item.path)?.tool.id, item.path).toBe(item.tool);
      }
    }
  });
});
