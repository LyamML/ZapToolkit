/** Raw pixels, four bytes (red, green, blue, alpha) per pixel: the shape of a canvas `ImageData`. */
export interface RgbaImage {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8ClampedArray;
}
