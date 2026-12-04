import { Icon } from '../../ui/icons';
import { useFavorite } from './favoritesContext';

interface FavoriteToggleProps {
  readonly toolId: string;
  readonly toolName: string;
  /**
   * `page`: star and label next to a tool's title. `tile`: star alone in the corner of a
   * tile, whose label names the tool since several tiles sit side by side.
   */
  readonly variant: 'page' | 'tile';
}

/** Adds a tool to the favourites or removes it. Renders nothing outside the app. */
export function FavoriteToggle({
  toolId,
  toolName,
  variant,
}: FavoriteToggleProps): React.JSX.Element | null {
  const favorite = useFavorite(toolId);
  if (favorite === null) {
    return null;
  }
  const { isFavorite, toggle } = favorite;

  if (variant === 'tile') {
    return (
      <button
        type="button"
        className="favorite-toggle favorite-toggle-tile"
        aria-pressed={isFavorite}
        aria-label={
          isFavorite ? `Retirer ${toolName} des favoris` : `Ajouter ${toolName} aux favoris`
        }
        onClick={toggle}
      >
        <Icon name="star" size={18} />
      </button>
    );
  }
  return (
    <button
      type="button"
      className="button favorite-toggle favorite-toggle-page"
      aria-pressed={isFavorite}
      onClick={toggle}
    >
      <Icon name="star" size={18} />
      {isFavorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}
    </button>
  );
}
