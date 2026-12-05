import { Icon, type IconName } from '../../ui/icons';
import { ZapIcon } from '../../ui/ZapIcon';
import type { Catalog, CatalogCategory } from '../catalog/Catalog';
import { Link } from '../router/Link';
import { REPOSITORY } from '../shell/release';
import { HeroDrop } from './HeroDrop';
import { DESCRIPTIONS, MOST_USED, PRIVACY_TOOLS, QUICK_ACCESS, type Showcase } from './homeContent';
import { ToolCard } from './ToolCard';
import { ToolIcon } from './ToolIcon';

/** Top of the home page: what Zap does, and the drop zone. */
export function HomeHero({
  toolCount,
  onFiles,
}: {
  readonly toolCount: number;
  readonly onFiles: (files: File[]) => string | undefined;
}): React.JSX.Element {
  return (
    <section className="hero" aria-labelledby="accueil-titre">
      <div className="hero-text">
        <span className="hero-pill">
          <ZapIcon size={18} />
          {toolCount} outils, dans ton navigateur
        </span>
        <h1 id="accueil-titre" className="display-title page-title-large">
          Qu’est-ce qu’on fait de <mark className="highlight">ce fichier</mark> ?
        </h1>
        <p className="hero-lead">
          Images, PDF, données, texte, code.{' '}
          <strong>Tout est traité ici, dans ton navigateur</strong> : tes fichiers ne partent sur
          aucun serveur.
        </p>
        <div className="hero-actions">
          <a className="btn btn-ink" href="#familles">
            Voir les {toolCount} outils
          </a>
          <a className="btn btn-ghost" href="#a-propos">
            Qui fait Zap ?
          </a>
        </div>
      </div>
      <div className="hero-drop-wrap">
        <HeroDrop onFiles={onFiles} />
      </div>
    </section>
  );
}

const PROMISES: readonly { title: string; text: string; icon: IconName }[] = [
  {
    title: 'Rien n’est envoyé',
    text: 'Le fichier est lu par cet onglet et traité avec les outils du navigateur.',
    icon: 'no-upload',
  },
  {
    title: 'Pas de compte',
    text: 'Rien à créer, aucun suivi de tes fichiers.',
    icon: 'no-account',
  },
  {
    title: 'Aucun service extérieur',
    text: 'Pas d’IA en ligne, pas de serveur de calcul : le serveur n’envoie que le site.',
    icon: 'lock',
  },
];

/** "Comment ça marche": why files stay on the device, and the tools that protect privacy. */
export function HowItWorks({ catalog }: { readonly catalog: Catalog }): React.JSX.Element {
  const tools = catalog.findTools(PRIVACY_TOOLS);
  return (
    <section className="how" aria-labelledby="comment">
      <div className="how-main">
        <span className="eyebrow">
          <span className="eyebrow-tag">Comment ça marche</span>
        </span>
        <h2 id="comment" className="display-title band-title">
          Tes fichiers restent sur <mark className="highlight">ton appareil.</mark>
        </h2>
        <ul className="how-points">
          {PROMISES.map(({ title, text, icon }) => (
            <li key={title}>
              <span className="how-point-icon">
                <Icon name={icon} size={22} />
              </span>
              <span>
                <strong>{title}</strong>
                <span>{text}</span>
              </span>
            </li>
          ))}
        </ul>
        <details className="how-check">
          <summary className="btn btn-ink">Comment le vérifier</summary>
          <p>
            Ouvre les outils de développement du navigateur (touche F12), onglet Réseau, puis traite
            un fichier : aucune requête ne part avec son contenu.
          </p>
        </details>
      </div>
      <div className="how-tools">
        <p className="how-tools-title">Outils pour ta vie privée</p>
        <ul>
          {tools.map((entry) => (
            <li key={entry.tool.id}>
              <ToolCard entry={entry} className="how-tool">
                <span className="tool-card-text">
                  <strong>{entry.tool.name}</strong>
                  <span>{DESCRIPTIONS[entry.tool.id]}</span>
                </span>
              </ToolCard>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** A section title with an optional link on the right. */
export function SectionHead({
  id,
  title,
  children,
}: {
  readonly id: string;
  readonly title: string;
  readonly children?: React.ReactNode;
}): React.JSX.Element {
  return (
    <div className="section-head">
      <h2 id={id} className="display-title section-title">
        {title}
      </h2>
      {children}
    </div>
  );
}

export function QuickAccess({ catalog }: { readonly catalog: Catalog }): React.JSX.Element {
  return (
    <section className="home-section" aria-labelledby="acces-rapide">
      <SectionHead id="acces-rapide" title="Accès rapide" />
      <ul className="quick-grid">
        {catalog.findTools(QUICK_ACCESS).map((entry) => (
          <li key={entry.tool.id}>
            <ToolCard entry={entry} className="quick-card" />
          </li>
        ))}
      </ul>
    </section>
  );
}

/** "Les plus utilisés": Jellykit's list until Zap has its own figures (D-035). */
export function MostUsed({ catalog }: { readonly catalog: Catalog }): React.JSX.Element {
  const rows = MOST_USED.flatMap((item) => {
    const entry = catalog.findTool(item.tool);
    return entry === undefined ? [] : [{ item, entry }];
  });
  return (
    <section className="home-section" aria-labelledby="plus-utilises">
      <SectionHead id="plus-utilises" title="Les plus utilisés" />
      <ol className="most-used">
        {rows.map(({ item, entry }, index) => (
          <li key={item.label}>
            <ToolCard
              entry={entry}
              className="most-used-row"
              iconSize="small"
              {...(item.path === undefined ? {} : { to: item.path })}
            >
              <span className="most-used-rank" aria-hidden="true">
                {String(index + 1).padStart(2, '0')}
              </span>
              <span className="tool-card-text">
                <strong>{item.label}</strong>
                <span>
                  {item.label === entry.tool.name
                    ? entry.category.name
                    : `${entry.category.name} · ${entry.tool.name}`}
                </span>
              </span>
            </ToolCard>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function FamilyGrid({ catalog }: { readonly catalog: Catalog }): React.JSX.Element {
  return (
    <section className="home-section" aria-labelledby="familles">
      <SectionHead id="familles" title={`Les ${String(catalog.toolCount)} outils, par famille`} />
      <ul className="family-grid">
        {catalog.categories.map((category) => (
          <li key={category.id}>
            <Link to={category.path} className="family-card">
              <span className="family-card-top">
                <ToolIcon icon={category.icon} tint={category.tint} />
                <span className="family-card-count">{category.tools.length}</span>
              </span>
              <strong>{category.name}</strong>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** A family put forward: its best tools, then a link to all of them. */
export function FamilyShowcase({
  catalog,
  category,
  showcase,
  number,
}: {
  readonly catalog: Catalog;
  readonly category: CatalogCategory;
  readonly showcase: Showcase;
  readonly number: number;
}): React.JSX.Element {
  const count = category.tools.length;
  const titleId = `vitrine-${category.id}`;
  return (
    <section
      className={`showcase${showcase.filled ? ` showcase-filled tint-${category.tint}` : ''}`}
      aria-labelledby={titleId}
    >
      <div className="showcase-head">
        <div className="showcase-intro">
          <span className="eyebrow">
            <span className="eyebrow-tag">{String(number).padStart(2, '0')}</span>
            {category.name}
          </span>
          <h2 id={titleId} className="display-title showcase-title">
            {showcase.title}
          </h2>
          <p>{showcase.line}</p>
        </div>
        <Link to={category.path} className="showcase-count">
          <span>
            <strong>{count}</strong>
            <span>outils</span>
          </span>
          <span className="showcase-count-arrow">
            <Icon name="arrow-right" size={20} />
          </span>
        </Link>
      </div>
      <ul className="showcase-featured">
        {catalog.findTools(showcase.featured).map((entry) => (
          <li key={entry.tool.id}>
            <ToolCard entry={entry} className="featured-card" iconSize="regular">
              <span className="tool-card-text">
                <strong>{entry.tool.name}</strong>
                <span>{DESCRIPTIONS[entry.tool.id]}</span>
              </span>
            </ToolCard>
          </li>
        ))}
      </ul>
      <ul className="showcase-others">
        {catalog.findTools(showcase.others).map((entry) => (
          <li key={entry.tool.id}>
            <ToolCard entry={entry} className="small-card" iconSize="small">
              <span className="tool-card-text">
                <strong>{entry.tool.name}</strong>
                {DESCRIPTIONS[entry.tool.id] !== undefined && (
                  <span>{DESCRIPTIONS[entry.tool.id]}</span>
                )}
              </span>
            </ToolCard>
          </li>
        ))}
        <li>
          <Link to={category.path} className="small-card small-card-all">
            Les {count} outils {category.name}
            <Icon name="arrow-right" size={18} />
          </Link>
        </li>
      </ul>
    </section>
  );
}

/** Who makes Zap, with a link to the author's site and to the code. */
export function AuthorCard(): React.JSX.Element {
  return (
    <section className="author" aria-labelledby="a-propos">
      <span className="author-avatar" aria-hidden="true">
        L
      </span>
      <div className="author-text">
        <h2 id="a-propos" className="display-title section-title">
          Fait par LyamML
        </h2>
      </div>
      <div className="author-links">
        <a className="btn btn-ink" href="https://lyamml.fr">
          En voir plus
        </a>
        <a className="btn btn-ghost" href={REPOSITORY}>
          Code source
        </a>
      </div>
    </section>
  );
}
