import { catalog } from '../catalog/catalogData';
import { inSentence } from './inSentence';

describe('inSentence', () => {
  it('lowers the first letter of a title, but not an acronym', () => {
    expect(inSentence('Outils PDF')).toBe('outils PDF');
    expect(inSentence('Image tools')).toBe('image tools');
    expect(inSentence('PDF tools')).toBe('PDF tools');
  });

  it('reads well with every family title of the catalogue, in both languages', () => {
    const titles = catalog.categories.flatMap((category) => [
      inSentence(category.title.en),
      inSentence(category.title.fr),
    ]);

    expect(titles).toEqual([
      'PDF tools',
      'outils PDF',
      'image tools',
      'outils images',
      'data tools',
      'outils de données',
      'text tools',
      'outils de texte',
      'developer tools',
      'outils développeur',
      'design tools',
      'outils de design',
      'math tools',
      'outils de calcul',
      'date and time tools',
      'outils dates et heures',
      'finance tools',
      'outils financiers',
      'business tools',
      'outils pour l’entreprise',
      'everyday tools',
      'outils pratiques',
      'social media tools',
      'outils réseaux sociaux',
      'audio and video tools',
      'outils audio et vidéo',
      'file and security tools',
      'outils fichiers et sécurité',
    ]);
  });
});
