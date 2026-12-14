import { useState } from 'react';

import type { ToolPageProps } from '../../app/registry/ToolRegistry';
import { modeOf } from './aliases';
import { Semver } from './Semver';
import { SemverSession } from './SemverSession';

/** Wires the semantic versions tool to the clipboard. */
export default function SemverPage({ alias }: ToolPageProps): React.JSX.Element {
  const [session] = useState(() => new SemverSession(modeOf(alias.preset)));
  return <Semver session={session} clipboard={navigator.clipboard} />;
}
