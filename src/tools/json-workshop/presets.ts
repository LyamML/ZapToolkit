/** The views of the workshop: one document, six tabs (D-053 § 1). */
export const TABS = ['text', 'tree', 'table', 'query', 'typescript', 'schema'] as const;

export type TabId = (typeof TABS)[number];

/** The three ways of the Schema tab (spec 2.5). */
export type SchemaMode = 'create' | 'validate' | 'example';

/** Which example the page starts with: the plain one, flattened or escaped. */
export type ExampleKind = 'plain' | 'flat' | 'escaped';

export interface WorkshopPreset {
  readonly tab: TabId;
  readonly schemaMode: SchemaMode;
  readonly example: ExampleKind;
  readonly sortKeys: boolean;
  /** "Minify" is the main button of the formatting section (json-minifier). */
  readonly minifyFirst: boolean;
}

const BASE: WorkshopPreset = {
  tab: 'text',
  schemaMode: 'create',
  example: 'plain',
  sortKeys: false,
  minifyFirst: false,
};

/** Every preset an alias can name; the compiler checks the aliases against this list. */
export const PRESETS = {
  text: BASE,
  format: BASE,
  minify: { ...BASE, minifyFirst: true },
  validate: BASE,
  tree: { ...BASE, tab: 'tree' },
  'sort-keys': { ...BASE, sortKeys: true },
  flatten: BASE,
  unflatten: { ...BASE, example: 'flat' },
  escape: BASE,
  unescape: { ...BASE, example: 'escaped' },
  query: { ...BASE, tab: 'query' },
  typescript: { ...BASE, tab: 'typescript' },
  'schema-create': { ...BASE, tab: 'schema' },
  'schema-example': { ...BASE, tab: 'schema', schemaMode: 'example' },
  'schema-validate': { ...BASE, tab: 'schema', schemaMode: 'validate' },
} as const satisfies Record<string, WorkshopPreset>;

export type WorkshopPresetName = keyof typeof PRESETS;

function isPresetName(name: string): name is WorkshopPresetName {
  return Object.hasOwn(PRESETS, name);
}

/**
 * The options an alias starts with.
 * @throws Error for a name no alias uses: a typo must not open the wrong view in silence.
 */
export function presetFor(name: string): WorkshopPreset {
  if (!isPresetName(name)) {
    throw new Error(`Unknown JSON workshop preset: ${name}`);
  }
  return PRESETS[name];
}
