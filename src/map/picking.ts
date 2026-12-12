/**
 * Pixel-perfect offscreen color-ID picking. Each province is painted in a
 * unique flat color on a hidden canvas in world space; hover/click reads a
 * single pixel for O(1) detection regardless of coastline complexity.
 */
export function encodePickColor(index: number): string {
  const id = index + 1; // 0 = sea / no province
  return `rgb(${id & 0xff},${(id >> 8) & 0xff},${(id >> 16) & 0xff})`;
}

export function decodePickPixel(r: number, g: number, b: number): number {
  const id = r | (g << 8) | (b << 16);
  return id - 1; // -1 = sea
}

/** World-space picking surface geometry. */
export interface PickSurface {
  width: number; height: number;
  minX: number; minY: number; scale: number; // world units -> pixels
}

export function pickSurface(
  bounds: { minX: number; minY: number; maxX: number; maxY: number },
  width = 1600,
): PickSurface {
  const scale = width / (bounds.maxX - bounds.minX);
  return {
    width, height: Math.round((bounds.maxY - bounds.minY) * scale),
    minX: bounds.minX, minY: bounds.minY, scale,
  };
}

export function worldToPick(surface: PickSurface, x: number, y: number): [number, number] {
  return [Math.floor((x - surface.minX) * surface.scale),
    Math.floor((y - surface.minY) * surface.scale)];
}
