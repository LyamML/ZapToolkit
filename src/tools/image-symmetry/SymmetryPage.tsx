import { useState } from 'react';

import { ImageLimits } from '../../engines/image/ImageLimits';
import { CanvasSymmetryImaging } from './imaging';
import { Symmetry } from './Symmetry';

async function loadExample(): Promise<File> {
  const response = await fetch('/exemples/photo.jpg');
  if (!response.ok) {
    throw new Error(`Example not found: ${String(response.status)}`);
  }
  return new File([await response.blob()], 'photo.jpg', { type: 'image/jpeg' });
}

/** Wires the symmetry tool to the canvas of the browser. */
export default function SymmetryPage(): React.JSX.Element {
  const [imaging] = useState(() => new CanvasSymmetryImaging(ImageLimits.standard()));
  return <Symmetry imaging={imaging} loadExample={loadExample} />;
}
