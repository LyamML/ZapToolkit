import { useEffect, useRef, useState } from 'react';

import type { TextHit } from '../../engines/pdf/redact/TextSearch';
import { failureOf, type RedactGateway } from './RedactGateway';
import type { SearchView } from './RedactPanel';

/** How long a typed search waits before it runs, so that typing does not pile work up. */
export const SEARCH_DELAY_MS = 250;

type Found = Pick<SearchView, 'state' | 'hits' | 'ticked'>;

const NOTHING: Found = { state: 'idle', hits: [], ticked: new Set() };

export interface RedactSearch {
  readonly view: SearchView;
  readonly setQuery: (query: string) => void;
  readonly setMatchCase: (matchCase: boolean) => void;
  readonly tick: (id: string, on: boolean) => void;
  /** Forgets the typed text and what it found (a new document). */
  readonly reset: () => void;
  /** Forgets what was found, not the typed text (the occurrences were hidden). */
  readonly clearFound: () => void;
}

/**
 * The search of "Find a text" (A1, A2): typing waits a moment, then the worker looks in the
 * whole document; every occurrence starts ticked. Nothing typed is kept anywhere but here.
 * `onFound` hears the occurrences as they arrive, to show the first one.
 */
export function useRedactSearch(
  active: boolean,
  gateway: RedactGateway,
  onFound: (hits: readonly TextHit[]) => void,
): RedactSearch {
  const [text, setText] = useState({ query: '', matchCase: false });
  const [found, setFound] = useState<Found>(NOTHING);
  const { query, matchCase } = text;
  const heard = useRef(onFound);
  useEffect(() => {
    heard.current = onFound;
  });

  useEffect(() => {
    if (!active) {
      return undefined;
    }
    if (query.trim() === '') {
      return undefined;
    }
    let current = true;
    const timer = window.setTimeout(() => {
      setFound((known) => ({ ...known, state: 'searching' }));
      gateway.search(query, matchCase).then(
        (hits) => {
          if (current) {
            setFound({ state: 'done', hits, ticked: new Set(hits.map((hit) => hit.id)) });
            heard.current(hits);
          }
        },
        (caught: unknown) => {
          // A newer search took its place: its answer is the one that counts.
          if (current && failureOf(caught)?.code !== 'superseded') {
            setFound({ state: 'failed', hits: [], ticked: new Set() });
          }
        },
      );
    }, SEARCH_DELAY_MS);
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [active, query, matchCase, gateway]);

  return {
    view: { query, matchCase, ...(query.trim() === '' ? NOTHING : found) },
    setQuery: (next) => {
      setText((known) => ({ ...known, query: next }));
      if (next.trim() === '') {
        setFound(NOTHING);
      }
    },
    setMatchCase: (next) => {
      setText((known) => ({ ...known, matchCase: next }));
    },
    tick: (id, on) => {
      setFound((known) => {
        const ticked = new Set(known.ticked);
        if (on) {
          ticked.add(id);
        } else {
          ticked.delete(id);
        }
        return { ...known, ticked };
      });
    },
    reset: () => {
      setText({ query: '', matchCase: false });
      setFound(NOTHING);
    },
    clearFound: () => {
      setFound(NOTHING);
    },
  };
}
