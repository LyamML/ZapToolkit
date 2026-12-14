import { useState } from 'react';

import type { ToolPageProps } from '../../app/registry/ToolRegistry';
import { presetOf } from './aliases';
import { CaseConverter } from './CaseConverter';
import { CaseConverterSession } from './CaseConverterSession';

/** Wires the case converter to the clipboard of the browser. */
export default function CaseConverterPage({ alias }: ToolPageProps): React.JSX.Element {
  const preset = presetOf(alias.preset);
  const [session] = useState(() => new CaseConverterSession(preset));
  return <CaseConverter preset={preset} session={session} clipboard={navigator.clipboard} />;
}
