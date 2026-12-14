import { useEffect, useState } from 'react';

import type { ToolPageProps } from '../../app/registry/ToolRegistry';
import { Hasher } from '../../engines/hash/Hashes';
import { modeOf } from './aliases';
import { Hashes } from './Hashes';
import { HashesSession } from './HashesSession';

/** Wires the hashes tool to Web Crypto and the clipboard. */
export default function HashesPage({ alias }: ToolPageProps): React.JSX.Element {
  const [session] = useState(() => {
    // Old browsers, and pages not served over HTTPS, have no Web Crypto: MD5 and CRC-32 remain.
    const subtle = (globalThis as { crypto?: Partial<Crypto> }).crypto?.subtle;
    return new HashesSession({ hasher: new Hasher(subtle) }, modeOf(alias.preset));
  });
  useEffect(
    () => () => {
      session.dispose();
    },
    [session],
  );
  return <Hashes session={session} clipboard={navigator.clipboard} />;
}
