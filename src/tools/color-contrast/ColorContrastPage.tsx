import { useState } from 'react';

import { ColorContrast } from './ColorContrast';
import { ColorContrastSession } from './ColorContrastSession';

/** Wires the color contrast tool to the clipboard. */
export default function ColorContrastPage(): React.JSX.Element {
  const [session] = useState(() => new ColorContrastSession());
  return <ColorContrast session={session} clipboard={navigator.clipboard} />;
}
