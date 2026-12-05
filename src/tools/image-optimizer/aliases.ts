import type { ToolAlias } from '../../app/registry/ToolRegistry';
import type { ImagePresetName } from './presets';

/** An alias whose preset is checked by the compiler: a typo does not build. */
export type ImageAlias = ToolAlias & { readonly preset: ImagePresetName };

/** The entry points of the image tool (spec § 1, D-050 § 3): one page, other settings at first. */
export const IMAGE_ALIASES = [
  {
    slug: 'image-compress',
    path: '/images/optimize',
    title: { en: 'Optimize and convert images', fr: 'Optimiser et convertir des images' },
    description: {
      en: 'Make images lighter, convert or resize them, one or a whole folder.',
      fr: 'Allège, convertis ou redimensionne des images, une seule ou tout un dossier.',
    },
    preset: 'optimize',
  },
  {
    slug: 'image-optimizer',
    path: '/images/optimize-for-web',
    title: { en: 'Optimize images for the web', fr: 'Optimiser des images pour le web' },
    description: {
      en: 'WebP at 2 560 px: light images for a website.',
      fr: 'Du WebP à 2\u00a0560\u00a0px\u00a0: des images légères pour un site.',
    },
    preset: 'web',
  },
  {
    slug: 'image-convert',
    path: '/images/convert',
    title: { en: 'Convert images', fr: 'Convertir des images' },
    description: {
      en: 'Turn images into JPEG, PNG, WebP or AVIF.',
      fr: 'Passe des images en JPEG, PNG, WebP ou AVIF.',
    },
    preset: 'convert',
  },
  {
    slug: 'image-resize',
    path: '/images/resize',
    title: { en: 'Resize images', fr: 'Redimensionner des images' },
    description: {
      en: 'Set the longest side, a width and height, or a percentage.',
      fr: 'Choisis le plus grand côté, une largeur et une hauteur, ou un pourcentage.',
    },
    preset: 'resize',
  },
  {
    slug: 'jpg-to-png',
    path: '/images/jpg-to-png',
    title: { en: 'JPG to PNG', fr: 'JPG en PNG' },
    description: {
      en: 'Convert JPG images to PNG.',
      fr: 'Convertis des images JPG en PNG.',
    },
    preset: 'jpg-to-png',
  },
  {
    slug: 'png-to-jpg',
    path: '/images/png-to-jpg',
    title: { en: 'PNG to JPG', fr: 'PNG en JPG' },
    description: {
      en: 'Convert PNG images to JPG.',
      fr: 'Convertis des images PNG en JPG.',
    },
    preset: 'png-to-jpg',
  },
  {
    slug: 'jpg-to-webp',
    path: '/images/jpg-to-webp',
    title: { en: 'JPG to WebP', fr: 'JPG en WebP' },
    description: {
      en: 'Convert JPG images to WebP.',
      fr: 'Convertis des images JPG en WebP.',
    },
    preset: 'jpg-to-webp',
  },
  {
    slug: 'png-to-webp',
    path: '/images/png-to-webp',
    title: { en: 'PNG to WebP', fr: 'PNG en WebP' },
    description: {
      en: 'Convert PNG images to WebP.',
      fr: 'Convertis des images PNG en WebP.',
    },
    preset: 'png-to-webp',
  },
  {
    slug: 'webp-to-jpg',
    path: '/images/webp-to-jpg',
    title: { en: 'WebP to JPG', fr: 'WebP en JPG' },
    description: {
      en: 'Convert WebP images to JPG.',
      fr: 'Convertis des images WebP en JPG.',
    },
    preset: 'webp-to-jpg',
  },
  {
    slug: 'webp-to-png',
    path: '/images/webp-to-png',
    title: { en: 'WebP to PNG', fr: 'WebP en PNG' },
    description: {
      en: 'Convert WebP images to PNG.',
      fr: 'Convertis des images WebP en PNG.',
    },
    preset: 'webp-to-png',
  },
  {
    slug: 'avif-to-jpg',
    path: '/images/avif-to-jpg',
    title: { en: 'AVIF to JPG', fr: 'AVIF en JPG' },
    description: {
      en: 'Convert AVIF images to JPG.',
      fr: 'Convertis des images AVIF en JPG.',
    },
    preset: 'avif-to-jpg',
  },
  {
    slug: 'avif-to-png',
    path: '/images/avif-to-png',
    title: { en: 'AVIF to PNG', fr: 'AVIF en PNG' },
    description: {
      en: 'Convert AVIF images to PNG.',
      fr: 'Convertis des images AVIF en PNG.',
    },
    preset: 'avif-to-png',
  },
  {
    slug: 'bmp-to-png',
    path: '/images/bmp-to-png',
    title: { en: 'BMP to PNG', fr: 'BMP en PNG' },
    description: {
      en: 'Convert BMP images to PNG.',
      fr: 'Convertis des images BMP en PNG.',
    },
    preset: 'bmp-to-png',
  },
  {
    slug: 'gif-to-png',
    path: '/images/gif-to-png',
    title: { en: 'GIF to PNG', fr: 'GIF en PNG' },
    description: {
      en: 'Convert GIF images to PNG.',
      fr: 'Convertis des images GIF en PNG.',
    },
    preset: 'gif-to-png',
  },
  {
    slug: 'svg-to-png',
    path: '/images/svg-to-png',
    title: { en: 'SVG to PNG', fr: 'SVG en PNG' },
    description: {
      en: 'Convert SVG images to PNG.',
      fr: 'Convertis des images SVG en PNG.',
    },
    preset: 'svg-to-png',
  },
] as const satisfies readonly ImageAlias[];
