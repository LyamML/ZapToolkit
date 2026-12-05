import { defineMessages } from '../../app/i18n/translations';
import type { OutputFormat } from '../../engines/image/EncodeSettings';
import type { ImageErrorCode } from '../../engines/image/ImageError';
import type { SourceFormat } from '../../engines/image/ImageInspector';

/** How formats are named on screen, the same in both languages. */
export const FORMAT_NAMES: Readonly<Record<SourceFormat, string>> = {
  jpeg: 'JPEG',
  png: 'PNG',
  webp: 'WebP',
  avif: 'AVIF',
  gif: 'GIF',
  bmp: 'BMP',
  svg: 'SVG',
};

/** "JPEG, PNG or WebP": a list with the last word of the language. */
function list(names: readonly string[], or: string): string {
  if (names.length < 2) {
    return names.join('');
  }
  return `${names.slice(0, -1).join(', ')} ${or} ${names.at(-1) ?? ''}`;
}

type Named = (name: string) => string;

/** The interface texts of the image tool (D-042), English first; the mockup's French. */
export const texts = defineMessages({
  en: {
    toolName: 'Optimize and convert',
    subtitle: 'Make your images lighter, convert or resize them.',
    empty: {
      title: 'Drop images',
      formats: (formats: readonly SourceFormat[]) =>
        `One or more, in ${list(
          formats.map((format) => FORMAT_NAMES[format]),
          'or',
        )}.`,
      choose: 'Choose images',
      orPaste: 'or paste them with',
      example: 'Try with an example',
      exampleFailed: 'The example could not be loaded.',
    },
    toolbar: {
      remove: (name: string) => `Remove ${name}`,
      addImages: 'Add images',
      add: 'Add',
      download: 'Download the image',
      downloadZip: 'Download the ZIP',
      optimize: (count: number, shown: string) =>
        count === 1 ? 'Optimize 1 image' : `Optimize ${shown} images`,
      back: 'Back to the list',
    },
    compare: {
      group: 'Before and after',
      original: 'Original',
      result: 'Result',
      slider: 'Position of the divider',
      view: 'View',
      fit: 'Fit',
      actual: 'Actual size',
      tag: (format: string, quality: string | undefined) =>
        quality === undefined ? format : `${format} ${quality}`,
    },
    panel: {
      single: 'Result and settings',
      batch: 'Settings',
      result: 'Result',
      settings: 'Settings',
      original: 'Original',
      output: 'Result',
      gain: 'Gain',
    },
    settings: {
      format: 'Format',
      keep: 'Keep',
      cannotWrite: (format: string) => `This browser cannot create ${format} images.`,
      quality: 'Quality',
      longest: 'Longest side',
      original: 'Original',
      otherSize: 'Other size…',
      size: 'Size',
      pixels: 'Pixels',
      percent: 'Percentage',
      width: 'Width',
      height: 'Height',
      keepRatio: 'Keep proportions',
      ratioKept:
        'Proportions kept. Without them, the image is cropped in the middle, never stretched.',
      ratioFree: 'The image is cropped in the middle to this shape, never stretched.',
      neverEnlarged: 'A smaller image is never enlarged.',
      metadata: 'Metadata (place, camera, date) is removed.',
      background: 'Background of transparent areas',
      backgroundColor: 'Background colour',
      backgroundHint: (name: string) =>
        `JPEG has no transparency: ${name} will get this background.`,
      backgroundHintMany: 'JPEG has no transparency: transparent images will get this background.',
      names: 'File names',
      suffix: 'Add to the end of the name',
      suffixPlaceholder: 'nothing',
      suffixExample: (name: string) => `Example: ${name}`,
    },
    status: {
      preparing: (format: string) => `Preparing the ${format} encoder…`,
      working: 'Working on the image…',
    },
    notes: {
      kept: 'The setting made the image heavier: the original is kept.',
      heavier: 'Heavier than the original.',
      animated: 'Only the first frame of the animation is kept.',
    },
    batch: {
      running: 'Optimizing the images',
      progress: (done: string, total: string) => `${done} of ${total}`,
      runningAt: (percent: string) => `Optimizing the images: ${percent}`,
      stopped: 'Optimization cancelled.',
      cancel: 'Cancel',
      summary: (count: number, shown: string) =>
        count === 1 ? '1 image optimized' : `${shown} images optimized`,
      done: 'Done',
      kept: 'Kept',
      working: 'Working',
      waiting: 'Waiting',
      failed: 'Failed',
      cancelled: 'Cancelled',
      keptBecause: (format: string) => `the ${format} weighed more`,
      unchanged: 'unchanged',
      download: (name: string) => `Download ${name}`,
      remove: (name: string) => `Remove ${name}`,
      open: (name: string) => `Compare ${name}`,
    },
    mobile: { settings: 'Settings', close: 'Close', download: 'Download' },
    errors: {
      'not-an-image': (name) => `"${name}" is not a JPEG, PNG, WebP, AVIF, GIF, BMP or SVG image.`,
      heic: () => 'Format not supported (HEIC)',
      'too-heavy': (name) => `"${name}" is over 50 MB.`,
      'too-many-pixels': (name) => `"${name}" is over 50 megapixels.`,
      unreadable: (name) => `"${name}" is damaged, or this browser cannot read it.`,
      'encode-failed': () => 'The image could not be created. Try a smaller size.',
      timeout: () => 'The work took too long. Try a smaller size.',
      'svg-unreadable': (name) => `"${name}" is not a readable SVG.`,
      cancelled: () => 'Cancelled',
      'zip-failed': () => 'The ZIP is too big for this browser. Download the images one by one.',
      'encoder-unavailable': () => 'The encoder could not be prepared.',
    } satisfies Record<ImageErrorCode, Named>,
    encoderUnavailable: (format: string) => `The ${format} encoder could not be prepared.`,
    leftOut: (count: string) => `100 images at most at a time: ${count} files were not added.`,
    unsupported: 'Your browser cannot process images here.',
    zipName: 'images.zip',
  },
  fr: {
    toolName: 'Optimiser et convertir',
    subtitle: 'Allège, convertis ou redimensionne tes images.',
    empty: {
      title: 'Dépose des images',
      formats: (formats: readonly SourceFormat[]) =>
        `Une ou plusieurs, en ${list(
          formats.map((format) => FORMAT_NAMES[format]),
          'ou',
        )}.`,
      choose: 'Choisir des images',
      orPaste: 'ou colle-les avec',
      example: 'Essayer avec un exemple',
      exampleFailed: 'Impossible de charger l’exemple.',
    },
    toolbar: {
      remove: (name: string) => `Retirer ${name}`,
      addImages: 'Ajouter des images',
      add: 'Ajouter',
      download: 'Télécharger l’image',
      downloadZip: 'Télécharger le ZIP',
      optimize: (count: number, shown: string) =>
        count === 1 ? 'Optimiser 1 image' : `Optimiser ${shown} images`,
      back: 'Retour à la liste',
    },
    compare: {
      group: 'Comparaison avant et après',
      original: 'Original',
      result: 'Résultat',
      slider: 'Position de la séparation',
      view: 'Affichage',
      fit: 'Ajusté',
      actual: 'Taille réelle',
      tag: (format: string, quality: string | undefined) =>
        quality === undefined ? format : `${format} ${quality}`,
    },
    panel: {
      single: 'Résultat et réglages',
      batch: 'Réglages',
      result: 'Résultat',
      settings: 'Réglages',
      original: 'Original',
      output: 'Résultat',
      gain: 'Gain',
    },
    settings: {
      format: 'Format',
      keep: 'Garder',
      cannotWrite: (format: string) => `Ce navigateur ne sait pas créer d’images ${format}.`,
      quality: 'Qualité',
      longest: 'Plus grand côté',
      original: 'Original',
      otherSize: 'Autre taille…',
      size: 'Taille',
      pixels: 'Pixels',
      percent: 'Pourcentage',
      width: 'Largeur',
      height: 'Hauteur',
      keepRatio: 'Garder les proportions',
      ratioKept:
        'Proportions gardées. Sans elles, l’image est recadrée au centre, jamais déformée.',
      ratioFree: 'L’image est recadrée au centre à cette forme, jamais déformée.',
      neverEnlarged: 'Une image plus petite n’est jamais agrandie.',
      metadata: 'Les métadonnées (lieu, appareil, date) sont retirées.',
      background: 'Fond des zones transparentes',
      backgroundColor: 'Couleur du fond',
      backgroundHint: (name: string) =>
        `Le JPEG n’a pas de transparence\u00a0: ${name} aura ce fond.`,
      backgroundHintMany:
        'Le JPEG n’a pas de transparence\u00a0: les images transparentes auront ce fond.',
      names: 'Noms des fichiers',
      suffix: 'Ajouter à la fin du nom',
      suffixPlaceholder: 'rien',
      suffixExample: (name: string) => `Exemple\u00a0: ${name}`,
    },
    status: {
      preparing: (format: string) => `Préparation de l’encodeur ${format}…`,
      working: 'Traitement de l’image…',
    },
    notes: {
      kept: 'Le réglage alourdissait l’image\u00a0: l’original est gardé.',
      heavier: 'Plus lourd que l’original.',
      animated: 'Seule la première image de l’animation est gardée.',
    },
    batch: {
      running: 'Optimisation des images',
      progress: (done: string, total: string) => `${done} sur ${total}`,
      runningAt: (percent: string) => `Optimisation des images\u00a0: ${percent}`,
      stopped: 'Optimisation annulée.',
      cancel: 'Annuler',
      summary: (count: number, shown: string) =>
        count === 1 ? '1 image optimisée' : `${shown} images optimisées`,
      done: 'Fait',
      kept: 'Gardée',
      working: 'En cours',
      waiting: 'En attente',
      failed: 'Échec',
      cancelled: 'Annulée',
      keptBecause: (format: string) => `le ${format} pesait plus`,
      unchanged: 'inchangée',
      download: (name: string) => `Télécharger ${name}`,
      remove: (name: string) => `Retirer ${name}`,
      open: (name: string) => `Comparer ${name}`,
    },
    mobile: { settings: 'Réglages', close: 'Fermer', download: 'Télécharger' },
    errors: {
      'not-an-image': (name) =>
        `«\u00a0${name}\u00a0» n’est pas une image JPEG, PNG, WebP, AVIF, GIF, BMP ou SVG.`,
      heic: () => 'Format non pris en charge (HEIC)',
      'too-heavy': (name) => `«\u00a0${name}\u00a0» dépasse 50 Mo.`,
      'too-many-pixels': (name) => `«\u00a0${name}\u00a0» dépasse 50 mégapixels.`,
      unreadable: (name) =>
        `«\u00a0${name}\u00a0» est abîmée, ou ce navigateur ne sait pas la lire.`,
      'encode-failed': () => 'Impossible de créer l’image. Essaie une taille plus petite.',
      timeout: () => 'Le traitement a pris trop de temps. Essaie une taille plus petite.',
      'svg-unreadable': (name) => `«\u00a0${name}\u00a0» n’est pas un SVG lisible.`,
      cancelled: () => 'Annulée',
      'zip-failed': () =>
        'Le ZIP est trop gros pour ce navigateur. Télécharge les images une par une.',
      'encoder-unavailable': () => 'Impossible de préparer l’encodeur.',
    } satisfies Record<ImageErrorCode, Named>,
    encoderUnavailable: (format: string) => `Impossible de préparer l’encodeur ${format}.`,
    leftOut: (count: string) =>
      `100 images au plus à la fois\u00a0: ${count} fichiers n’ont pas été ajoutés.`,
    unsupported: 'Ton navigateur ne sait pas traiter les images ici.',
    zipName: 'images.zip',
  },
});

/** The output formats in the order of the format buttons (mockup). */
export const FORMAT_BUTTONS: readonly OutputFormat[] = ['jpeg', 'webp', 'png', 'avif'];

/** The longest sides offered as chips (mockup). */
export const SIDES: readonly number[] = [3840, 2560, 1920, 1280, 800];

/** Every format the drop zone names on the main page. */
export const ALL_SOURCES: readonly SourceFormat[] = [
  'jpeg',
  'png',
  'webp',
  'avif',
  'gif',
  'bmp',
  'svg',
];

interface Guide {
  readonly steps: readonly string[];
  readonly tips: readonly string[];
}

/** The user guide under the tool (spec § 2.5). */
export const GUIDE: Readonly<Record<'en' | 'fr', Guide>> = {
  en: {
    steps: [
      'Drop one or more images.',
      'Choose the format, the quality and the size while watching the preview.',
      'Download the image, or the ZIP of all of them.',
    ],
    tips: [
      'Example: a 4 MB phone photo comes down to about 400 KB in WebP at 1,920 px.',
      'JPEG for photos, PNG for logos and screenshots with text, WebP for the web.',
    ],
  },
  fr: {
    steps: [
      'Dépose une ou plusieurs images.',
      'Choisis le format, la qualité et la taille en regardant l’aperçu.',
      'Télécharge l’image, ou le ZIP de toutes.',
    ],
    tips: [
      'Exemple\u00a0: une photo de téléphone de 4 Mo passe à environ 400 Ko en WebP à 1 920 px.',
      'JPEG pour les photos, PNG pour les logos et les captures avec du texte, WebP pour le web.',
    ],
  },
};
