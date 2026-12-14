import { useState } from 'react';

import { JwtVerifier } from '../../engines/jwt/JwtVerifier';
import { Jwt } from './Jwt';
import { JwtSession } from './JwtSession';

/** Wires the JWT tool to Web Crypto, the clock and the clipboard. */
export default function JwtPage(): React.JSX.Element {
  const [session] = useState(() => {
    // Old browsers, and pages not served over HTTPS, have no Web Crypto.
    const subtle = (globalThis as { crypto?: Partial<Crypto> }).crypto?.subtle;
    return new JwtSession({
      verifier: subtle === undefined ? undefined : new JwtVerifier(subtle),
      now: () => Date.now(),
    });
  });
  return <Jwt session={session} clipboard={navigator.clipboard} />;
}
