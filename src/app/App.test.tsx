import { act, render, screen } from '@testing-library/react';
import { lazy } from 'react';

import { navigate } from './router/router';
import { ToolRegistry } from './registry/ToolRegistry';
import { App } from './App';

function FakeTool({ alias }: { alias: { title: string } }): React.JSX.Element {
  return <h1>{alias.title}</h1>;
}

const registry = new ToolRegistry([
  {
    id: 'fake',
    aliases: [
      {
        slug: 'fake',
        path: '/test/outil',
        title: 'Outil de test',
        description: 'Sert aux tests.',
        preset: 'x',
      },
    ],
    keywords: [],
    page: lazy(() => Promise.resolve({ default: FakeTool })),
  },
]);

describe('App', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/');
  });

  it('shows the site name as the page heading', () => {
    render(<App registry={registry} />);

    expect(screen.getByRole('heading', { level: 1, name: 'zap' })).toBeInTheDocument();
  });

  it('says once, in plain words, that files stay on the device', () => {
    render(<App registry={registry} />);

    expect(screen.getAllByText(/restent sur ton appareil/i)).toHaveLength(1);
  });

  it('has a main landmark for screen readers', () => {
    render(<App registry={registry} />);

    expect(screen.getByRole('main')).toBeInTheDocument();
  });

  it('links to every entry point of the tools', () => {
    render(<App registry={registry} />);

    expect(screen.getByRole('link', { name: /Outil de test/ })).toHaveAttribute(
      'href',
      '/test/outil',
    );
  });

  it('opens a tool page from its address and names the browser tab after it', async () => {
    render(<App registry={registry} />);

    act(() => {
      navigate('/test/outil');
    });

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Outil de test' }),
    ).toBeInTheDocument();
    expect(document.title).toBe('Outil de test – zap');
    expect(screen.getByRole('main')).toHaveFocus();
  });

  it('says when an address leads nowhere', () => {
    window.history.replaceState(null, '', '/nulle-part');

    render(<App registry={registry} />);

    expect(screen.getByRole('heading', { level: 1, name: 'Page introuvable' })).toBeInTheDocument();
  });

  it('uses the real tool registry by default', () => {
    render(<App />);

    expect(screen.getByRole('link', { name: /Fusionner des PDF/ })).toHaveAttribute(
      'href',
      '/pdf/fusionner',
    );
  });
});
