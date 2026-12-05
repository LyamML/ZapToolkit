import { analyzeJson } from '../json/JsonParser';
import type { Sample } from './Sample';

/** Test helper: the sample of a JSON text, which must be valid. */
export function sampleOf(text: string): Sample {
  const analysis = analyzeJson(text);
  if (analysis.status !== 'valid') {
    throw new Error(`Invalid test JSON: ${text}`);
  }
  return analysis.root;
}
