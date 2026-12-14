import { useState } from 'react';

import type { ToolPageProps } from '../../app/registry/ToolRegistry';
import { presetOf } from './aliases';
import { IpCalculator } from './IpCalculator';
import { IpSession } from './IpSession';

/** Wires the IP calculator to the clipboard. */
export default function IpCalculatorPage({ alias }: ToolPageProps): React.JSX.Element {
  const [session] = useState(() => new IpSession(presetOf(alias.preset)));
  return <IpCalculator alias={alias} session={session} clipboard={navigator.clipboard} />;
}
