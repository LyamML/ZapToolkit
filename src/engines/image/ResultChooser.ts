import type { OutputFormat } from './EncodeSettings';
import type { SourceFormat } from './ImageInspector';
import { MetadataStripper } from './MetadataStripper';

/** What is known once an image is encoded. */
export interface EncodingFacts {
  readonly source: SourceFormat;
  readonly originalBytes: number;
  readonly output: OutputFormat;
  readonly encodedBytes: number;
  /** The result has another size, or is cropped. */
  readonly resized: boolean;
  /** EXIF orientation of the original (1: upright); the encoded result is always upright. */
  readonly orientation: number;
}

export type Outcome =
  /** The original, cleaned of its metadata without re-encoding (A3). */
  | { readonly use: 'original' }
  /** The encoded result; `heavier` when it weighs more than the original. */
  | { readonly use: 'encoded'; readonly heavier: boolean };

/**
 * Chooses between the encoded result and the original (spec A3, D-050 § 3). When re-encoding
 * makes the image heavier while neither its format nor its size changes, the original is kept,
 * cleaned of its metadata. When the user changed the format or the size, they get what they
 * asked for, said to be heavier. A sideways photo is never kept: removing its EXIF would also
 * remove the tag that turns it upright.
 */
export const ResultChooser = {
  choose(facts: EncodingFacts): Outcome {
    const heavier = facts.encodedBytes > facts.originalBytes;
    const sameImage = facts.output === facts.source && !facts.resized;
    if (
      heavier &&
      sameImage &&
      facts.orientation === 1 &&
      MetadataStripper.canStrip(facts.output)
    ) {
      return { use: 'original' };
    }
    return { use: 'encoded', heavier };
  },
};
