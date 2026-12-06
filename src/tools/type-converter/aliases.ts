import type { ToolAlias } from '../../app/registry/ToolRegistry';
import type { TargetLanguage } from '../../engines/codegen/TypeConverter';

/** An alias whose preset is a target language: a typo does not build. */
export type ConverterAlias = ToolAlias & { readonly preset: TargetLanguage };

/**
 * The entry points of lot 1 (spec § 1, D-055 § 3): one page, the alias only chooses the
 * target. The address never carries the source.
 */
export const CONVERTER_ALIASES = [
  {
    slug: 'type-converter',
    path: '/developer/convert',
    title: { en: 'Type converter', fr: 'Convertisseur de types' },
    description: {
      en: 'Turn a JSON sample into the types of your language.',
      fr: 'Change un exemple JSON en types de ton langage.',
    },
    preset: 'java',
  },
  {
    slug: 'json-to-java',
    path: '/developer/convert/json-to-java',
    title: { en: 'JSON to Java', fr: 'JSON en Java' },
    description: {
      en: 'Get the Java classes of a JSON sample: classes, Lombok or records.',
      fr: 'Obtiens les classes Java d’un exemple JSON\u00a0: classes, Lombok ou records.',
    },
    preset: 'java',
  },
  {
    slug: 'json-to-kotlin',
    path: '/developer/convert/json-to-kotlin',
    title: { en: 'JSON to Kotlin', fr: 'JSON en Kotlin' },
    description: {
      en: 'Get the Kotlin data classes of a JSON sample.',
      fr: 'Obtiens les data classes Kotlin d’un exemple JSON.',
    },
    preset: 'kotlin',
  },
  {
    slug: 'json-to-csharp',
    path: '/developer/convert/json-to-csharp',
    title: { en: 'JSON to C#', fr: 'JSON en C#' },
    description: {
      en: 'Get the C# classes or records of a JSON sample.',
      fr: 'Obtiens les classes ou records C# d’un exemple JSON.',
    },
    preset: 'csharp',
  },
  {
    slug: 'json-to-python',
    path: '/developer/convert/json-to-python',
    title: { en: 'JSON to Python', fr: 'JSON en Python' },
    description: {
      en: 'Get the Pydantic models, dataclasses or TypedDicts of a JSON sample.',
      fr: 'Obtiens les modèles Pydantic, dataclasses ou TypedDict d’un exemple JSON.',
    },
    preset: 'python',
  },
  {
    slug: 'json-to-go',
    path: '/developer/convert/json-to-go',
    title: { en: 'JSON to Go', fr: 'JSON en Go' },
    description: {
      en: 'Get the Go structs of a JSON sample, with their json tags.',
      fr: 'Obtiens les structs Go d’un exemple JSON, avec leurs tags json.',
    },
    preset: 'go',
  },
  {
    slug: 'json-to-zod',
    path: '/developer/convert/json-to-zod',
    title: { en: 'JSON to Zod', fr: 'JSON en Zod' },
    description: {
      en: 'Get the Zod schemas of a JSON sample.',
      fr: 'Obtiens les schémas Zod d’un exemple JSON.',
    },
    preset: 'zod',
  },
  {
    slug: 'json-to-typescript',
    path: '/developer/convert/json-to-typescript',
    title: { en: 'JSON to TypeScript', fr: 'JSON en TypeScript' },
    description: {
      en: 'Get the TypeScript interfaces of a JSON sample.',
      fr: 'Obtiens les interfaces TypeScript d’un exemple JSON.',
    },
    preset: 'typescript',
  },
  {
    slug: 'json-to-json-schema',
    path: '/developer/convert/json-to-json-schema',
    title: { en: 'JSON to JSON Schema', fr: 'JSON en schéma JSON' },
    description: {
      en: 'Write the JSON Schema of a JSON sample.',
      fr: 'Écris le schéma JSON d’un exemple.',
    },
    preset: 'json-schema',
  },
] as const satisfies readonly ConverterAlias[];
