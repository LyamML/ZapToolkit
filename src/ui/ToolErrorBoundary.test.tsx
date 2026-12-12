import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { ToolErrorBoundary } from './ToolErrorBoundary';

function Broken(): React.JSX.Element {
  throw new RangeError('out of range');
}

const TEXTS = { message: 'This tool stopped on an error.', reload: 'Reload the page' };

describe('ToolErrorBoundary', () => {
  beforeEach(() => {
    // React reports the caught error on the console: expected here.
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows its children when nothing goes wrong', () => {
    render(
      <ToolErrorBoundary resetKey="/a" {...TEXTS}>
        <p>The tool</p>
      </ToolErrorBoundary>,
    );
    expect(screen.getByText('The tool')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('replaces a tool that throws by a short message, the page around it kept', () => {
    render(
      <>
        <nav>Shell</nav>
        <ToolErrorBoundary resetKey="/a" {...TEXTS}>
          <Broken />
        </ToolErrorBoundary>
      </>,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('This tool stopped on an error.');
    expect(screen.getByText('Shell')).toBeInTheDocument();
  });

  it('reloads the page on demand', async () => {
    const reload = vi.fn();
    const location = window.location;
    Object.defineProperty(window, 'location', { value: { reload }, configurable: true });
    try {
      render(
        <ToolErrorBoundary resetKey="/a" {...TEXTS}>
          <Broken />
        </ToolErrorBoundary>,
      );
      await userEvent.click(screen.getByRole('button', { name: 'Reload the page' }));
      expect(reload).toHaveBeenCalled();
    } finally {
      Object.defineProperty(window, 'location', { value: location, configurable: true });
    }
  });

  it('starts afresh on another page', () => {
    const { rerender } = render(
      <ToolErrorBoundary resetKey="/a" {...TEXTS}>
        <Broken />
      </ToolErrorBoundary>,
    );
    expect(screen.getByRole('alert')).toBeInTheDocument();
    rerender(
      <ToolErrorBoundary resetKey="/b" {...TEXTS}>
        <p>Another tool</p>
      </ToolErrorBoundary>,
    );
    expect(screen.getByText('Another tool')).toBeInTheDocument();
  });
});
