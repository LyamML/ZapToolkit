import { defineMessages } from '../../app/i18n/translations';
import type { LossKind } from '../../engines/data/model/Loss';
import type { SourceIssueReason } from '../../engines/data/DataError';

function plural(count: number, one: string, many: string): string {
  return count === 1 ? one : many;
}

/** What a loss message is built from: how many, the first things and places concerned. */
export interface LossView {
  readonly count: number;
  /** "a, b and c": the items, ready to read. */
  readonly items: string;
  /** The breakdown of guessed types, ready to read. */
  readonly breakdown: string;
  /** The line numbers, ready to read. */
  readonly where: string;
}

type LossMessages = Readonly<Record<LossKind, (view: LossView) => string>>;

type ReasonMessages = Readonly<Record<SourceIssueReason, string>>;

const en = {
  toolName: 'Data formats',
  subtitle: 'CSV, TSV, JSON, YAML, XML and TOML, both ways.',
  from: 'From',
  to: 'To',
  detected: 'detected',
  fromLabel: (format: string) => `From: ${format}, detected`,
  swapName: (from: string, to: string) => `Swap: ${from} to ${to}`,
  swapTitle: (from: string, to: string) => `${from} to ${to}`,
  swapNothing: 'Nothing to swap.',
  notRecognised: 'Format not recognised.',
  choose: 'Choose',
  sameFormat: 'To change this format, use the dedicated tool.',
  open: 'Open',
  openFile: 'Open a file',
  clear: 'Clear',
  copy: 'Copy',
  copyOutput: (format: string) => `Copy the ${format}`,
  copied: 'Copied',
  save: 'Save',
  saveAs: (extension: string) => `Save as ${extension}`,
  saveBom: 'Save with a UTF-8 BOM',
  saveBomHint: 'Excel',
  copyText: 'Copy the text',
  options: 'Settings',
  close: 'Close',
  sourceLabel: 'Source',
  outputLabel: (format: string) => `Output ${format}`,
  lastValid: 'last valid version',
  goTo: 'Go to the error',
  seeLine: (line: number) => `See line ${String(line)}`,
  workshop: 'JSON workshop',
  workshopName: 'Open in the JSON workshop',
  types: 'Types',
  typesName: 'Open in the type converter',
  csvWorkshop: 'CSV workshop',
  csvWorkshopName: 'Open in the CSV workshop',
  status: {
    empty: 'Empty',
    delimited: (format: string, rows: number, columns: number) =>
      `${format} read · ${String(rows)} ${plural(rows, 'row', 'rows')} × ${String(columns)} ${plural(columns, 'column', 'columns')}`,
    xml: (elements: number, depth: number) =>
      `XML well formed · ${String(elements)} ${plural(elements, 'element', 'elements')} · depth ${String(depth)}`,
    yaml: (documents: number) =>
      `YAML read · ${String(documents)} ${plural(documents, 'document', 'documents')}`,
    valid: (format: string, depth: number) => `${format} valid · depth ${String(depth)}`,
    invalid: (format: string) => `${format} invalid · 1 error`,
    unknown: 'Format not recognised',
    stale: 'The output is not up to date',
    delimiter: (name: string, detected: boolean) =>
      `separator ${name}${detected ? ' detected' : ''}`,
    written: (format: string, lines: number) =>
      `${format} · ${String(lines)} ${plural(lines, 'line', 'lines')}`,
  },
  pill: {
    valid: (format: string) => `${format} valid`,
    losses: (count: number) => `${String(count)} ${plural(count, 'loss', 'losses')}`,
    table: (rows: number, columns: number) =>
      `${String(rows)} ${plural(rows, 'row', 'rows')} × ${String(columns)} ${plural(columns, 'column', 'columns')}`,
  },
  delimiters: {
    auto: (detected: string | undefined) =>
      detected === undefined ? 'Detect' : `Detect ( ${detected} )`,
    ',': 'Comma ( , )',
    ';': 'Semicolon ( ; )',
    '\t': 'Tab',
    '|': 'Bar ( | )',
  },
  encodings: { auto: 'Automatic', 'utf-8': 'UTF-8', 'windows-1252': 'Windows-1252' },
  panel: {
    reading: (format: string) => `Reading · ${format}`,
    output: (format: string) => `Output · ${format}`,
    separator: 'Separator',
    header: 'The first line is the header',
    encoding: 'Encoding',
    trim: 'Trim the cells',
    skipEmptyLines: 'Skip the empty lines',
    guessTypes: 'Recognise numbers, booleans and null',
    guessTypesHint: 'Leading zeros (001) and identifiers of more than 15 digits stay text.',
    xmlGuessTypes: 'Keep numbers and booleans',
    emptyCells: 'Empty cells',
    emptyText: 'Empty text',
    nullCells: 'null',
    omitCells: 'Omitted',
    shape: 'Shape',
    objects: 'Array of objects',
    arrays: 'Array of arrays',
    nestHeaders: 'Nest the headers like a.b',
    alwaysArray: 'Always arrays',
    alwaysArrayHint: 'Even for an element that appears once.',
    trimTags: 'Remove the spaces between the tags',
    xmlRead:
      'Attributes become @id keys, text mixed with elements becomes #text. Comments are ignored.',
    jsonRead: 'A broken JSON is fixed in the JSON workshop.',
    quotes: 'Quotes',
    quoteNeeded: 'If needed',
    quoteAlways: 'Always',
    writeHeader: 'Write the header line',
    excel: 'For Excel (FR)',
    excelHint: 'Semicolon separator, UTF-8 with BOM, Windows line endings.',
    bom: 'Add a UTF-8 BOM',
    crlf: 'Windows line ending (CRLF)',
    formulaGuard: 'Protect formulas',
    formulaGuardHint:
      'Adds an apostrophe before cells that start with =, +, - or @. It becomes part of the value.',
    indent: 'Indentation',
    tab: 'Tab',
    minified: 'Minified',
    sortKeys: 'Sort the keys',
    foldLongText: 'Wrap long texts',
    yamlHint: 'Ambiguous texts (“yes”, “123”, “null”) are put in quotes.',
    rootName: 'Root element',
    rootNameHint: 'Used when the JSON does not have a single key at the root.',
    declaration: 'Declaration <?xml ?>',
    xmlWrite: 'Going back to XML is faithful only for a JSON that follows the @name, #text rule.',
    nulls: 'Null values',
    nullDrop: 'Skip the key',
    nullError: 'Refuse',
    tomlHint: 'The root must be an object. An array alone is refused.',
    jsonlHint: 'One line per item of the array. The source must be an array.',
  },
  failures: {
    tooLarge: (size: string, limit: string) => `This text weighs ${size}: Zap stops at ${limit}.`,
    tooDeep: 'This document is nested more than 128 levels deep.',
    tooBigToPass: 'This text is too large to be passed on. Save it, then open the file.',
    tooManyCells: 'This table has more than 1,000,000 cells.',
    tooManyColumns: 'This table has more than 10,000 columns.',
    tooManyElements: 'This XML has more than 500,000 elements.',
    lineTooLong: 'A line of this CSV is longer than 1 million characters.',
    aliasLimit: 'This YAML expands too many aliases (more than 100).',
    anchorLimit: 'This YAML defines too many anchors (more than 1,000).',
    xmlEntities: 'This XML declares entities: Zap does not expand them.',
    notTabular: 'An array is expected to write a table.',
    tomlRoot: 'TOML wants an object at the root.',
    tomlNull: (path: string) => `TOML cannot write null (at ${path}).`,
    integerRange: (path: string) =>
      `This integer does not fit in 64 bits: TOML cannot write it (at ${path}).`,
    tomlCharacter: (character: string, path: string) =>
      `The character ${character} cannot be written in TOML (at ${path}).`,
    xmlCharacter: (character: string, path: string) =>
      `The character ${character} is not allowed in XML (at ${path}).`,
    notRepresentable: (path: string) => `This value cannot be written in that format (at ${path}).`,
    outputTooLarge: 'This conversion would give more than 50 MB.',
    notText: 'This file is not a text.',
    unknownFormat: 'Format not recognised.',
    sameFormat: 'Choose another format in To.',
    forbiddenKey: (key: string) => `“${key}” is not allowed in a nested header.`,
    headerConflict: (key: string) => `The header “${key}” is both a value and a group.`,
    readerUnavailable: (format: string) => `The ${format} reader could not load.`,
    timeout: 'The conversion took too long.',
    workerFailed: 'The processing stopped on an unexpected error.',
    noWorker: 'Your browser cannot run this processing here.',
    firstOnly: 'Only the first file is open: the others are ignored.',
    notUtf8: 'This file is not in UTF-8. It is read as Windows-1252.',
  },
  reasons: {
    'csv-unclosed-quote': 'A quote is never closed.',
    'csv-text-after-quote': 'Text follows a closing quote.',
    json: 'This JSON is not valid.',
    'yaml-syntax': 'This YAML is not valid.',
    'yaml-duplicate-key': 'A key appears twice.',
    'yaml-tab-indent': 'YAML does not accept tabs to indent.',
    'yaml-complex-key': 'A YAML key is not a simple text.',
    'xml-tag': 'A tag is badly closed or badly named.',
    'xml-attribute': 'An attribute is badly written.',
    'xml-structure': 'The tags are not nested correctly.',
    'xml-character': 'A character is not allowed in XML.',
    'xml-unknown-entity': 'This entity is not known.',
    'toml-syntax': 'This TOML is not valid.',
    'toml-duplicate-key': 'A key appears twice.',
  } satisfies ReasonMessages,
  position: (line: number, column: number) => `Line ${String(line)}, column ${String(column)}`,
  losses: {
    prefix: 'Lost on the way: ',
    notePrefix: 'Note: ',
    others: (count: number) => `and ${String(count)} more`,
    details: 'Details',
    more: (count: number) => `and ${String(count)} more places`,
    kinds: {
      'comments-dropped': ({ count }) => `Comments not kept (${String(count)}).`,
      'yaml-anchors-expanded': ({ count }) =>
        `Anchors expanded (${String(count)} ${plural(count, 'alias', 'aliases')}).`,
      'yaml-multi-document': ({ count }) => `${String(count)} documents joined in one array.`,
      'yaml-custom-tag': ({ items, count }) =>
        `${plural(count, 'Tag', 'Tags')} ${items} read as text.`,
      'yaml-nonstring-key': ({ items, count }) =>
        `${plural(count, 'Key', 'Keys')} ${items} turned into text.`,
      'yaml-boolean-word': ({ items }) => `${items} kept as text (YAML 1.2).`,
      'xml-attributes': ({ count }) => `Attributes written as @name keys (${String(count)}).`,
      'xml-mixed-content': ({ count }) =>
        `Text mixed with tags: the order is not kept (${String(count)} ${plural(count, 'element', 'elements')}).`,
      'xml-doctype': () => 'DOCTYPE ignored.',
      'xml-processing-instruction': ({ count }) =>
        `Processing instructions ignored (${String(count)}).`,
      'xml-name-sanitized': ({ items }) => `Names rewritten: ${items}.`,
      'toml-datetime-as-text': ({ count }) =>
        `${String(count)} ${plural(count, 'date', 'dates')} read as text.`,
      'toml-null-dropped': ({ count }) =>
        `${String(count)} null ${plural(count, 'value', 'values')} removed.`,
      'non-finite-number': ({ items }) => `${items} read as text.`,
      'type-guessed': ({ breakdown }) => `Types guessed: ${breakdown}.`,
      'null-as-empty': ({ count }) =>
        `${String(count)} null ${plural(count, 'value', 'values')} written as empty cells.`,
      'ragged-row': ({ count, where }) =>
        `${String(count)} irregular ${plural(count, 'row', 'rows')}${where === '' ? '' : ` (${where})`}.`,
      'duplicate-key': ({ items }) => `Repeated keys or columns: ${items}.`,
      'formula-neutralized': ({ count }) =>
        `${String(count)} ${plural(count, 'value', 'values')} changed (apostrophe added).`,
      'structure-flattened': ({ count }) =>
        `Nested objects flattened or written as text in cells (${String(count)}).`,
      'single-line-output': () => 'One line written.',
      'number-too-large': ({ items }) => `${items} will read as infinite.`,
      'toml-key-order': () => 'Keys moved before the tables.',
      'xml-array-item': ({ count }) =>
        `Nested lists written as <item> elements (${String(count)}).`,
      'xml-empty-value': ({ count }) =>
        `Empty values written as empty elements (${String(count)}).`,
    } satisfies LossMessages,
    numbers: (count: number) => `${String(count)} ${plural(count, 'number', 'numbers')}`,
    booleans: (count: number) => `${String(count)} ${plural(count, 'boolean', 'booleans')}`,
    nulls: (count: number) => `${String(count)} null`,
    lines: (lines: string) => `lines ${lines}`,
    line: (line: string) => `line ${line}`,
    and: 'and',
  },
  help: {
    example: 'Try with the example',
    steps: [
      'Paste a text, type it, drop a file on it or click Open: the format is detected.',
      'Choose the other format in To: the result appears on the right, with the settings of both formats in the panel.',
      'Copy the result, or save it. For Excel in France, tick For Excel (FR) before saving.',
    ],
    tips: [
      'Leading zeros (001), phone numbers and identifiers of more than 15 digits stay text, and numbers are never rounded.',
      'XML becomes JSON with the attributes as @name keys, the text as #text and a repeated element as an array. A line under the result tells what a format cannot carry.',
      'A cell that starts with =, +, - or @ gets an apostrophe in a CSV, so that a spreadsheet does not run it as a formula. You can turn that off.',
    ],
  },
};

type DataTexts = typeof en;

const fr: DataTexts = {
  toolName: 'Formats de données',
  subtitle: 'CSV, TSV, JSON, YAML, XML et TOML, dans les deux sens.',
  from: 'De',
  to: 'Vers',
  detected: 'détecté',
  fromLabel: (format) => `De\u00a0: ${format}, détecté`,
  swapName: (from, to) => `Inverser\u00a0: ${from} vers ${to}`,
  swapTitle: (from, to) => `${from} vers ${to}`,
  swapNothing: 'Rien à inverser.',
  notRecognised: 'Format non reconnu.',
  choose: 'Choisir',
  sameFormat: 'Pour reformater ce format, utilise l’outil dédié.',
  open: 'Ouvrir',
  openFile: 'Ouvrir un fichier',
  clear: 'Effacer',
  copy: 'Copier',
  copyOutput: (format) => `Copier le ${format}`,
  copied: 'Copié',
  save: 'Enregistrer',
  saveAs: (extension) => `Enregistrer en ${extension}`,
  saveBom: 'Enregistrer avec BOM UTF-8',
  saveBomHint: 'Excel',
  copyText: 'Copier le texte',
  options: 'Réglages',
  close: 'Fermer',
  sourceLabel: 'Source',
  outputLabel: (format) => `Sortie ${format}`,
  lastValid: 'dernière version valide',
  goTo: 'Aller à l’erreur',
  seeLine: (line) => `Voir la ligne ${String(line)}`,
  workshop: 'Atelier JSON',
  workshopName: 'Ouvrir dans l’Atelier JSON',
  types: 'Types',
  typesName: 'Ouvrir dans le Convertisseur de types',
  csvWorkshop: 'Atelier CSV',
  csvWorkshopName: 'Ouvrir dans l’Atelier CSV',
  status: {
    empty: 'Vide',
    delimited: (format, rows, columns) =>
      `${format} lu · ${String(rows)} ${plural(rows, 'ligne', 'lignes')} × ${String(columns)} ${plural(columns, 'colonne', 'colonnes')}`,
    xml: (elements, depth) =>
      `XML bien formé · ${String(elements)} ${plural(elements, 'élément', 'éléments')} · profondeur ${String(depth)}`,
    yaml: (documents) =>
      `YAML lu · ${String(documents)} ${plural(documents, 'document', 'documents')}`,
    valid: (format, depth) => `${format} valide · profondeur ${String(depth)}`,
    invalid: (format) => `${format} invalide · 1 erreur`,
    unknown: 'Format non reconnu',
    stale: 'La sortie n’est pas à jour',
    delimiter: (name, detected) => `séparateur ${name}${detected ? ' détecté' : ''}`,
    written: (format, lines) => `${format} · ${String(lines)} ${plural(lines, 'ligne', 'lignes')}`,
  },
  pill: {
    valid: (format) => `${format} valide`,
    losses: (count) => `${String(count)} ${plural(count, 'perte', 'pertes')}`,
    table: (rows, columns) =>
      `${String(rows)} ${plural(rows, 'ligne', 'lignes')} × ${String(columns)} ${plural(columns, 'colonne', 'colonnes')}`,
  },
  delimiters: {
    auto: (detected) => (detected === undefined ? 'Détecter' : `Détecter ( ${detected} )`),
    ',': 'Virgule ( , )',
    ';': 'Point-virgule ( ; )',
    '\t': 'Tabulation',
    '|': 'Barre verticale ( | )',
  },
  encodings: { auto: 'Automatique', 'utf-8': 'UTF-8', 'windows-1252': 'Windows-1252' },
  panel: {
    reading: (format) => `Lecture · ${format}`,
    output: (format) => `Sortie · ${format}`,
    separator: 'Séparateur',
    header: 'La première ligne est l’en-tête',
    encoding: 'Encodage',
    trim: 'Rogner les cellules',
    skipEmptyLines: 'Ignorer les lignes vides',
    guessTypes: 'Reconnaître nombres, booléens et null',
    guessTypesHint:
      'Les zéros de tête (001) et les identifiants de plus de 15 chiffres restent du texte.',
    xmlGuessTypes: 'Garder les nombres et les booléens',
    emptyCells: 'Cellules vides',
    emptyText: 'Texte vide',
    nullCells: 'null',
    omitCells: 'Omises',
    shape: 'Forme',
    objects: 'Tableau d’objets',
    arrays: 'Tableau de tableaux',
    nestHeaders: 'Imbriquer les en-têtes a.b',
    alwaysArray: 'Toujours des tableaux',
    alwaysArrayHint: 'Même pour un élément qui n’apparaît qu’une fois.',
    trimTags: 'Retirer les espaces entre les balises',
    xmlRead:
      'Les attributs deviennent des clés @id, le texte mêlé à des éléments devient #text. Les commentaires sont ignorés.',
    jsonRead: 'Un JSON cassé se répare dans l’Atelier JSON.',
    quotes: 'Guillemets',
    quoteNeeded: 'Si besoin',
    quoteAlways: 'Toujours',
    writeHeader: 'Écrire la ligne d’en-tête',
    excel: 'Pour Excel (FR)',
    excelHint: 'Séparateur ;, UTF-8 avec BOM, fin de ligne Windows.',
    bom: 'Ajouter un BOM UTF-8',
    crlf: 'Fin de ligne Windows (CRLF)',
    formulaGuard: 'Protéger les formules',
    formulaGuardHint:
      'Ajoute une apostrophe devant les cellules qui commencent par =, +, - ou @. Elle fait partie de la valeur.',
    indent: 'Indentation',
    tab: 'Tab',
    minified: 'Minifié',
    sortKeys: 'Trier les clés',
    foldLongText: 'Couper les longs textes',
    yamlHint: 'Les textes ambigus (« oui », « 123 », « null ») sont mis entre guillemets.',
    rootName: 'Élément racine',
    rootNameHint: 'Utilisé quand le JSON n’a pas une seule clé à la racine.',
    declaration: 'Déclaration <?xml ?>',
    xmlWrite: 'Le retour en XML n’est fidèle que pour un JSON qui suit la règle @nom, #text.',
    nulls: 'Valeurs null',
    nullDrop: 'Ignorer la clé',
    nullError: 'Refuser',
    tomlHint: 'La racine doit être un objet. Un tableau seul est refusé.',
    jsonlHint: 'Une ligne par élément du tableau. La source doit être un tableau.',
  },
  failures: {
    tooLarge: (size, limit) => `Ce texte pèse ${size}\u00a0: Zap s’arrête à ${limit}.`,
    tooDeep: 'Ce document est imbriqué sur plus de 128 niveaux.',
    tooBigToPass: 'Ce texte est trop grand pour être passé. Enregistre-le, puis ouvre le fichier.',
    tooManyCells: 'Ce tableau dépasse 1\u00a0000\u00a0000 de cellules.',
    tooManyColumns: 'Ce tableau dépasse 10\u00a0000 colonnes.',
    tooManyElements: 'Ce XML dépasse 500\u00a0000 éléments.',
    lineTooLong: 'Une ligne de ce CSV dépasse 1 million de caractères.',
    aliasLimit: 'Ce YAML développe trop d’alias (plus de 100).',
    anchorLimit: 'Ce YAML définit trop d’ancres (plus de 1\u00a0000).',
    xmlEntities: 'Ce XML déclare des entités\u00a0: Zap ne les développe pas.',
    notTabular: 'Un tableau est attendu pour écrire une table.',
    tomlRoot: 'TOML veut un objet à la racine.',
    tomlNull: (path) => `TOML ne peut pas écrire null (à ${path}).`,
    integerRange: (path) =>
      `Cet entier dépasse 64 bits\u00a0: TOML ne peut pas l’écrire (à ${path}).`,
    tomlCharacter: (character, path) =>
      `Le caractère ${character} ne peut pas s’écrire en TOML (à ${path}).`,
    xmlCharacter: (character, path) =>
      `Le caractère ${character} n’est pas permis en XML (à ${path}).`,
    notRepresentable: (path) => `Cette valeur ne peut pas s’écrire dans ce format (à ${path}).`,
    outputTooLarge: 'Cette conversion donnerait plus de 50 Mo.',
    notText: 'Ce fichier n’est pas un texte.',
    unknownFormat: 'Format non reconnu.',
    sameFormat: 'Choisis un autre format dans Vers.',
    forbiddenKey: (key) => `« ${key} » n’est pas permis dans un en-tête imbriqué.`,
    headerConflict: (key) => `L’en-tête « ${key} » est à la fois une valeur et un groupe.`,
    readerUnavailable: (format) => `Le lecteur ${format} n’a pas pu se charger.`,
    timeout: 'La conversion a pris trop de temps.',
    workerFailed: 'Le traitement s’est arrêté sur une erreur inattendue.',
    noWorker: 'Ton navigateur ne sait pas lancer ce traitement ici.',
    firstOnly: 'Seul le premier fichier est ouvert\u00a0: les autres sont ignorés.',
    notUtf8: 'Ce fichier n’est pas en UTF-8. Il est lu en Windows-1252.',
  },
  reasons: {
    'csv-unclosed-quote': 'Un guillemet n’est jamais fermé.',
    'csv-text-after-quote': 'Du texte suit un guillemet fermant.',
    json: 'Ce JSON n’est pas valide.',
    'yaml-syntax': 'Ce YAML n’est pas valide.',
    'yaml-duplicate-key': 'Une clé est présente deux fois.',
    'yaml-tab-indent': 'YAML n’accepte pas les tabulations pour indenter.',
    'yaml-complex-key': 'Une clé YAML n’est pas un texte simple.',
    'xml-tag': 'Une balise est mal fermée ou mal nommée.',
    'xml-attribute': 'Un attribut est mal écrit.',
    'xml-structure': 'Les balises ne sont pas imbriquées correctement.',
    'xml-character': 'Un caractère n’est pas permis en XML.',
    'xml-unknown-entity': 'Cette entité n’est pas connue.',
    'toml-syntax': 'Ce TOML n’est pas valide.',
    'toml-duplicate-key': 'Une clé est présente deux fois.',
  },
  position: (line, column) => `Ligne ${String(line)}, colonne ${String(column)}`,
  losses: {
    prefix: 'Perdu en route\u00a0: ',
    notePrefix: 'À noter\u00a0: ',
    others: (count) => `et ${String(count)} autres`,
    details: 'Détails',
    more: (count) => `et ${String(count)} autres endroits`,
    kinds: {
      'comments-dropped': ({ count }) => `Commentaires non conservés (${String(count)}).`,
      'yaml-anchors-expanded': ({ count }) => `Ancres développées (${String(count)} alias).`,
      'yaml-multi-document': ({ count }) => `${String(count)} documents réunis en un tableau.`,
      'yaml-custom-tag': ({ items, count }) =>
        `${plural(count, 'Balise', 'Balises')} ${items} ${plural(count, 'lue', 'lues')} comme texte.`,
      'yaml-nonstring-key': ({ items, count }) =>
        `${plural(count, 'Clé', 'Clés')} ${items} ${plural(count, 'convertie', 'converties')} en texte.`,
      'yaml-boolean-word': ({ items }) => `${items} gardé comme texte (YAML 1.2).`,
      'xml-attributes': ({ count }) => `Attributs écrits en clés @nom (${String(count)}).`,
      'xml-mixed-content': ({ count }) =>
        `Texte mêlé à des balises\u00a0: l’ordre n’est pas gardé (${String(count)} ${plural(count, 'élément', 'éléments')}).`,
      'xml-doctype': () => 'DOCTYPE ignoré.',
      'xml-processing-instruction': ({ count }) =>
        `Instructions de traitement ignorées (${String(count)}).`,
      'xml-name-sanitized': ({ items }) => `Noms réécrits\u00a0: ${items}.`,
      'toml-datetime-as-text': ({ count }) =>
        `${String(count)} ${plural(count, 'date lue', 'dates lues')} comme texte.`,
      'toml-null-dropped': ({ count }) =>
        `${String(count)} ${plural(count, 'valeur null retirée', 'valeurs null retirées')}.`,
      'non-finite-number': ({ items }) => `${items} lu comme texte.`,
      'type-guessed': ({ breakdown }) => `Types déduits\u00a0: ${breakdown}.`,
      'null-as-empty': ({ count }) =>
        `${String(count)} ${plural(count, 'valeur null écrite', 'valeurs null écrites')} comme cellule vide.`,
      'ragged-row': ({ count, where }) =>
        `${String(count)} ${plural(count, 'ligne irrégulière', 'lignes irrégulières')}${where === '' ? '' : ` (${where})`}.`,
      'duplicate-key': ({ items }) => `Clés ou colonnes en double\u00a0: ${items}.`,
      'formula-neutralized': ({ count }) =>
        `${String(count)} ${plural(count, 'valeur modifiée', 'valeurs modifiées')} (apostrophe ajoutée).`,
      'structure-flattened': ({ count }) =>
        `Objets imbriqués aplatis ou écrits en texte dans les cellules (${String(count)}).`,
      'single-line-output': () => 'Une seule ligne écrite.',
      'number-too-large': ({ items }) => `${items} sera lu comme infini.`,
      'toml-key-order': () => 'Clés déplacées avant les tables.',
      'xml-array-item': ({ count }) =>
        `Listes imbriquées écrites en éléments <item> (${String(count)}).`,
      'xml-empty-value': ({ count }) =>
        `Valeurs vides écrites en éléments vides (${String(count)}).`,
    },
    numbers: (count) => `${String(count)} ${plural(count, 'nombre', 'nombres')}`,
    booleans: (count) => `${String(count)} ${plural(count, 'booléen', 'booléens')}`,
    nulls: (count) => `${String(count)} null`,
    lines: (lines) => `lignes ${lines}`,
    line: (line) => `ligne ${line}`,
    and: 'et',
  },
  help: {
    example: 'Essayer avec l’exemple',
    steps: [
      'Colle un texte, tape-le, dépose un fichier dessus ou clique sur Ouvrir\u00a0: le format est détecté.',
      'Choisis l’autre format dans Vers\u00a0: le résultat s’affiche à droite, avec les réglages des deux formats dans le panneau.',
      'Copie le résultat, ou enregistre-le. Pour Excel en France, coche Pour Excel (FR) avant d’enregistrer.',
    ],
    tips: [
      'Les zéros de tête (001), les numéros de téléphone et les identifiants de plus de 15 chiffres restent du texte, et un nombre n’est jamais arrondi.',
      'Le XML devient du JSON avec les attributs en clés @nom, le texte en #text et un élément répété en tableau. Une ligne sous le résultat dit ce qu’un format ne peut pas porter.',
      'Une cellule qui commence par =, +, - ou @ reçoit une apostrophe dans un CSV, pour qu’un tableur ne l’exécute pas comme une formule. Tu peux le désactiver.',
    ],
  },
};

/** The interface texts of the data formats tool (D-042), English first, as on the mockup. */
export const texts = defineMessages<DataTexts>({ en, fr });
