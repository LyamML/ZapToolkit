import { useEffect, useState } from 'react';

import type { ToolPageProps } from '../../app/registry/ToolRegistry';
import { modeOf } from './aliases';
import { UrlWorkshop } from './UrlWorkshop';
import { UrlWorkshopSession } from './UrlWorkshopSession';

/** Wires the URL workshop to the clipboard. */
export default function UrlWorkshopPage({ alias }: ToolPageProps): React.JSX.Element {
  const [session] = useState(() => new UrlWorkshopSession(modeOf(alias.preset)));
  useEffect(() => {
    // Another alias of the tool opens on its own mode, with what was typed kept.
    session.setMode(modeOf(alias.preset));
  }, [session, alias.preset]);
  return <UrlWorkshop session={session} clipboard={navigator.clipboard} />;
}
