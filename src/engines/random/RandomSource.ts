/** Where the engine's randomness comes from: one uniform 32-bit unsigned integer at a time. */
export interface RandomSource {
  /** An integer in [0, 2³²), every value equally likely, independent of the previous ones. */
  nextUint32(): number;
}
