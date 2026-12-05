import { Icon } from '../../ui/icons';
import { useFavorite } from './favoritesContext';

interface FavoriteToggleProps {
  readonly toolId: string;
  readonly toolName: string;
  /**
   * `band`: star and label on the dark band of a tool page. `tile`: star alone in the
   * corner of a tile, whose label names the tool since several tiles sit side by side.
   */
  readonly variant: 'band' | 'tile';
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
      className="favorite-toggle favorite-toggle-band"
      aria-pressed={isFavorite}
      onClick={toggle}
    >
      <Icon name="star" size={18} />
      {isFavorite ? 'Dans tes favoris' : 'Ajouter aux favoris'}
    </button>
  );
}
