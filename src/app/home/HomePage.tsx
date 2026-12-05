import type { Catalog } from '../catalog/Catalog';
import type { FavoritesStore } from '../favorites/FavoritesStore';
import type { LocalHistory } from '../local/LocalHistory';
import { useStore } from '../local/useStore';
import { SHOWCASES } from './homeContent';
import {
  AuthorCard,
  FamilyGrid,
  FamilyShowcase,
  HomeHero,
  HowItWorks,
  MostUsed,
  QuickAccess,
} from './HomeSections';
import { FavoritesSummary, RecentFilesPanel } from './PersonalPanels';

interface HomePageProps {
  readonly catalog: Catalog;
  readonly favorites: FavoritesStore;
  readonly history: LocalHistory;
  readonly onFiles: (files: File[]) => string | undefined;
}

/**
 * The home page, new track (canvas page « Accueil, nouvelle piste »): the drop zone, how
 * files stay on the device, quick access, the user's own files and favourites, the most
 * used tools, every family, a few family showcases and who makes Zap.
 */
export function HomePage({
  catalog,
  favorites,
  history,
  onFiles,
}: HomePageProps): React.JSX.Element {
  const settings = useStore(history, () => history.settings());
  const now = new Date();
  return (
    <div className="page page-wide home-page">
      <HomeHero toolCount={catalog.toolCount} onFiles={onFiles} />
      <HowItWorks catalog={catalog} />
      <QuickAccess catalog={catalog} />
      <div className={settings.recentFiles ? 'personal' : 'personal is-single'}>
        {settings.recentFiles && <RecentFilesPanel catalog={catalog} history={history} now={now} />}
        <FavoritesSummary catalog={catalog} favorites={favorites} />
      </div>
      <MostUsed catalog={catalog} />
      <FamilyGrid catalog={catalog} />
      {SHOWCASES.map((showcase, index) => {
        const category = catalog.findCategory(showcase.family);
        return category === undefined ? null : (
          <FamilyShowcase
            key={showcase.family}
            catalog={catalog}
            category={category}
            showcase={showcase}
            number={index + 1}
          />
        );
      })}
      <AuthorCard />
    </div>
  );
}
