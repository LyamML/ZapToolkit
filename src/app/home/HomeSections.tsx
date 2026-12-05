import { Icon, type IconName } from '../../ui/icons';
import { ZapIcon } from '../../ui/ZapIcon';
import type { Catalog, CatalogCategory } from '../catalog/Catalog';
import { useLocale } from '../i18n/LocaleContext';
import { defineMessages, useMessages } from '../i18n/translations';
import { Link } from '../router/Link';
import { REPOSITORY } from '../shell/release';
import { HeroDrop } from './HeroDrop';
import { DESCRIPTIONS, MOST_USED, PRIVACY_TOOLS, QUICK_ACCESS, type Showcase } from './homeContent';
import { ToolCard } from './ToolCard';
import { ToolIcon } from './ToolIcon';

interface PrivacyPromise {
  readonly title: string;
  readonly text: string;
  readonly icon: IconName;
}

const messages = defineMessages({
  en: {
    pill: (count: number) => `${String(count)} tools, in your browser`,
    titleStart: 'What shall we do with ',
    titleMark: 'this file',
    titleEnd: '?',
    lead: 'Images, PDF, data, text, code. ',
    leadStrong: 'Everything is processed here, in your browser',
    leadEnd: ': your files go to no server.',
    seeAll: (count: number) => `See the ${String(count)} tools`,
    whoMakesZap: 'Who makes Zap?',
    howItWorks: 'How it works',
    howTitle: 'Your files stay on ',
    howTitleMark: 'your device.',
    promises: [
      {
        title: 'Nothing is uploaded',
        text: 'The file is read by this tab and processed with the browser’s own tools.',
        icon: 'no-upload',
      },
      {
        title: 'No account',
        text: 'Nothing to sign up for, no tracking of your files.',
        icon: 'no-account',
      },
      {
        title: 'No outside service',
        text: 'No online AI, no processing server: the server only sends the site.',
        icon: 'lock',
      },
    ] as readonly PrivacyPromise[],
    howToCheck: 'How to check',
    howToCheckText:
      'Open the browser’s developer tools (F12 key), Network tab, then process a file: no request leaves with its content.',
    privacyTools: 'Tools for your privacy',
    quickAccess: 'Quick access',
    mostUsed: 'Most used',
    families: (count: number) => `The ${String(count)} tools, by family`,
    tools: 'tools',
    allTools: (count: number, family: string) => `All ${String(count)} ${family} tools`,
    madeBy: 'Made by LyamML',
    seeMore: 'See more',
    sourceCode: 'Source code',
  },
  fr: {
    pill: (count: number) => `${String(count)} outils, dans ton navigateur`,
    titleStart: 'Qu’est-ce qu’on fait de ',
    titleMark: 'ce fichier',
    titleEnd: ' ?',
    lead: 'Images, PDF, données, texte, code. ',
    leadStrong: 'Tout est traité ici, dans ton navigateur',
    leadEnd: ' : tes fichiers ne partent sur aucun serveur.',
    seeAll: (count: number) => `Voir les ${String(count)} outils`,
    whoMakesZap: 'Qui fait Zap ?',
    howItWorks: 'Comment ça marche',
    howTitle: 'Tes fichiers restent sur ',
    howTitleMark: 'ton appareil.',
    promises: [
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
    ],
    howToCheck: 'Comment le vérifier',
    howToCheckText:
      'Ouvre les outils de développement du navigateur (touche F12), onglet Réseau, puis traite un fichier : aucune requête ne part avec son contenu.',
    privacyTools: 'Outils pour ta vie privée',
    quickAccess: 'Accès rapide',
    mostUsed: 'Les plus utilisés',
    families: (count: number) => `Les ${String(count)} outils, par famille`,
    tools: 'outils',
    allTools: (count: number, family: string) => `Les ${String(count)} outils ${family}`,
    madeBy: 'Fait par LyamML',
    seeMore: 'En voir plus',
    sourceCode: 'Code source',
  },
});

/** Top of the home page: what Zap does, and the drop zone. */
export function HomeHero({
  toolCount,
  onFiles,
}: {
  readonly toolCount: number;
  readonly onFiles: (files: File[]) => string | undefined;
}): React.JSX.Element {
  const t = useMessages(messages);
  return (
    <section className="hero" aria-labelledby="home-title">
      <div className="hero-text">
        <span className="hero-pill">
          <ZapIcon size={18} />
          {t.pill(toolCount)}
        </span>
        <h1 id="home-title" className="display-title page-title-large">
          {t.titleStart}
          <mark className="highlight">{t.titleMark}</mark>
          {t.titleEnd}
        </h1>
        <p className="hero-lead">
          {t.lead}
          <strong>{t.leadStrong}</strong>
          {t.leadEnd}
        </p>
        <div className="hero-actions">
          <a className="btn btn-ink" href="#families">
            {t.seeAll(toolCount)}
          </a>
          <a className="btn btn-ghost" href="#about">
            {t.whoMakesZap}
          </a>
        </div>
      </div>
      <div className="hero-drop-wrap">
        <HeroDrop onFiles={onFiles} />
      </div>
    </section>
  );
}

/** "How it works": why files stay on the device, and the tools that protect privacy. */
export function HowItWorks({ catalog }: { readonly catalog: Catalog }): React.JSX.Element {
  const t = useMessages(messages);
  const locale = useLocale();
  const tools = catalog.findTools(PRIVACY_TOOLS);
  return (
    <section className="how" aria-labelledby="how-it-works">
      <div className="how-main">
        <span className="eyebrow">
          <span className="eyebrow-tag">{t.howItWorks}</span>
        </span>
        <h2 id="how-it-works" className="display-title band-title">
          {t.howTitle}
          <mark className="highlight">{t.howTitleMark}</mark>
        </h2>
        <ul className="how-points">
          {t.promises.map(({ title, text, icon }) => (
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
          <summary className="btn btn-ink">{t.howToCheck}</summary>
          <p>{t.howToCheckText}</p>
        </details>
      </div>
      <div className="how-tools">
        <p className="how-tools-title">{t.privacyTools}</p>
        <ul>
          {tools.map((entry) => (
            <li key={entry.tool.id}>
              <ToolCard entry={entry} className="how-tool">
                <span className="tool-card-text">
                  <strong>{entry.tool.name[locale]}</strong>
                  <span>{DESCRIPTIONS[entry.tool.id]?.[locale]}</span>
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
  const t = useMessages(messages);
  return (
    <section className="home-section" aria-labelledby="quick-access">
      <SectionHead id="quick-access" title={t.quickAccess} />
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

/** "Most used": Jellykit's list until Zap has its own figures (D-035). */
export function MostUsed({ catalog }: { readonly catalog: Catalog }): React.JSX.Element {
  const t = useMessages(messages);
  const locale = useLocale();
  const rows = MOST_USED.flatMap((item) => {
    const entry = catalog.findTool(item.tool);
    return entry === undefined ? [] : [{ item, entry }];
  });
  return (
    <section className="home-section" aria-labelledby="most-used">
      <SectionHead id="most-used" title={t.mostUsed} />
      <ol className="most-used">
        {rows.map(({ item, entry }, index) => (
          <li key={item.label.en}>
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
                <strong>{item.label[locale]}</strong>
                <span>
                  {item.label[locale] === entry.tool.name[locale]
                    ? entry.category.name[locale]
                    : `${entry.category.name[locale]} · ${entry.tool.name[locale]}`}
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
  const t = useMessages(messages);
  const locale = useLocale();
  return (
    <section className="home-section" aria-labelledby="families">
      <SectionHead id="families" title={t.families(catalog.toolCount)} />
      <ul className="family-grid">
        {catalog.categories.map((category) => (
          <li key={category.id}>
            <Link to={category.path} className="family-card">
              <span className="family-card-top">
                <ToolIcon icon={category.icon} tint={category.tint} />
                <span className="family-card-count">{category.tools.length}</span>
              </span>
              <strong>{category.name[locale]}</strong>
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
  const t = useMessages(messages);
  const locale = useLocale();
  const count = category.tools.length;
  const name = category.name[locale];
  const titleId = `showcase-${category.id}`;
  return (
    <section
      className={`showcase${showcase.filled ? ` showcase-filled tint-${category.tint}` : ''}`}
      aria-labelledby={titleId}
    >
      <div className="showcase-head">
        <div className="showcase-intro">
          <span className="eyebrow">
            <span className="eyebrow-tag">{String(number).padStart(2, '0')}</span>
            {name}
          </span>
          <h2 id={titleId} className="display-title showcase-title">
            {showcase.title[locale]}
          </h2>
          <p>{showcase.line[locale]}</p>
        </div>
        <Link to={category.path} className="showcase-count">
          <span>
            <strong>{count}</strong>
            <span>{t.tools}</span>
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
                <strong>{entry.tool.name[locale]}</strong>
                <span>{DESCRIPTIONS[entry.tool.id]?.[locale]}</span>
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
                <strong>{entry.tool.name[locale]}</strong>
                {DESCRIPTIONS[entry.tool.id] !== undefined && (
                  <span>{DESCRIPTIONS[entry.tool.id]?.[locale]}</span>
                )}
              </span>
            </ToolCard>
          </li>
        ))}
        <li>
          <Link to={category.path} className="small-card small-card-all">
            {t.allTools(count, name)}
            <Icon name="arrow-right" size={18} />
          </Link>
        </li>
      </ul>
    </section>
  );
}

/** Who makes Zap, with a link to the author's site and to the code. */
export function AuthorCard(): React.JSX.Element {
  const t = useMessages(messages);
  return (
    <section className="author" aria-labelledby="about">
      <span className="author-avatar" aria-hidden="true">
        L
      </span>
      <div className="author-text">
        <h2 id="about" className="display-title section-title">
          {t.madeBy}
        </h2>
      </div>
      <div className="author-links">
        <a className="btn btn-ink" href="https://lyamml.fr">
          {t.seeMore}
        </a>
        <a className="btn btn-ghost" href={REPOSITORY}>
          {t.sourceCode}
        </a>
      </div>
    </section>
  );
}
