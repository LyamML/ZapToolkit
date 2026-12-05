/** Percent-decoding that never throws: broken input gives `undefined`. */
export const UriComponent = {
  decode(value: string): string | undefined {
    try {
      return decodeURIComponent(value);
    } catch (error) {
      if (error instanceof URIError) {
        return undefined;
      }
      throw error;
    }
  },

  /**
   * Reads `a=1&b=2` into a map with lower-case keys. `+` stays a plus sign (RFC 6068),
   * pairs without `=` are skipped; `undefined` when a value is badly encoded.
   */
  query(query: string): Map<string, string> | undefined {
    const values = new Map<string, string>();
    for (const pair of query.split('&')) {
      const equals = pair.indexOf('=');
      if (equals <= 0) {
        continue;
      }
      const value = UriComponent.decode(pair.slice(equals + 1));
      if (value === undefined) {
        return undefined;
      }
      values.set(pair.slice(0, equals).toLowerCase(), value);
    }
    return values;
  },
};
