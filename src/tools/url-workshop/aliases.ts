import type { ToolAlias } from '../../app/registry/ToolRegistry';
import { URL_MODES, type UrlMode } from './UrlWorkshopSession';

/** An alias whose preset is a mode of the tool, checked by the compiler. */
export type UrlWorkshopAlias = ToolAlias & { readonly preset: UrlMode };

/** The entry points of the tool: one page, five modes, each with its own address (D-025). */
export const URL_WORKSHOP_ALIASES = [
  {
    slug: 'url-parser',
    path: '/developer/url',
    title: { en: 'URL parser', fr: 'Décortiquer une URL' },
    description: {
      en: 'Split an address into its parts, and edit any of them: the address rebuilds as you go.',
      fr: 'Découpe une adresse en ses parties et modifie-les : l’adresse se reconstruit en direct.',
    },
    preset: 'parse',
    keywords: ['url', 'uri', 'link', 'hostname', 'punycode', 'idn', 'lien', 'adresse', 'domaine'],
  },
  {
    slug: 'query-string-parser',
    path: '/developer/url/query-string',
    title: { en: 'Query string parser and builder', fr: 'Paramètres d’URL (query string)' },
    description: {
      en: 'Read the parameters of a query string in a table, or build one from nothing.',
      fr: 'Lis les paramètres d’une query string dans un tableau, ou construis-en une de zéro.',
    },
    preset: 'query',
    keywords: [
      'query string builder',
      'querystring',
      'get parameters',
      'search params',
      'paramètres',
    ],
  },
  {
    slug: 'url-cleaner',
    path: '/developer/url/clean',
    title: { en: 'URL cleaner', fr: 'Nettoyer des URL' },
    description: {
      en: 'Remove the tracking parameters (utm, fbclid, gclid…) from one address or a whole list.',
      fr: 'Retire les paramètres de suivi (utm, fbclid, gclid…) d’une adresse ou d’une liste entière.',
    },
    preset: 'clean',
    keywords: [
      'utm cleaner',
      'tracking remover',
      'fbclid',
      'gclid',
      'strip tracking',
      'suivi',
      'pistage',
    ],
  },
  {
    slug: 'utm-builder',
    path: '/developer/url/utm',
    title: { en: 'UTM builder', fr: 'Générateur de liens UTM' },
    description: {
      en: 'Tag a link for a campaign: source, medium, campaign, term and content.',
      fr: 'Balise un lien pour une campagne : source, medium, campagne, terme et contenu.',
    },
    preset: 'utm',
    keywords: [
      'utm_source',
      'utm_medium',
      'utm_campaign',
      'campaign url',
      'google analytics',
      'campagne',
    ],
  },
  {
    slug: 'github-url-parser',
    path: '/developer/url/github',
    title: { en: 'GitHub URL parser', fr: 'Décortiquer une URL GitHub' },
    description: {
      en: 'Owner, repository, branch and path of a GitHub link, with its raw and clone addresses.',
      fr: 'Propriétaire, dépôt, branche et chemin d’un lien GitHub, avec ses adresses brute et de clonage.',
    },
    preset: 'github',
    keywords: ['git clone', 'raw url', 'github raw', 'repo', 'dépôt'],
  },
] as const satisfies readonly UrlWorkshopAlias[];

export function modeOf(preset: string): UrlMode {
  if (!(URL_MODES as readonly string[]).includes(preset)) {
    throw new RangeError(`Unknown URL workshop preset "${preset}"`);
  }
  return preset as UrlMode;
}

export function pathOf(mode: UrlMode): string {
  return (
    URL_WORKSHOP_ALIASES.find((alias) => alias.preset === mode)?.path ??
    URL_WORKSHOP_ALIASES[0].path
  );
}
