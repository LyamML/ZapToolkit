/** One `name=value` of a query string, decoded. */
export interface QueryParam {
  readonly name: string;
  readonly value: string;
  /** How it was written when read: an untouched parameter is written back the same. */
  readonly raw?: string;
}

/** Percent codes read as UTF-8; a code that is not valid stays as written. */
export function decodePercent(text: string): string {
  return text.replace(/(?:%[0-9A-Fa-f]{2})+/g, (run) => {
    try {
      return decodeURIComponent(run);
    } catch {
      // A broken UTF-8 sequence: keep the codes around it that do decode.
      return run.replace(/(?:%[0-9A-Fa-f]{2})/g, (code) => {
        try {
          return decodeURIComponent(code);
        } catch {
          return code;
        }
      });
    }
  });
}

/** Everything but letters, digits and `-_.~` as percent codes, a space as `%20`. */
export function encodePercent(text: string): string {
  return encodeURIComponent(text).replace(
    /[!'()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

function decodeQueryPart(text: string): string {
  return decodePercent(text.replace(/\+/g, ' '));
}

/** The parameters of a query string, with or without its `?`; empty pairs are skipped. */
export function parseQuery(query: string): QueryParam[] {
  const params: QueryParam[] = [];
  for (const raw of query.replace(/^\?/, '').split('&')) {
    if (raw === '') continue;
    const equal = raw.indexOf('=');
    const name = equal < 0 ? raw : raw.slice(0, equal);
    const value = equal < 0 ? '' : raw.slice(equal + 1);
    params.push({ name: decodeQueryPart(name), value: decodeQueryPart(value), raw });
  }
  return params;
}

/** How a parameter is written: as read when untouched, encoded otherwise. */
export function textOfParam(param: QueryParam): string {
  if (param.raw !== undefined) return param.raw;
  return `${encodePercent(param.name)}=${encodePercent(param.value)}`;
}

/** The query string of some parameters, without its `?`; a new row left empty is not written. */
export function stringifyQuery(params: readonly QueryParam[]): string {
  return params
    .filter((param) => param.raw !== undefined || param.name !== '' || param.value !== '')
    .map(textOfParam)
    .join('&');
}
