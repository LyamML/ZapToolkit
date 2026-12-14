import { useState } from 'react';

import type { ToolPageProps } from '../../app/registry/ToolRegistry';
import { CryptoRandomSource } from '../../engines/random/CryptoRandomSource';
import { kindOf } from './aliases';
import { UniqueIds } from './UniqueIds';
import { UniqueIdsSession } from './UniqueIdsSession';

/** Wires the unique ID tool to the browser's randomness, clock and clipboard. */
export default function UniqueIdsPage({ alias }: ToolPageProps): React.JSX.Element {
  const [session] = useState(
    () =>
      new UniqueIdsSession(
        { createSource: () => CryptoRandomSource.fromGlobal(), now: () => Date.now() },
        kindOf(alias.preset),
      ),
  );
  return <UniqueIds alias={alias} session={session} clipboard={navigator.clipboard} />;
}
