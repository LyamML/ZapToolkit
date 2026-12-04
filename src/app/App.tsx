import { ZapIcon } from '../ui/ZapIcon';

export function App(): React.JSX.Element {
  return (
    <>
      <header className="site-header">
        <a className="brand" href="/" aria-label="zap, accueil">
          <ZapIcon size={32} />
          <span className="brand-name" aria-hidden="true">
            zap
          </span>
        </a>
      </header>
      <main className="home">
        <h1 className="home-title">zap</h1>
        <p className="home-lead">
          Des outils du quotidien pour tes PDF, images et données. Tes fichiers restent sur ton
          appareil.
        </p>
      </main>
    </>
  );
}
