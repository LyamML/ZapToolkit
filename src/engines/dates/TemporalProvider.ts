/** The Temporal namespace, native or from the polyfill: the engine only uses this shape. */
export type TemporalApi = typeof Temporal;

/** Where Temporal comes from: the browser's, else the polyfill, loaded once (spec § 8). */
export class TemporalProvider {
  private loading: Promise<TemporalApi> | undefined;

  constructor(
    private readonly native: () => TemporalApi | undefined,
    private readonly polyfill: () => Promise<TemporalApi>,
  ) {}

  /** The browser's Temporal, read when asked; the polyfill only when it is missing. */
  static forBrowser(): TemporalProvider {
    return new TemporalProvider(
      () => (globalThis as { Temporal?: TemporalApi }).Temporal,
      // The same standard: its types are TypeScript's own, copied.
      () => import('temporal-polyfill/implementation').then(({ Temporal }) => Temporal),
    );
  }

  /** Temporal right now, when the browser has it: the page then renders at once. */
  peek(): TemporalApi | undefined {
    return this.native();
  }

  /** Temporal, loading the polyfill the first time it is missing. A failed load is retried. */
  load(): Promise<TemporalApi> {
    const native = this.native();
    if (native !== undefined) return Promise.resolve(native);
    this.loading ??= this.polyfill().catch((error: unknown) => {
      this.loading = undefined;
      throw error;
    });
    return this.loading;
  }
}
