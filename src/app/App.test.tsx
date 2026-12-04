import { render, screen } from '@testing-library/react';

import { App } from './App';

describe('App', () => {
  it('shows the site name as the page heading', () => {
    render(<App />);

    expect(screen.getByRole('heading', { level: 1, name: 'zap' })).toBeInTheDocument();
  });

  it('says once, in plain words, that files stay on the device', () => {
    render(<App />);

    expect(screen.getAllByText(/restent sur ton appareil/i)).toHaveLength(1);
  });

  it('has a main landmark for screen readers', () => {
    render(<App />);

    expect(screen.getByRole('main')).toBeInTheDocument();
  });
});
