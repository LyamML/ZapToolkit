import { ContentLines } from './ContentLines';

describe('ContentLines', () => {
  it('joins lines with CRLF, and ends every line of a file with CRLF', () => {
    expect(ContentLines.join(['A:1', 'B:2'])).toBe('A:1\r\nB:2');
    expect(ContentLines.file(['A:1', 'B:2'])).toBe('A:1\r\nB:2\r\n');
  });

  it.each(['A:1\r\nB:2', 'A:1\nB:2', 'A:1\rB:2'])(
    'refuses a logical line holding a line break, the last guard against injection: %j',
    (line) => {
      expect(() => ContentLines.join([line])).toThrow(RangeError);
      expect(() => ContentLines.file(['BEGIN:X', line])).toThrow(RangeError);
    },
  );

  it('reads a property line, group and parameters included', () => {
    expect(ContentLines.parse('item1.tel;type=cell:06')).toEqual({
      name: 'TEL',
      params: ['TYPE=CELL'],
      value: '06',
    });
    expect(ContentLines.parse('no colon')).toBeUndefined();
  });
});
