import { useState } from 'react';

import type { ToolPageProps } from '../../app/registry/ToolRegistry';
import { presetOf } from './aliases';
import { NumberBases } from './NumberBases';
import { NumberBasesSession } from './NumberBasesSession';

/** Wires the number base tool to the clipboard. */
export default function NumberBasesPage({ alias }: ToolPageProps): React.JSX.Element {
  const [session] = useState(() => new NumberBasesSession(presetOf(alias.preset)));
  return <NumberBases alias={alias} session={session} clipboard={navigator.clipboard} />;
}
