import { Suspense, useEffect, useRef } from 'react';

import { toolRegistry } from '../tools';
import { ZapIcon } from '../ui/ZapIcon';
import type { ToolRegistry } from './registry/ToolRegistry';
import { Link } from './router/Link';
import { usePathname } from './router/router';

const SITE_NAME = 'zap';

function Home({ registry }: { readonly registry: ToolRegistry }): React.JSX.Element {
  return (
    <div className="home">
      <h1 className="home-title">zap</h1>
      <p className="home-lead">
        Des outils du quotidien pour tes PDF, images et données. Tes fichiers restent sur ton
        appareil.
      </p>
      <section className="home-section" aria-labelledby="home-pdf">
        <h2 id="home-pdf">PDF</h2>
        <ul className="tool-links">
          {registry.tools.flatMap((tool) =>
            tool.aliases.map((alias) => (
              <li key={alias.slug}>
                <Link to={alias.path} className="tool-link">
                  <span className="tool-link-title">{alias.title}</span>
                  <span className="tool-link-text">{alias.description}</span>
                </Link>
              </li>
            )),
          )}
        </ul>
      </section>
    </div>
  );
}

function NotFound(): React.JSX.Element {
  return (
    <div className="home">
      <h1>Page introuvable</h1>
      <p>
        Cette adresse ne mène à aucun outil. <Link to="/">Retour à l’accueil</Link>
      </p>
    </div>
  );
}

interface AppProps {
  readonly registry?: ToolRegistry;
}

export function App({ registry = toolRegistry }: AppProps): React.JSX.Element {
  const pathname = usePathname();
  const main = useRef<HTMLElement>(null);
  const firstRender = useRef(true);
  const match = registry.resolve(pathname);
  const isHome = pathname === '/';

  useEffect(() => {
    document.title = match === undefined ? SITE_NAME : `${match.alias.title} – ${SITE_NAME}`;
  }, [match]);

  // After a navigation, move focus to the new page so screen readers announce it.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    main.current?.focus();
  }, [pathname]);

  let content: React.JSX.Element;
  if (match !== undefined) {
    const Page = match.tool.page;
    content = (
      <Suspense fallback={<p className="loading">Chargement de l’outil…</p>}>
        <Page alias={match.alias} />
      </Suspense>
    );
  } else {
    content = isHome ? <Home registry={registry} /> : <NotFound />;
  }

  return (
    <>
      <a className="skip-link" href="#contenu">
        Aller au contenu
      </a>
      <header className="site-header">
        <Link to="/" className="brand">
          <ZapIcon size={32} />
          <span className="brand-name">zap</span>
          <span className="visually-hidden">, accueil</span>
        </Link>
      </header>
      <main id="contenu" ref={main} tabIndex={-1}>
        {content}
      </main>
    </>
  );
}
