const FULL_TURN = 360;
const QUARTER_TURN = 90;

export type RotationDegrees = 0 | 90 | 180 | 270;

/** A clockwise page rotation, always a whole number of quarter turns. Immutable. */
export class Rotation {
  private constructor(readonly degrees: RotationDegrees) {}

  static none(): Rotation {
    return new Rotation(0);
  }

  /** Builds a rotation from any multiple of 90 degrees, normalised to 0–270. */
  static of(degrees: number): Rotation {
    if (!Number.isInteger(degrees) || degrees % QUARTER_TURN !== 0) {
      throw new RangeError(
        `A page rotation must be a multiple of 90 degrees, got ${String(degrees)}`,
      );
    }
    const normalised = ((degrees % FULL_TURN) + FULL_TURN) % FULL_TURN;
    return new Rotation(normalised as RotationDegrees);
  }

  /** Turns by the given number of quarter turns: positive is clockwise. */
  plus(quarterTurns: number): Rotation {
    if (!Number.isInteger(quarterTurns)) {
      throw new RangeError(`Expected a whole number of quarter turns, got ${String(quarterTurns)}`);
    }
    return Rotation.of(this.degrees + quarterTurns * QUARTER_TURN);
  }

  equals(other: Rotation): boolean {
    return this.degrees === other.degrees;
  }
}
