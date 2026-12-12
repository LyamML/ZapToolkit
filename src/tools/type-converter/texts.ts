import { defineMessages } from '../../app/i18n/translations';
import type { TargetLanguage } from '../../engines/codegen/TypeConverter';

const LANGUAGES = {
  typescript: 'TypeScript',
  java: 'Java',
  kotlin: 'Kotlin',
  csharp: 'C#',
  python: 'Python',
  go: 'Go',
  'json-schema': 'JSON Schema',
  zod: 'Zod',
} as const satisfies Record<Exclude<TargetLanguage, 'json-example'>, string>;

/**
 * A language named inside a French sentence: « schéma JSON », as the catalogue says; the
 * lists « De » / « Vers » and the pane's header keep the name of the language.
 */
function inSentence(language: string): string {
  return language === 'JSON Schema' ? 'schéma JSON' : language;
}

/** The same at the start of a sentence. */
function atStart(language: string): string {
  const phrase = inSentence(language);
  return phrase.charAt(0).toUpperCase() + phrase.slice(1);
}

function plural(count: number, one: string, many: string): string {
  return count === 1 ? one : many;
}

/** The kinds of declaration of the status line, in this order. */
const KINDS = ['class', 'record', 'interface', 'type', 'enum'] as const;

type KindCounts = Readonly<Record<(typeof KINDS)[number], number>>;

/** "2 records, 1 enum": the kinds read, none at zero. */
function countList(
  counts: KindCounts,
  words: Readonly<Record<(typeof KINDS)[number], readonly [string, string]>>,
): string {
  return KINDS.filter((kind) => counts[kind] > 0)
    .map((kind) => `${String(counts[kind])} ${plural(counts[kind], ...words[kind])}`)
    .join(', ');
}

/** "a, b and c": the last two joined by the word given. */
function listOf(items: readonly string[], and: string): string {
  if (items.length < 2) return items.join('');
  return `${items.slice(0, -1).join(', ')} ${and} ${items[items.length - 1] ?? ''}`;
}

/** The interface texts of the type converter (D-042), English first, as on the mockup. */
export const texts = defineMessages({
  en: {
    toolName: 'Type converter',
    subtitle: 'From data to types, and from types to data.',
    from: 'From',
    to: 'To',
    json: 'JSON',
    typesGroup: 'Types',
    dataGroup: 'Data',
    languages: { ...LANGUAGES, 'json-example': 'Example JSON' },
    detected: 'detected',
    choose: 'Choose',
    fromLabel: (language: string) => `From: ${language}, detected`,
    swapName: 'Swap',
    swap: (from: string, to: string) => `${from} to ${to}`,
    swapUnavailable: (language: string) => `Zap does not read ${language} yet.`,
    unsupported: (language: string) => `${language} is not supported yet.`,
    unknownLanguage: 'Language not recognised.',
    open: 'Open',
    openFile: 'Open a file',
    copy: 'Copy',
    copyFile: (name: string) => `Copy ${name}`,
    save: 'Save',
    saveZip: 'Save as ZIP',
    options: 'Options',
    close: 'Close',
    copied: 'Copied',
    sourceLabel: 'Source',
    outputLabel: (language: string) => `Generated ${language}`,
    files: 'Files',
    status: {
      valid: (count: number, classes: boolean) =>
        `Valid JSON · ${String(count)} ${
          classes ? plural(count, 'class', 'classes') : plural(count, 'type', 'types')
        }`,
      invalid: 'Invalid JSON',
      read: (language: string, counts: KindCounts) =>
        `${language} read · ${countList(counts, {
          class: ['class', 'classes'],
          record: ['record', 'records'],
          interface: ['interface', 'interfaces'],
          type: ['type', 'types'],
          enum: ['enum', 'enums'],
        })}`,
      zip: (count: number) => `${String(count)} ${plural(count, 'file', 'files')} in the ZIP`,
      lastValid: 'Last valid version',
    },
    goTo: 'Go to the error',
    failures: {
      tooLarge: (size: string) => `This text weighs ${size}: Zap stops at 2 MB.`,
      tooDeep: (language: string) => `This ${language} is nested more than 64 levels deep.`,
      tooManyClasses: (language: string) => `This ${language} would give more than 500 classes.`,
      tooManyFields: (language: string) => `This ${language} would give more than 2,000 fields.`,
      outputTooLarge: (language: string) => `This ${language} would give more than 5 MB of code.`,
      timeout: 'The conversion took too long.',
      notText: 'This file is not a text.',
      firstOnly: 'Only the first file is open: the others are ignored.',
      noWorker: 'Your browser cannot run this processing here.',
      workerFailed: 'The processing stopped on an unexpected error.',
      noDeclaration: (language: string) =>
        language === 'TypeScript' || language === 'JSON Schema'
          ? `No type found in this ${language}.`
          : `No class found in this ${language}.`,
      readerUnavailable: (language: string) => `The ${language} reader could not load.`,
      invalidSource: 'This declaration cannot be read.',
      invalidSchema: (type?: string) =>
        type === undefined
          ? 'This JSON Schema cannot be read.'
          : `Unknown type in this JSON Schema: ${type}.`,
      tooComplex: 'This JSON Schema unfolds into types too large to write.',
    },
    losses: {
      notCarried: 'Not carried over: ',
      methods: (count: number) => `${String(count)} ${plural(count, 'method', 'methods')}`,
      unknown: (count: number) => `${plural(count, 'Unknown type', 'Unknown types')}: `,
      unreadable: (lines: readonly number[]) =>
        `${plural(lines.length, 'Line', 'Lines')} ${listOf(lines.map(String), 'and')} could not be read, skipped.`,
      others: (count: number) => `and ${String(count)} more`,
      unfollowed: (count: number) => `${plural(count, 'Reference', 'References')} not followed: `,
      missing: (count: number) => `${plural(count, 'Reference', 'References')} not found: `,
    },
    read: {
      title: 'Reading the JSON',
      dates: 'Recognise dates',
      dictionaries: 'Recognise dictionaries',
      merge: 'Merge the classes of the same shape',
    },
    readJava: {
      title: 'Reading the Java',
      optional: 'Optional<T> → optional field',
      nullable: 'Nullable object types (| null)',
    },
    fieldNames: {
      legend: 'Field names',
      json: 'As in the JSON',
      source: (language: string) => `As in the ${language}`,
    },
    example: {
      mainType: 'Main type',
      items: 'Items per list',
      optional: 'Optional fields',
      withNull: 'With null',
      omitted: 'Left out',
      indent: 'Indentation',
      tab: 'Tab',
      values: 'Values',
      valuesIntro: 'Guessed from the name and the type of each field, always the same: ',
      valuesIntroSchema:
        'Those the schema gives first (examples, default, const), else guessed from the name and the type of each field: ',
      enumValue: 'enumeration → first value.',
    },
    rootName: 'Main type name',
    rootNameSchema: 'Used when the schema has no title.',
    writeWith: 'Write with',
    none: 'None',
    package: 'Package',
    java: {
      style: 'Style',
      class: 'Class',
      annotations: 'Annotations',
      generate: 'Generate',
      accessors: 'Getters and setters',
      noArgs: 'Empty constructor',
      allArgs: 'Constructor with all the fields',
      builder: 'Builder',
      objectMethods: 'equals, hashCode and toString',
      lombokConstructors: '@NoArgsConstructor and @AllArgsConstructor',
      classes: 'Classes',
      nested: 'Nested',
      separate: 'Separate files',
      lists: 'Lists',
      dates: 'Dates',
      bigDecimal: 'Decimals as BigDecimal',
    },
    kotlin: {
      library: 'Library',
      properties: 'Properties',
      nullDefaults: 'Optional fields null by default',
    },
    csharp: {
      serializer: 'Annotations',
      properties: 'Properties',
      nullable: 'Nullable types (?)',
      namespace: 'Namespace',
      files: 'Files',
      single: 'One file',
      separate: 'Separate files',
    },
    python: {
      version: 'Version',
      modern: '3.10 and later',
    },
    go: {
      omitEmpty: 'omitempty on optional fields',
      pointers: 'Pointers for nullable values',
    },
    typescript: {
      readonly: 'Read-only fields (readonly)',
      exported: 'Export the types (export)',
    },
    zod: {
      inferTypes: 'Export the types (z.infer)',
      dates: 'Dates',
    },
    schema: {
      required: 'required from the fields present everywhere',
      closed: 'Closed objects (additionalProperties: false)',
    },
    help: {
      example: 'Try with the example',
      steps: [
        'Paste a JSON sample, Java or TypeScript types or a JSON Schema, type them, drop a file on it or click Open.',
        'Choose the language in To: the types appear on the right, with the options of that language in the panel.',
        'Copy the code, or save it: one file, or a ZIP when Java or C# classes go in separate files.',
      ],
      tips: [
        'An array of objects gives the best types: a key missing from one of them becomes optional.',
        'A key that is not a valid name is renamed, and an annotation keeps the JSON name.',
      ],
    },
  },
  fr: {
    toolName: 'Convertisseur de types',
    subtitle: 'Des données aux types, et des types aux données.',
    from: 'De',
    to: 'Vers',
    json: 'JSON',
    typesGroup: 'Types',
    dataGroup: 'Données',
    languages: { ...LANGUAGES, 'json-example': 'JSON d’exemple' },
    detected: 'détecté',
    choose: 'Choisir',
    fromLabel: (language: string) => `De\u00a0: ${language}, détecté`,
    swapName: 'Inverser',
    swap: (from: string, to: string) => `${from} vers ${to}`,
    swapUnavailable: (language: string) => `Zap ne lit pas encore le ${language}.`,
    unsupported: (language: string) => `Le ${language} n’est pas encore pris en charge.`,
    unknownLanguage: 'Langage non reconnu.',
    open: 'Ouvrir',
    openFile: 'Ouvrir un fichier',
    copy: 'Copier',
    copyFile: (name: string) => `Copier ${name}`,
    save: 'Enregistrer',
    saveZip: 'Enregistrer en ZIP',
    options: 'Options',
    close: 'Fermer',
    copied: 'Copié',
    sourceLabel: 'Source',
    outputLabel: (language: string) => `${language} généré`,
    files: 'Fichiers',
    status: {
      valid: (count: number, classes: boolean) =>
        `JSON valide · ${String(count)} ${
          classes ? plural(count, 'classe', 'classes') : plural(count, 'type', 'types')
        }`,
      invalid: 'JSON invalide',
      read: (language: string, counts: KindCounts) =>
        `${atStart(language)} lu · ${countList(counts, {
          class: ['classe', 'classes'],
          record: ['record', 'records'],
          interface: ['interface', 'interfaces'],
          type: ['type', 'types'],
          enum: ['enum', 'enums'],
        })}`,
      zip: (count: number) =>
        `${String(count)} ${plural(count, 'fichier', 'fichiers')} dans le ZIP`,
      lastValid: 'Dernière version valide',
    },
    goTo: 'Aller à l’erreur',
    failures: {
      tooLarge: (size: string) => `Ce texte pèse ${size}\u00a0: Zap s’arrête à 2\u00a0Mo.`,
      tooDeep: (language: string) =>
        `Ce ${inSentence(language)} est imbriqué sur plus de 64 niveaux.`,
      tooManyClasses: (language: string) =>
        `Ce ${inSentence(language)} donnerait plus de 500 classes.`,
      tooManyFields: (language: string) =>
        `Ce ${inSentence(language)} donnerait plus de 2\u00a0000 champs.`,
      outputTooLarge: (language: string) =>
        `Ce ${inSentence(language)} donnerait plus de 5\u00a0Mo de code.`,
      timeout: 'La conversion a pris trop de temps.',
      notText: 'Ce fichier n’est pas un texte.',
      firstOnly: 'Seul le premier fichier est ouvert\u00a0: les autres sont ignorés.',
      noWorker: 'Ton navigateur ne sait pas lancer ce traitement ici.',
      workerFailed: 'Le traitement s’est arrêté sur une erreur inattendue.',
      noDeclaration: (language: string) =>
        language === 'TypeScript' || language === 'JSON Schema'
          ? `Aucun type trouvé dans ce ${inSentence(language)}.`
          : `Aucune classe trouvée dans ce ${language}.`,
      readerUnavailable: (language: string) =>
        language === 'JSON Schema'
          ? 'Le lecteur de schéma JSON n’a pas pu se charger.'
          : `Le lecteur ${language} n’a pas pu se charger.`,
      invalidSource: 'Cette déclaration est illisible.',
      invalidSchema: (type?: string) =>
        type === undefined
          ? 'Ce schéma JSON est illisible.'
          : `Type inconnu dans ce schéma JSON\u00a0: ${type}.`,
      tooComplex: 'Ce schéma JSON se déplie en types trop grands pour être écrits.',
    },
    losses: {
      notCarried: 'Non repris\u00a0: ',
      methods: (count: number) => `${String(count)} ${plural(count, 'méthode', 'méthodes')}`,
      unknown: (count: number) => `${plural(count, 'Type inconnu', 'Types inconnus')}\u00a0: `,
      unreadable: (lines: readonly number[]) =>
        lines.length === 1
          ? `Ligne ${listOf(lines.map(String), 'et')} illisible, ignorée.`
          : `Lignes ${listOf(lines.map(String), 'et')} illisibles, ignorées.`,
      others: (count: number) => `et ${String(count)} ${plural(count, 'autre', 'autres')}`,
      unfollowed: (count: number) =>
        `${plural(count, 'Référence non suivie', 'Références non suivies')}\u00a0: `,
      missing: (count: number) =>
        `${plural(count, 'Référence introuvable', 'Références introuvables')}\u00a0: `,
    },
    read: {
      title: 'Lecture du JSON',
      dates: 'Reconnaître les dates',
      dictionaries: 'Reconnaître les dictionnaires',
      merge: 'Fusionner les classes de même forme',
    },
    readJava: {
      title: 'Lecture du Java',
      optional: 'Optional<T> → champ facultatif',
      nullable: 'Types objet nullables (| null)',
    },
    fieldNames: {
      legend: 'Noms des champs',
      json: 'Ceux du JSON',
      source: (language: string) => `Ceux du ${language}`,
    },
    example: {
      mainType: 'Type principal',
      items: 'Éléments par liste',
      optional: 'Champs facultatifs',
      withNull: 'Avec null',
      omitted: 'Retirés',
      indent: 'Indentation',
      tab: 'Tab',
      values: 'Valeurs',
      valuesIntro: 'Devinées d’après le nom et le type de chaque champ, toujours les mêmes\u00a0: ',
      valuesIntroSchema:
        'Celles du schéma d’abord (examples, default, const), sinon devinées d’après le nom et le type de chaque champ\u00a0: ',
      enumValue: 'énumération → première valeur.',
    },
    rootName: 'Nom du type principal',
    rootNameSchema: 'Sert quand le schéma n’a pas de title.',
    writeWith: 'Écrire avec',
    none: 'Aucune',
    package: 'Paquet',
    java: {
      style: 'Style',
      class: 'Classe',
      annotations: 'Annotations',
      generate: 'Générer',
      accessors: 'Getters et setters',
      noArgs: 'Constructeur vide',
      allArgs: 'Constructeur avec tous les champs',
      builder: 'Builder',
      objectMethods: 'equals, hashCode et toString',
      lombokConstructors: '@NoArgsConstructor et @AllArgsConstructor',
      classes: 'Classes',
      nested: 'Imbriquées',
      separate: 'Fichiers séparés',
      lists: 'Listes',
      dates: 'Dates',
      bigDecimal: 'Décimaux en BigDecimal',
    },
    kotlin: {
      library: 'Bibliothèque',
      properties: 'Propriétés',
      nullDefaults: 'Champs facultatifs à null par défaut',
    },
    csharp: {
      serializer: 'Annotations',
      properties: 'Propriétés',
      nullable: 'Types nullables (?)',
      namespace: 'Espace de noms',
      files: 'Fichiers',
      single: 'Un seul fichier',
      separate: 'Fichiers séparés',
    },
    python: {
      version: 'Version',
      modern: '3.10 et plus',
    },
    go: {
      omitEmpty: 'omitempty sur les champs facultatifs',
      pointers: 'Pointeurs pour les valeurs nullables',
    },
    typescript: {
      readonly: 'Champs en lecture seule (readonly)',
      exported: 'Exporter les types (export)',
    },
    zod: {
      inferTypes: 'Exporter les types (z.infer)',
      dates: 'Dates',
    },
    schema: {
      required: 'required d’après les champs présents partout',
      closed: 'Objets fermés (additionalProperties: false)',
    },
    help: {
      example: 'Essayer avec l’exemple',
      steps: [
        'Colle un exemple JSON, des types Java ou TypeScript ou un schéma JSON, tape-les, dépose un fichier dessus ou clique sur Ouvrir.',
        'Choisis le langage dans Vers\u00a0: les types s’affichent à droite, avec les options de ce langage dans le panneau.',
        'Copie le code, ou enregistre-le\u00a0: un fichier, ou un ZIP quand les classes Java ou C# vont dans des fichiers séparés.',
      ],
      tips: [
        'Un tableau d’objets donne les meilleurs types\u00a0: une clé absente de l’un d’eux devient facultative.',
        'Une clé qui n’est pas un nom valide est renommée, et une annotation garde le nom du JSON.',
      ],
    },
  },
});
