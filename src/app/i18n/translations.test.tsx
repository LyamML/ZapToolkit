import { render, screen } from '@testing-library/react';

import { LocaleContext } from './LocaleContext';
import { defineMessages, useMessages } from './translations';

const messages = defineMessages({
  en: { hello: 'Hello', count: (n: number) => `${String(n)} tools` },
  fr: { hello: 'Bonjour', count: (n: number) => `${String(n)} outils` },
});

function Greeting(): React.JSX.Element {
  const t = useMessages(messages);
  return (
    <p>
      {t.hello}, {t.count(3)}
    </p>
  );
}

describe('useMessages', () => {
  it('speaks English outside any language choice', () => {
    render(<Greeting />);

    expect(screen.getByText('Hello, 3 tools')).toBeInTheDocument();
  });

  it('speaks the language of the page', () => {
    render(
      <LocaleContext value="fr">
        <Greeting />
      </LocaleContext>,
    );

    expect(screen.getByText('Bonjour, 3 outils')).toBeInTheDocument();
  });
});

describe('defineMessages', () => {
  it('refuses, at compile time, a language that lacks a text', () => {
    defineMessages({
      en: { a: 'A', b: 'B' },
      // @ts-expect-error: French lacks "b".
      fr: { a: 'A' },
    });
    expect(true).toBe(true);
  });

  it('refuses, at compile time, a text English does not have', () => {
    defineMessages({
      en: { a: 'A' },
      // @ts-expect-error: "z" is not an English text.
      fr: { a: 'A', z: 'Z' },
    });
    expect(true).toBe(true);
  });
});
