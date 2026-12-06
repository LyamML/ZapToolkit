import type { ToolAlias } from '../../app/registry/ToolRegistry';
import type { WorkshopPresetName } from './presets';

/** An alias whose preset is checked by the compiler: a typo does not build. */
export type WorkshopAlias = ToolAlias & { readonly preset: WorkshopPresetName };

/** The entry points of the JSON workshop (spec § 1, D-053 § 8): one page, the tab changes. */
export const JSON_ALIASES = [
  {
    slug: 'json-studio',
    path: '/data/json',
    title: { en: 'JSON workshop', fr: 'Atelier JSON' },
    description: {
      en: 'Format, check, browse and transform a JSON document.',
      fr: 'Formate, vérifie, parcours et transforme un JSON.',
    },
    preset: 'text',
  },
  {
    slug: 'json-formatter',
    path: '/data/json/format',
    title: { en: 'Format JSON', fr: 'Formater un JSON' },
    description: {
      en: 'Indent a JSON document so it reads easily.',
      fr: 'Indente un JSON pour le lire facilement.',
    },
    preset: 'format',
  },
  {
    slug: 'json-minifier',
    path: '/data/json/minify',
    title: { en: 'Minify JSON', fr: 'Minifier un JSON' },
    description: {
      en: 'Write a JSON document on one line, without spaces.',
      fr: 'Écris un JSON sur une ligne, sans espaces.',
    },
    preset: 'minify',
  },
  {
    slug: 'json-validator',
    path: '/data/json/validate',
    title: { en: 'Validate JSON', fr: 'Valider un JSON' },
    description: {
      en: 'Find where a JSON document is broken: line, column and fault.',
      fr: 'Trouve où un JSON est cassé : ligne, colonne et faute.',
    },
    preset: 'validate',
  },
  {
    slug: 'json-viewer',
    path: '/data/json/viewer',
    title: { en: 'JSON viewer', fr: 'Visionneuse JSON' },
    description: {
      en: 'Browse a JSON document as a tree and copy the path of a value.',
      fr: 'Parcours un JSON en arbre et copie le chemin d’une valeur.',
    },
    preset: 'tree',
  },
  {
    slug: 'json-sort-keys',
    path: '/data/json/sort-keys',
    title: { en: 'Sort JSON keys', fr: 'Trier les clés d’un JSON' },
    description: {
      en: 'Sort the keys of every object from A to Z.',
      fr: 'Trie les clés de chaque objet de A à Z.',
    },
    preset: 'sort-keys',
  },
  {
    slug: 'json-flatten',
    path: '/data/json/flatten',
    title: { en: 'Flatten JSON', fr: 'Aplatir un JSON' },
    description: {
      en: 'Turn nested keys into paths such as author.name.',
      fr: 'Change les clés imbriquées en chemins comme author.name.',
    },
    preset: 'flatten',
  },
  {
    slug: 'json-unflatten',
    path: '/data/json/unflatten',
    title: { en: 'Unflatten JSON', fr: 'Reconstruire un JSON aplati' },
    description: {
      en: 'Rebuild nested objects from keys such as author.name.',
      fr: 'Reconstruis les objets imbriqués depuis des clés comme author.name.',
    },
    preset: 'unflatten',
  },
  {
    slug: 'json-escape',
    path: '/data/json/escape',
    title: { en: 'Escape JSON', fr: 'Échapper un JSON' },
    description: {
      en: 'Turn a JSON document into one JSON string.',
      fr: 'Change un JSON en une seule chaîne JSON.',
    },
    preset: 'escape',
  },
  {
    slug: 'json-unescape',
    path: '/data/json/unescape',
    title: { en: 'Unescape JSON', fr: 'Déséchapper un JSON' },
    description: {
      en: 'Get the JSON document back out of an escaped string.',
      fr: 'Retrouve le JSON caché dans une chaîne échappée.',
    },
    preset: 'unescape',
  },
  {
    slug: 'json-path',
    path: '/data/json/path',
    title: { en: 'JSONPath tester', fr: 'Tester une requête JSONPath' },
    description: {
      en: 'Run a JSONPath query and see what it finds.',
      fr: 'Lance une requête JSONPath et vois ce qu’elle trouve.',
    },
    preset: 'query',
  },
  {
    slug: 'json-to-typescript',
    path: '/data/json/to-typescript',
    title: { en: 'JSON to TypeScript', fr: 'JSON en TypeScript' },
    description: {
      en: 'Get the TypeScript interfaces of a JSON sample.',
      fr: 'Obtiens les interfaces TypeScript d’un exemple JSON.',
    },
    preset: 'typescript',
  },
  {
    slug: 'json-schema',
    path: '/data/json/schema',
    title: { en: 'JSON Schema', fr: 'Schéma JSON' },
    description: {
      en: 'Write the JSON Schema of a JSON sample.',
      fr: 'Écris le schéma JSON d’un exemple.',
    },
    preset: 'schema-create',
  },
  {
    slug: 'json-schema-to-example',
    path: '/data/json/schema-to-example',
    title: { en: 'Example from a JSON Schema', fr: 'Exemple depuis un schéma' },
    description: {
      en: 'Make a JSON example that follows a schema.',
      fr: 'Crée un exemple JSON qui suit un schéma.',
    },
    preset: 'schema-example',
  },
  {
    slug: 'json-schema-validate',
    path: '/data/json/schema-validate',
    title: { en: 'Validate against a JSON Schema', fr: 'Vérifier avec un schéma' },
    description: {
      en: 'Check a JSON document against a schema, error by error.',
      fr: 'Vérifie un JSON avec un schéma, erreur par erreur.',
    },
    preset: 'schema-validate',
  },
] as const satisfies readonly WorkshopAlias[];
