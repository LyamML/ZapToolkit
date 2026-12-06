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
} as const satisfies Record<TargetLanguage, string>;

function plural(count: number, one: string, many: string): string {
  return count === 1 ? one : many;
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
    languages: LANGUAGES,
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
      zip: (count: number) => `${String(count)} ${plural(count, 'file', 'files')} in the ZIP`,
      lastValid: 'Last valid version',
    },
    goTo: 'Go to the error',
    failures: {
      tooLarge: (size: string) => `This text weighs ${size}: Zap stops at 2 MB.`,
      tooDeep: 'This JSON is nested more than 64 levels deep.',
      tooManyClasses: 'This JSON would give more than 500 classes.',
      tooManyFields: 'This JSON would give more than 2,000 fields.',
      timeout: 'The conversion took too long.',
      notText: 'This file is not a text.',
      firstOnly: 'Only the first file is open: the others are ignored.',
      noWorker: 'Your browser cannot run this processing here.',
      workerFailed: 'The processing stopped on an unexpected error.',
    },
    read: {
      title: 'Reading the JSON',
      dates: 'Recognise dates',
      dictionaries: 'Recognise dictionaries',
      merge: 'Merge the classes of the same shape',
    },
    rootName: 'Main type name',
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
        'Paste a JSON sample, type it, drop a file on it or click Open.',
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
    languages: LANGUAGES,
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
      zip: (count: number) =>
        `${String(count)} ${plural(count, 'fichier', 'fichiers')} dans le ZIP`,
      lastValid: 'Dernière version valide',
    },
    goTo: 'Aller à l’erreur',
    failures: {
      tooLarge: (size: string) => `Ce texte pèse ${size}\u00a0: Zap s’arrête à 2\u00a0Mo.`,
      tooDeep: 'Ce JSON est imbriqué sur plus de 64 niveaux.',
      tooManyClasses: 'Ce JSON donnerait plus de 500 classes.',
      tooManyFields: 'Ce JSON donnerait plus de 2\u00a0000 champs.',
      timeout: 'La conversion a pris trop de temps.',
      notText: 'Ce fichier n’est pas un texte.',
      firstOnly: 'Seul le premier fichier est ouvert\u00a0: les autres sont ignorés.',
      noWorker: 'Ton navigateur ne sait pas lancer ce traitement ici.',
      workerFailed: 'Le traitement s’est arrêté sur une erreur inattendue.',
    },
    read: {
      title: 'Lecture du JSON',
      dates: 'Reconnaître les dates',
      dictionaries: 'Reconnaître les dictionnaires',
      merge: 'Fusionner les classes de même forme',
    },
    rootName: 'Nom du type principal',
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
        'Colle un exemple JSON, tape-le, dépose un fichier dessus ou clique sur Ouvrir.',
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
