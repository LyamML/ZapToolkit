import type { ToolAlias } from '../../app/registry/ToolRegistry';
import type { CodeLanguage, TargetLanguage } from '../../engines/codegen/TypeConverter';

/**
 * What an alias chooses: a target, from the text shown, or a source in code or a JSON
 * Schema and its target, from the example of that source (lots 2 and 3).
 */
export type ConverterPreset = TargetLanguage | `${CodeLanguage}:${TargetLanguage}`;

/** An alias whose preset is a direction: a typo does not build. */
export type ConverterAlias = ToolAlias & { readonly preset: ConverterPreset };

/** The direction of a preset; an unknown one gives nothing. */
export function presetOf(
  preset: string | undefined,
): { readonly source?: CodeLanguage; readonly target: TargetLanguage } | undefined {
  const alias = CONVERTER_ALIASES.find((entry) => entry.preset === preset);
  if (alias === undefined) return undefined;
  const [first, second] = alias.preset.split(':') as [string, string | undefined];
  if (second === undefined) return { target: first as TargetLanguage };
  return { source: first as CodeLanguage, target: second as TargetLanguage };
}

/**
 * The entry points (spec § 1, D-055 § 3): one page, the alias only chooses the direction.
 * The address never carries the text.
 */
export const CONVERTER_ALIASES = [
  {
    slug: 'type-converter',
    path: '/developer/convert',
    title: { en: 'Type converter', fr: 'Convertisseur de types' },
    description: {
      en: 'Turn a JSON sample, Java, TypeScript or a JSON Schema into the types of another language.',
      fr: 'Change un exemple JSON, du Java, du TypeScript ou un schéma JSON en types d’un autre langage.',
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
  {
    slug: 'java-to-json',
    path: '/developer/convert/java-to-json',
    title: { en: 'Java to JSON example', fr: 'Java en JSON d’exemple' },
    description: {
      en: 'Write an example JSON of your Java classes or records.',
      fr: 'Écris un JSON d’exemple de tes classes ou records Java.',
    },
    preset: 'java:json-example',
  },
  {
    slug: 'java-to-typescript',
    path: '/developer/convert/java-to-typescript',
    title: { en: 'Java to TypeScript', fr: 'Java en TypeScript' },
    description: {
      en: 'Get the TypeScript interfaces of your Java classes.',
      fr: 'Obtiens les interfaces TypeScript de tes classes Java.',
    },
    preset: 'java:typescript',
  },
  {
    slug: 'java-to-kotlin',
    path: '/developer/convert/java-to-kotlin',
    title: { en: 'Java classes to Kotlin', fr: 'Classes Java en Kotlin' },
    description: {
      en: 'Get the Kotlin data classes of your Java classes.',
      fr: 'Obtiens les data classes Kotlin de tes classes Java.',
    },
    preset: 'java:kotlin',
  },
  {
    slug: 'typescript-to-java',
    path: '/developer/convert/typescript-to-java',
    title: { en: 'TypeScript to Java', fr: 'TypeScript en Java' },
    description: {
      en: 'Get the Java classes of your TypeScript interfaces.',
      fr: 'Obtiens les classes Java de tes interfaces TypeScript.',
    },
    preset: 'typescript:java',
  },
  {
    slug: 'typescript-to-zod',
    path: '/developer/convert/typescript-to-zod',
    title: { en: 'TypeScript to Zod', fr: 'TypeScript en Zod' },
    description: {
      en: 'Get the Zod schemas of your TypeScript types.',
      fr: 'Obtiens les schémas Zod de tes types TypeScript.',
    },
    preset: 'typescript:zod',
  },
  {
    slug: 'typescript-to-json',
    path: '/developer/convert/typescript-to-json',
    title: { en: 'TypeScript to JSON example', fr: 'TypeScript en JSON d’exemple' },
    description: {
      en: 'Write an example JSON of your TypeScript types.',
      fr: 'Écris un JSON d’exemple de tes types TypeScript.',
    },
    preset: 'typescript:json-example',
  },
  {
    slug: 'json-schema-to-typescript',
    path: '/developer/convert/json-schema-to-typescript',
    title: { en: 'JSON Schema to TypeScript', fr: 'Schéma JSON en TypeScript' },
    description: {
      en: 'Get the TypeScript types a JSON Schema describes.',
      fr: 'Obtiens les types TypeScript que décrit un schéma JSON.',
    },
    preset: 'json-schema:typescript',
  },
  {
    slug: 'json-schema-to-java',
    path: '/developer/convert/json-schema-to-java',
    title: { en: 'JSON Schema to Java', fr: 'Schéma JSON en Java' },
    description: {
      en: 'Get the Java classes a JSON Schema describes.',
      fr: 'Obtiens les classes Java que décrit un schéma JSON.',
    },
    preset: 'json-schema:java',
  },
] as const satisfies readonly ConverterAlias[];
