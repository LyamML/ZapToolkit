import type { HttpStatus, StatusClass } from '../../engines/http-status/HttpStatus';
import type { StatusCatalog } from '../../engines/http-status/StatusCatalog';
import type { Store } from '../../ui/store';

export interface HttpStatusState {
  readonly query: string;
  readonly cls: StatusClass | undefined;
  /** The code open in the detail, even when the reference has no such code. */
  readonly selected: number | undefined;
  /** The codes matching the query and the class, best first. */
  readonly results: readonly HttpStatus[];
}

/**
 * The HTTP status reference: what is searched, which class is shown and which code is open.
 * Nothing here comes from or goes to anywhere else: the address names the open code only.
 */
export class HttpStatusSession implements Store<HttpStatusState> {
  #state: HttpStatusState;
  readonly #listeners = new Set<() => void>();

  constructor(
    private readonly catalog: StatusCatalog,
    selected?: number,
  ) {
    this.#state = { query: '', cls: undefined, selected, results: catalog.all };
  }

  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }

  getState(): HttpStatusState {
    return this.#state;
  }

  setQuery(query: string): void {
    this.#search({ query });
  }

  /** `undefined` shows every class again. */
  setClass(cls: StatusClass | undefined): void {
    this.#search({ cls });
  }

  /** `undefined` closes the detail. */
  select(code: number | undefined): void {
    if (code === this.#state.selected) return;
    this.#state = { ...this.#state, selected: code };
    this.#notify();
  }

  #search(change: Pick<Partial<HttpStatusState>, 'query' | 'cls'>): void {
    const { query, cls } = { ...this.#state, ...change };
    const filter = cls === undefined ? {} : { cls };
    this.#state = { ...this.#state, query, cls, results: this.catalog.search(query, filter) };
    this.#notify();
  }

  #notify(): void {
    for (const listener of this.#listeners) listener();
  }
}
