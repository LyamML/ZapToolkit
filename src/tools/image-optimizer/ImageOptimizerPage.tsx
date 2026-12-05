import { useEffect, useState } from 'react';

import { fileHandoff } from '../../app/handoff/FileHandoff';
import type { ToolPageProps } from '../../app/registry/ToolRegistry';
import { ImageLimits } from '../../engines/image/ImageLimits';
import { ImageWorkerClient } from '../../workers/ImageWorkerClient';
import { browserCanProcessImages, CanvasSvgDrawer } from './canvas';
import { ImageOptimizer } from './ImageOptimizer';
import { ImageOptimizerSession } from './ImageOptimizerSession';
import { presetFor } from './presets';

const EXAMPLE_URL = '/exemples/photo.jpg';

async function loadExample(): Promise<File> {
  const response = await fetch(EXAMPLE_URL);
  if (!response.ok) {
    throw new Error(`Example not found: ${String(response.status)}`);
  }
  return new File([await response.blob()], 'photo.jpg', { type: 'image/jpeg' });
}

/**
 * Wires the image tool to its worker and the page's canvas. The settings of the address come
 * first, then the images dropped on the home page. When the page closes, the worker ends and
 * every result is dropped with it.
 */
export default function ImageOptimizerPage({ alias }: ToolPageProps): React.JSX.Element {
  const [wiring] = useState(() => {
    const supported = browserCanProcessImages();
    const limits = ImageLimits.standard();
    // The worker starts on the first request only: nothing runs on a browser that cannot.
    const processor = ImageWorkerClient.forBrowser(limits.timeoutMs);
    const session = new ImageOptimizerSession({
      processor,
      svg: new CanvasSvgDrawer(),
      limits,
    });
    session.start(presetFor(alias.preset).settings);
    return { supported, processor, session };
  });

  useEffect(() => {
    if (!wiring.supported) {
      return undefined;
    }
    wiring.processor.resume();
    wiring.session.open();
    void wiring.session.probe();
    const files = fileHandoff.take();
    if (files.length > 0) {
      void wiring.session.add(files);
    }
    return () => {
      wiring.session.close();
      wiring.processor.dispose();
    };
  }, [wiring]);

  return (
    <ImageOptimizer
      alias={alias}
      session={wiring.session}
      loadExample={loadExample}
      supported={wiring.supported}
    />
  );
}
