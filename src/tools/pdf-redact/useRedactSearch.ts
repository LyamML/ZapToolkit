import { useEffect, useRef, useState } from 'react';

import type { TextHit } from '../../engines/pdf/redact/TextSearch';
import { failureOf, type RedactGateway } from './RedactGateway';
import type { SearchView } from './RedactPanel';

/** How long a typed search waits before it runs, so that typing does not pile work up. */
export const SEARCH_DELAY_MS = 250;

/** What a search found, with the text and case it was made for. */
interface Found {
  readonly state: SearchView['state'];
  readonly query: string;
  readonly matchCase: boolean;
  readonly hits: readonly TextHit[];
  readonly ticked: ReadonlySet<string>;
}

const NOTHING: Found = { state: 'idle', query: '', matchCase: false, hits: [], ticked: new Set() };

export interface RedactSearch {
  readonly view: SearchView;
  readonly setQuery: (query: string) => void;
  readonly setMatchCase: (matchCase: boolean) => void;
  readonly tick: (id: string, on: boolean) => void;
  /** Forgets the typed text and what it found (a new document). */
  readonly reset: () => void;
  /** The ticked occurrences were hidden: the unticked ones stay listed, to tick later. */
  readonly keepUnticked: () => void;
}

/**
 * The search of "Find a text" (A1, A2): typing waits a moment, then the worker looks in the
 * whole document; every occurrence starts ticked. Nothing typed is kept anywhere but here.
 * While the text or the case changed and the new answer is not in, the old list is
 * "searching": it cannot be acted on. `onFound` hears the occurrences as they arrive, to show
 * the first one; `onLost` hears that the worker lost the document.
 */
export function useRedactSearch(
  active: boolean,
  gateway: RedactGateway,
  onFound: (hits: readonly TextHit[]) => void,
  onLost: () => void,
): RedactSearch {
  const [text, setText] = useState({ query: '', matchCase: false });
  const [found, setFound] = useState<Found>(NOTHING);
  const { query, matchCase } = text;
  const heard = useRef({ onFound, onLost });
  useEffect(() => {
    heard.current = { onFound, onLost };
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
            setFound({
              state: 'done',
              query,
              matchCase,
              hits,
              ticked: new Set(hits.map((hit) => hit.id)),
            });
            heard.current.onFound(hits);
          }
        },
        (caught: unknown) => {
          const code = failureOf(caught)?.code;
          // A newer search took its place: its answer is the one that counts.
          if (current && code !== 'superseded') {
            setFound({ ...NOTHING, state: 'failed', query, matchCase });
            if (code === 'no-document' || code === 'timeout') {
              heard.current.onLost();
            }
          }
        },
      );
    }, SEARCH_DELAY_MS);
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [active, query, matchCase, gateway]);

  const blank = query.trim() === '';
  const stale = found.state === 'done' && (found.query !== query || found.matchCase !== matchCase);
  const shown: Found = blank ? NOTHING : stale ? { ...found, state: 'searching' } : found;

  return {
    view: { query, matchCase, state: shown.state, hits: shown.hits, ticked: shown.ticked },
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
    keepUnticked: () => {
      setFound((known) => {
        const left = known.hits.filter((hit) => !known.ticked.has(hit.id));
        return {
          ...known,
          state: left.length === 0 ? 'idle' : known.state,
          hits: left,
          ticked: new Set(),
        };
      });
    },
  };
}
