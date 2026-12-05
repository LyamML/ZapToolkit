import { Icon } from '../../ui/icons';
import { defineMessages, useMessages } from '../i18n/translations';
import { useFavorite } from './favoritesContext';

const messages = defineMessages({
  en: {
    remove: (tool: string) => `Remove ${tool} from favorites`,
    add: (tool: string) => `Add ${tool} to favorites`,
    isFavorite: 'In your favorites',
    addShort: 'Add to favorites',
  },
  fr: {
    remove: (tool: string) => `Retirer ${tool} des favoris`,
    add: (tool: string) => `Ajouter ${tool} aux favoris`,
    isFavorite: 'Dans tes favoris',
    addShort: 'Ajouter aux favoris',
  },
});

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
  const t = useMessages(messages);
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
        aria-label={isFavorite ? t.remove(toolName) : t.add(toolName)}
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
      {/* Hidden, but still the name of the button, where the band is short of room. */}
      <span className="favorite-toggle-label">{isFavorite ? t.isFavorite : t.addShort}</span>
    </button>
  );
}
