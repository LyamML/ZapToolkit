import type { Locale } from '../../app/i18n/Locale';
import { defineMessages, type Translations } from '../../app/i18n/translations';
import type { JsonIssue, JsonIssueCode } from '../../engines/json/JsonParser';
import type { RepairChange, RepairKind } from '../../engines/json/JsonRepair';
import type { SchemaIssueParams } from '../../engines/json/SchemaValidator';
import type { JsonFailure, JsonRequestType, SchemaIssueView } from '../../workers/jsonProtocol';

const KB = 1024;
const MB = 1024 * 1024;

/**
 * Found by the page, not by the worker: a file that is not UTF-8 text (spec E6), or several
 * files dropped at once, of which only the first is open (U12).
 */
export type PageFailure =
  JsonFailure | { readonly code: 'not-text' } | { readonly code: 'first-only' };

interface Sentences {
  readonly quote: (text: string) => string;
  readonly list: (items: readonly string[]) => string;
  readonly bytes: (value: string, unit: 'B' | 'KB' | 'MB') => string;
  readonly position: (line: number, column: number) => string;
  readonly issues: Readonly<
    Record<JsonIssueCode, (issue: JsonIssue, q: (t: string) => string) => string>
  >;
  readonly status: {
    readonly valid: (size: string) => string;
    readonly invalid: string;
    readonly empty: string;
    readonly lastValid: string;
    readonly results: (count: number) => string;
    /** Declarations written: interfaces, and the alias of a root that is not an object. */
    readonly types: (count: number) => string;
    readonly rows: (count: string, total: number) => string;
    readonly schemaDraft: (draft: string) => string;
    readonly respects: string;
    readonly breaks: string;
    readonly draftRead: (draft: string) => string;
    readonly draftDefault: (draft: string) => string;
    readonly exampleValid: string;
    readonly exampleInvalid: string;
    readonly tableRows: (shown: string, total: string) => string;
  };
  readonly errors: (count: number) => string;
  readonly more: (count: string) => string;
  readonly duplicate: (key: string, first: number, last: number) => string;
  readonly schemaPrefix: string;
  readonly queryColumn: (column: number) => string;
  readonly resultTooLarge: string;
  readonly failures: Readonly<
    Record<
      Exclude<PageFailure['code'], 'invalid-json' | 'superseded'>,
      (failure: PageFailure) => string
    >
  >;
  readonly timeouts: Readonly<Record<JsonRequestType, string>>;
  readonly repairs: Readonly<Record<RepairKind, (count: number) => string>>;
  readonly lines: (lines: readonly number[]) => string;
  readonly types: Readonly<Record<string, string>>;
  /** The same names with their article, for "a text is expected". */
  readonly kinds: Readonly<Record<string, string>>;
  readonly expected: (expected: string, actual: string) => string;
  readonly schemaIssues: {
    readonly type: (p: SchemaIssueParams) => string;
    readonly enum: (p: SchemaIssueParams, q: (t: string) => string) => string;
    readonly const: (p: SchemaIssueParams, q: (t: string) => string) => string;
    readonly required: (p: SchemaIssueParams, q: (t: string) => string) => string;
    readonly additional: (p: SchemaIssueParams, q: (t: string) => string) => string;
    readonly minLength: (p: SchemaIssueParams) => string;
    readonly maxLength: (p: SchemaIssueParams) => string;
    readonly minimum: (p: SchemaIssueParams) => string;
    readonly maximum: (p: SchemaIssueParams) => string;
    readonly exclusiveMinimum: (p: SchemaIssueParams) => string;
    readonly exclusiveMaximum: (p: SchemaIssueParams) => string;
    readonly multipleOf: (p: SchemaIssueParams) => string;
    readonly minItems: (p: SchemaIssueParams) => string;
    readonly maxItems: (p: SchemaIssueParams) => string;
    readonly uniqueItems: () => string;
    readonly minProperties: (p: SchemaIssueParams) => string;
    readonly maxProperties: (p: SchemaIssueParams) => string;
    readonly pattern: (p: SchemaIssueParams) => string;
    readonly format: (p: SchemaIssueParams) => string;
    readonly anyOf: () => string;
    readonly oneOf: () => string;
    readonly not: () => string;
    readonly other: (keyword: string) => string;
  };
}

const plural = (count: number, one: string, many: string): string => (count === 1 ? one : many);

const sentences: Translations<Sentences> = defineMessages<Sentences>({
  en: {
    quote: (text) => `“${text}”`,
    list: (items) =>
      items.length <= 1
        ? items.join('')
        : `${items.slice(0, -1).join(', ')} or ${items.at(-1) ?? ''}`,
    bytes: (value, unit) => `${value} ${{ B: 'bytes', KB: 'KB', MB: 'MB' }[unit]}`,
    position: (line, column) => `Line ${String(line)}, column ${String(column)}`,
    issues: {
      'single-quotes': () => 'Texts are written between double quotes ("), not single ones (\').',
      'smart-quotes': () => 'Texts are written between straight double quotes ("), not curly ones.',
      'trailing-comma': (issue, q) => `Extra comma before ${q(issue.expected ?? '}')}.`,
      'missing-comma': () => 'A comma is missing between two values.',
      'missing-colon': () => 'A colon (:) is missing after the key.',
      'unquoted-key': (issue, q) =>
        `The name ${q(issue.text ?? '')} must be between double quotes.`,
      comment: () => 'JSON does not accept comments.',
      'unexpected-end': (issue, q) =>
        issue.expected === undefined
          ? 'The JSON stops before its end.'
          : `The JSON stops before its end: ${q(issue.expected)} is missing.`,
      unexpected: (issue, q) => `Unexpected character: ${q(issue.text ?? '')}.`,
      'trailing-text': () => 'Some text follows the end of the JSON.',
      'bad-number': (issue, q) => `Badly written number: ${q(issue.text ?? '')}.`,
      'bad-literal': (issue, q) => `${q(issue.text ?? '')} is not a JSON value: write null.`,
      'control-character': () => 'Unescaped line break or tab in a text (write \\n or \\t).',
      'bad-escape': (issue, q) => `Unknown escape in a text: ${q(issue.text ?? '')}.`,
    },
    status: {
      valid: (size) => `Valid JSON · ${size}`,
      invalid: 'Invalid JSON',
      empty: 'Empty',
      lastValid: 'Last valid version',
      results: (count) =>
        count === 0 ? 'No result' : `${String(count)} ${plural(count, 'result', 'results')}`,
      types: (count) => `${String(count)} ${plural(count, 'type', 'types')}`,
      rows: (count, total) => `${count} ${plural(total, 'row', 'rows')}`,
      schemaDraft: (draft) => `Draft ${draft}`,
      respects: 'Follows the schema',
      breaks: 'Does not follow the schema',
      draftRead: (draft) => `Draft ${draft}, read in $schema`,
      draftDefault: (draft) => `Draft ${draft}, by default`,
      exampleValid: 'Valid example for this schema',
      exampleInvalid: 'The example does not follow all of the schema',
      tableRows: (shown, total) => `First ${shown} rows of ${total}`,
    },
    errors: (count) => `${String(count)} ${plural(count, 'error', 'errors')}`,
    more: (count) => `and ${count} more`,
    duplicate: (key, first, last) =>
      `Key written twice: “${key}”, lines ${String(first)} and ${String(last)}. The second value wins.`,
    schemaPrefix: 'Schema:',
    queryColumn: (column) => `Column ${String(column)}: this JSONPath query is not valid.`,
    resultTooLarge: 'The result is over 1 MB: copy it or save it to read it.',
    failures: {
      'too-large': (f) =>
        `This JSON weighs ${f.code === 'too-large' ? formatSize(f.bytes, 'en') : ''}: Zap stops at 10 MB.`,
      'too-deep': () => 'This JSON is nested over more than 512 levels.',
      empty: () => 'The document is empty.',
      'forbidden-key': (f) =>
        `The key “${f.code === 'forbidden-key' ? f.key : ''}” cannot be rebuilt.`,
      'flat-conflict': (f) =>
        f.code === 'flat-conflict'
          ? `“${f.key}” is both a value and an object (lines ${f.lines.join(' and ')}).`
          : '',
      'flat-ambiguous': (f) =>
        f.code === 'flat-ambiguous' && f.key !== ''
          ? `The key “${f.key}” already holds the separator: flattening would change it.`
          : 'An empty key cannot be flattened.',
      'not-flat': () => 'Only an object of flat keys can be rebuilt.',
      'not-escaped': () => 'This text is not an escaped JSON string.',
      'not-repairable': () => 'Zap cannot repair this JSON without guessing.',
      'query-syntax': () => 'This JSONPath query is not valid.',
      'external-ref': (f) =>
        `External reference not followed: ${f.code === 'external-ref' ? f.ref : ''}`,
      'schema-invalid': () => 'This schema is not a valid JSON Schema.',
      'schema-loop': () => 'This schema refers to itself without end ($ref).',
      timeout: () => 'This took too long.',
      'worker-failed': () => 'The processing stopped on an unexpected error.',
      'not-text': () => 'This file is not a JSON text.',
      'first-only': () => 'Only the first file is open: the others are ignored.',
      'no-worker': () => 'Your browser cannot run this processing here.',
    },
    timeouts: {
      analyze: 'The analysis took too long.',
      transform: 'The analysis took too long.',
      typescript: 'The analysis took too long.',
      schema: 'The analysis took too long.',
      tree: 'The analysis took too long.',
      table: 'The analysis took too long.',
      query: 'The query took too long.',
      validate: 'The check took too long: a pattern of the schema may be too slow.',
      sample: 'The check took too long: a pattern of the schema may be too slow.',
    },
    repairs: {
      'single-quotes': (n) => `${String(n)} ${plural(n, 'single quote', 'single quotes')} replaced`,
      'smart-quotes': (n) => `${String(n)} ${plural(n, 'curly quote', 'curly quotes')} replaced`,
      'trailing-comma': (n) =>
        `${String(n)} ${plural(n, 'trailing comma', 'trailing commas')} removed`,
      comment: (n) => `${String(n)} ${plural(n, 'comment', 'comments')} removed`,
      'unquoted-key': (n) => `${String(n)} ${plural(n, 'key', 'keys')} put between quotes`,
      literal: (n) => `${String(n)} ${plural(n, 'value', 'values')} replaced by null`,
    },
    lines: (lines) => `(${plural(lines.length, 'line', 'lines')} ${lines.map(String).join(', ')})`,
    types: {
      object: 'object',
      array: 'array',
      string: 'text',
      number: 'number',
      integer: 'integer',
      boolean: 'boolean',
      null: 'null',
    },
    kinds: {
      object: 'an object',
      array: 'an array',
      string: 'a text',
      number: 'a number',
      integer: 'an integer',
      boolean: 'a boolean',
      null: 'null',
    },
    expected: (expected, actual) => `${capitalized(expected)} is expected, not ${actual}.`,
    schemaIssues: {
      type: (p) => typed(sentences.en, p),
      enum: (p, q) =>
        `${q(p.value ?? '')} is not an allowed value: ${sentences.en.list(p.values ?? [])}.`,
      const: (p, q) => `The value must be ${q(p.values?.[0] ?? '')}, not ${q(p.value ?? '')}.`,
      required: (p, q) => `The key ${q(p.key ?? '')} is missing.`,
      additional: (p, q) => `The key ${q(p.key ?? '')} is not allowed here.`,
      minLength: (p) => `At least ${String(p.limit)} characters.`,
      maxLength: (p) => `At most ${String(p.limit)} characters.`,
      minimum: (p) => `At least ${String(p.limit)}.`,
      maximum: (p) => `At most ${String(p.limit)}.`,
      exclusiveMinimum: (p) => `More than ${String(p.limit)}.`,
      exclusiveMaximum: (p) => `Less than ${String(p.limit)}.`,
      multipleOf: (p) => `A multiple of ${String(p.limit)}.`,
      minItems: (p) => `At least ${String(p.limit)} items.`,
      maxItems: (p) => `At most ${String(p.limit)} items.`,
      uniqueItems: () => 'The items must all be different.',
      minProperties: (p) => `At least ${String(p.limit)} keys.`,
      maxProperties: (p) => `At most ${String(p.limit)} keys.`,
      pattern: (p) => `The text does not match ${p.pattern ?? ''}.`,
      format: (p) => `The text is not in the ${p.format ?? ''} format.`,
      anyOf: () => 'The value matches none of the allowed forms.',
      oneOf: () => 'The value must match exactly one of the allowed forms.',
      not: () => 'The value has a form the schema forbids.',
      other: (keyword) => `The rule ${keyword} is not followed.`,
    },
  },
  fr: {
    quote: (text) => `«\u00a0${text}\u00a0»`,
    list: (items) =>
      items.length <= 1
        ? items.join('')
        : `${items.slice(0, -1).join(', ')} ou ${items.at(-1) ?? ''}`,
    bytes: (value, unit) => `${value} ${{ B: 'octets', KB: 'Ko', MB: 'Mo' }[unit]}`,
    position: (line, column) => `Ligne ${String(line)}, colonne ${String(column)}`,
    issues: {
      'single-quotes': () =>
        'Les textes s’écrivent entre guillemets doubles (") et non simples (\').',
      'smart-quotes': () =>
        'Les textes s’écrivent entre guillemets droits ("), pas typographiques.',
      'trailing-comma': (issue, q) => `Virgule en trop avant ${q(issue.expected ?? '}')}.`,
      'missing-comma': () => 'Il manque une virgule entre deux valeurs.',
      'missing-colon': () => 'Il manque deux-points (:) après la clé.',
      'unquoted-key': (issue, q) =>
        `Le nom ${q(issue.text ?? '')} doit être entre guillemets doubles.`,
      comment: () => 'Le JSON n’accepte pas les commentaires.',
      'unexpected-end': (issue, q) =>
        issue.expected === undefined
          ? 'Le JSON s’arrête avant la fin.'
          : `Le JSON s’arrête avant la fin\u00a0: il manque ${q(issue.expected)}.`,
      unexpected: (issue, q) => `Caractère inattendu\u00a0: ${q(issue.text ?? '')}.`,
      'trailing-text': () => 'Du texte suit la fin du JSON.',
      'bad-number': (issue, q) => `Nombre mal écrit\u00a0: ${q(issue.text ?? '')}.`,
      'bad-literal': (issue, q) =>
        `${q(issue.text ?? '')} n’est pas une valeur JSON\u00a0: écris null.`,
      'control-character': () =>
        'Retour à la ligne ou tabulation non échappé dans un texte (écris \\n ou \\t).',
      'bad-escape': (issue, q) =>
        `Échappement inconnu dans un texte\u00a0: ${q(issue.text ?? '')}.`,
    },
    status: {
      valid: (size) => `JSON valide · ${size}`,
      invalid: 'JSON invalide',
      empty: 'Vide',
      lastValid: 'Dernière version valide',
      results: (count) =>
        count === 0
          ? 'Aucun résultat'
          : `${String(count)} ${plural(count, 'résultat', 'résultats')}`,
      types: (count) => `${String(count)} ${plural(count, 'type', 'types')}`,
      rows: (count, total) => `${count} ${plural(total, 'ligne', 'lignes')}`,
      schemaDraft: (draft) => `Draft ${draft}`,
      respects: 'Respecte le schéma',
      breaks: 'Ne respecte pas le schéma',
      draftRead: (draft) => `Draft ${draft}, lu dans $schema`,
      draftDefault: (draft) => `Draft ${draft}, par défaut`,
      exampleValid: 'Exemple valide pour ce schéma',
      exampleInvalid: 'L’exemple ne respecte pas tout le schéma',
      tableRows: (shown, total) => `${shown} premières lignes sur ${total}`,
    },
    errors: (count) => `${String(count)} ${plural(count, 'erreur', 'erreurs')}`,
    more: (count) => `et ${count} autres`,
    duplicate: (key, first, last) =>
      `Clé en double\u00a0: «\u00a0${key}\u00a0», lignes ${String(first)} et ${String(last)}. La seconde valeur l’emporte.`,
    schemaPrefix: 'Schéma\u00a0:',
    queryColumn: (column) =>
      `Colonne ${String(column)}\u00a0: cette requête JSONPath n’est pas valide.`,
    resultTooLarge: 'Le résultat dépasse 1 Mo\u00a0: copie-le ou enregistre-le pour le lire.',
    failures: {
      'too-large': (f) =>
        `Ce JSON pèse ${f.code === 'too-large' ? formatSize(f.bytes, 'fr') : ''}\u00a0: Zap s’arrête à 10 Mo.`,
      'too-deep': () => 'Ce JSON est imbriqué sur plus de 512 niveaux.',
      empty: () => 'Le document est vide.',
      'forbidden-key': (f) =>
        `La clé «\u00a0${f.code === 'forbidden-key' ? f.key : ''}\u00a0» ne peut pas être reconstruite.`,
      'flat-conflict': (f) =>
        f.code === 'flat-conflict'
          ? `«\u00a0${f.key}\u00a0» est à la fois une valeur et un objet (lignes ${f.lines.join(' et ')}).`
          : '',
      'flat-ambiguous': (f) =>
        f.code === 'flat-ambiguous' && f.key !== ''
          ? `La clé «\u00a0${f.key}\u00a0» contient déjà le séparateur\u00a0: l’aplatir la changerait.`
          : 'Une clé vide ne peut pas être aplatie.',
      'not-flat': () => 'Seul un objet de clés aplaties peut être reconstruit.',
      'not-escaped': () => 'Ce texte n’est pas une chaîne JSON échappée.',
      'not-repairable': () => 'Zap ne peut pas réparer ce JSON sans deviner.',
      'query-syntax': () => 'Cette requête JSONPath n’est pas valide.',
      'external-ref': (f) =>
        `Référence externe non suivie\u00a0: ${f.code === 'external-ref' ? f.ref : ''}`,
      'schema-invalid': () => 'Ce schéma n’est pas un schéma JSON valide.',
      'schema-loop': () => 'Ce schéma renvoie à lui-même sans fin ($ref).',
      timeout: () => 'Le traitement a pris trop de temps.',
      'worker-failed': () => 'Le traitement s’est arrêté sur une erreur inattendue.',
      'not-text': () => 'Ce fichier n’est pas un texte JSON.',
      'first-only': () => 'Seul le premier fichier est ouvert : les autres sont ignorés.',
      'no-worker': () => 'Ton navigateur ne sait pas lancer ce traitement ici.',
    },
    timeouts: {
      analyze: 'L’analyse a pris trop de temps.',
      transform: 'L’analyse a pris trop de temps.',
      typescript: 'L’analyse a pris trop de temps.',
      schema: 'L’analyse a pris trop de temps.',
      tree: 'L’analyse a pris trop de temps.',
      table: 'L’analyse a pris trop de temps.',
      query: 'La requête a pris trop de temps.',
      validate:
        'La vérification a pris trop de temps\u00a0: un pattern du schéma est peut-être trop lent.',
      sample:
        'La vérification a pris trop de temps\u00a0: un pattern du schéma est peut-être trop lent.',
    },
    repairs: {
      'single-quotes': (n) =>
        `${String(n)} ${plural(n, 'guillemet simple remplacé', 'guillemets simples remplacés')}`,
      'smart-quotes': (n) =>
        `${String(n)} ${plural(n, 'guillemet typographique remplacé', 'guillemets typographiques remplacés')}`,
      'trailing-comma': (n) =>
        `${String(n)} ${plural(n, 'virgule finale retirée', 'virgules finales retirées')}`,
      comment: (n) => `${String(n)} ${plural(n, 'commentaire retiré', 'commentaires retirés')}`,
      'unquoted-key': (n) =>
        `${String(n)} ${plural(n, 'clé mise entre guillemets', 'clés mises entre guillemets')}`,
      literal: (n) =>
        `${String(n)} ${plural(n, 'valeur remplacée par null', 'valeurs remplacées par null')}`,
    },
    lines: (lines) =>
      `(${plural(lines.length, 'ligne', 'lignes')} ${lines.map(String).join(', ')})`,
    types: {
      object: 'objet',
      array: 'tableau',
      string: 'texte',
      number: 'nombre',
      integer: 'entier',
      boolean: 'booléen',
      null: 'null',
    },
    kinds: {
      object: 'un objet',
      array: 'un tableau',
      string: 'un texte',
      number: 'un nombre',
      integer: 'un entier',
      boolean: 'un booléen',
      null: 'null',
    },
    expected: (expected, actual) => `${capitalized(expected)} est attendu, pas ${actual}.`,
    schemaIssues: {
      type: (p) => typed(sentences.fr, p),
      enum: (p, q) =>
        `${q(p.value ?? '')} n’est pas une valeur permise\u00a0: ${sentences.fr.list(p.values ?? [])}.`,
      const: (p, q) => `La valeur doit être ${q(p.values?.[0] ?? '')}, pas ${q(p.value ?? '')}.`,
      required: (p, q) => `Il manque la clé ${q(p.key ?? '')}.`,
      additional: (p, q) => `La clé ${q(p.key ?? '')} n’est pas permise ici.`,
      minLength: (p) => `Au moins ${String(p.limit)} caractères.`,
      maxLength: (p) => `Au plus ${String(p.limit)} caractères.`,
      minimum: (p) => `Au moins ${String(p.limit)}.`,
      maximum: (p) => `Au plus ${String(p.limit)}.`,
      exclusiveMinimum: (p) => `Plus de ${String(p.limit)}.`,
      exclusiveMaximum: (p) => `Moins de ${String(p.limit)}.`,
      multipleOf: (p) => `Un multiple de ${String(p.limit)}.`,
      minItems: (p) => `Au moins ${String(p.limit)} éléments.`,
      maxItems: (p) => `Au plus ${String(p.limit)} éléments.`,
      uniqueItems: () => 'Les éléments doivent tous être différents.',
      minProperties: (p) => `Au moins ${String(p.limit)} clés.`,
      maxProperties: (p) => `Au plus ${String(p.limit)} clés.`,
      pattern: (p) => `Le texte ne suit pas ${p.pattern ?? ''}.`,
      format: (p) => `Le texte n’est pas au format ${p.format ?? ''}.`,
      anyOf: () => 'La valeur ne suit aucune des formes permises.',
      oneOf: () => 'La valeur doit suivre exactement une des formes permises.',
      not: () => 'La valeur a une forme que le schéma interdit.',
      other: (keyword) => `La règle ${keyword} n’est pas respectée.`,
    },
  },
});

function capitalized(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "A text or null is expected, not a number." */
function typed(t: Sentences, params: SchemaIssueParams): string {
  const kind = (name: string) => t.kinds[name] ?? name;
  return t.expected(t.list((params.expected ?? []).map(kind)), kind(params.actual ?? ''));
}

/** A size in bytes, KB or MB, written the local way (`612 octets`, `14,2 Mo`). */
export function formatSize(bytes: number, locale: Locale): string {
  const t = sentences[locale];
  const number = (value: number) =>
    new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(value);
  if (bytes < KB) return t.bytes(number(bytes), 'B');
  if (bytes < MB) return t.bytes(number(bytes / KB), 'KB');
  return t.bytes(number(bytes / MB), 'MB');
}

export function formatCount(count: number, locale: Locale): string {
  return new Intl.NumberFormat(locale).format(count);
}

/** The words a message needs, in the page's language. */
export class WorkshopMessages {
  private readonly t: Sentences;

  constructor(private readonly locale: Locale) {
    this.t = sentences[locale];
  }

  get status(): Sentences['status'] {
    return this.t.status;
  }

  position(issue: Pick<JsonIssue, 'line' | 'column'>): string {
    return this.t.position(issue.line, issue.column);
  }

  issue(issue: JsonIssue): string {
    return this.t.issues[issue.code](issue, this.t.quote);
  }

  size(bytes: number): string {
    return formatSize(bytes, this.locale);
  }

  count(count: number): string {
    return formatCount(count, this.locale);
  }

  errors(count: number): string {
    return this.t.errors(count);
  }

  more(count: number): string {
    return this.t.more(formatCount(count, this.locale));
  }

  duplicate(key: string, lines: readonly [number, number]): string {
    return this.t.duplicate(key, lines[0], lines[1]);
  }

  get schemaPrefix(): string {
    return this.t.schemaPrefix;
  }

  queryColumn(column: number): string {
    return this.t.queryColumn(column);
  }

  get resultTooLarge(): string {
    return this.t.resultTooLarge;
  }

  /** The sentence of a failure; an invalid JSON is told by its banner, not here. */
  failure(failure: PageFailure): string {
    switch (failure.code) {
      case 'superseded':
        return '';
      case 'invalid-json':
        return this.issue(failure.issue);
      case 'timeout':
        return this.t.timeouts[failure.kind];
      default:
        return this.t.failures[failure.code](failure);
    }
  }

  repair(change: RepairChange): string {
    return `${this.t.repairs[change.kind](change.count)} ${this.t.lines(change.lines)}`;
  }

  type(kind: string): string {
    return this.t.types[kind] ?? kind;
  }

  schemaIssue(issue: Pick<SchemaIssueView, 'keyword' | 'params'>): string {
    const s = this.t.schemaIssues;
    const q = this.t.quote;
    const p = issue.params;
    switch (issue.keyword) {
      case 'type':
        return s.type(p);
      case 'enum':
        return s.enum(p, q);
      case 'const':
        return s.const(p, q);
      case 'required':
      case 'dependentRequired':
        return s.required(p, q);
      case 'additional':
        return s.additional(p, q);
      case 'minLength':
      case 'maxLength':
      case 'minimum':
      case 'maximum':
      case 'exclusiveMinimum':
      case 'exclusiveMaximum':
      case 'multipleOf':
      case 'minItems':
      case 'maxItems':
      case 'minProperties':
      case 'maxProperties':
      case 'pattern':
      case 'format':
        return p.limit === undefined && p.pattern === undefined && p.format === undefined
          ? s.other(issue.keyword)
          : s[issue.keyword](p);
      case 'uniqueItems':
      case 'anyOf':
      case 'oneOf':
      case 'not':
        return s[issue.keyword]();
      default:
        return s.other(issue.keyword);
    }
  }
}
