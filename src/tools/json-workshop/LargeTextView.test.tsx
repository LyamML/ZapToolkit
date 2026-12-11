import { fireEvent, render, screen } from '@testing-library/react';

import { LargeTextView, VIEW_LINE_HEIGHT } from './LargeTextView';

const TEXT = Array.from({ length: 5000 }, (_, i) => `line ${String(i + 1)}`).join('\n');

describe('LargeTextView', () => {
  it('draws only the lines near the top, with their numbers', () => {
    render(<LargeTextView value={TEXT} label="Output" />);
    const region = screen.getByRole('textbox', { name: 'Output' });
    expect(region).toHaveTextContent('line 1');
    expect(region).not.toHaveTextContent('line 4000');
    expect(region.querySelectorAll('pre')).toHaveLength(2);
  });

  it('draws the lines in view after a scroll', () => {
    render(<LargeTextView value={TEXT} label="Output" />);
    const region = screen.getByRole('textbox', { name: 'Output' });
    region.scrollTop = 3000 * VIEW_LINE_HEIGHT;
    fireEvent.scroll(region);
    expect(region).toHaveTextContent('line 3001');
    expect(region).not.toHaveTextContent('line 1\n');
  });

  it('keeps the whole height so the scrollbar is right', () => {
    const { container } = render(<LargeTextView value={TEXT} label="Output" />);
    const inner = container.querySelector<HTMLElement>('.json-code-inner');
    expect(inner?.style.height).toBe(`${String(5000 * VIEW_LINE_HEIGHT + 20)}px`);
  });

  it('shows the end of the text, last line without a newline', () => {
    render(<LargeTextView value={TEXT} label="Output" />);
    const region = screen.getByRole('textbox', { name: 'Output' });
    region.scrollTop = 4999 * VIEW_LINE_HEIGHT;
    fireEvent.scroll(region);
    expect(region).toHaveTextContent('line 5000');
  });
});
