import { TextContent } from './TextContent';

describe('TextContent', () => {
  it('encodes the text exactly as typed', () => {
    const content = new TextContent({ text: 'https://exemple.fr/a?b=c d' });

    expect(content.kind).toBe('text');
    expect(content.toText()).toBe('https://exemple.fr/a?b=c d');
    expect(content.validate()).toEqual([]);
  });

  it('reports nothing for an empty text: emptiness is the payload’s concern', () => {
    expect(new TextContent({ text: '' }).validate()).toEqual([]);
  });
});
