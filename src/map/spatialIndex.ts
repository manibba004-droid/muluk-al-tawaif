/** AABB spatial index for viewport frustum culling + hit-testing. */
export interface Aabb { minX: number; minY: number; maxX: number; maxY: number }
export interface IndexedEntity { id: string; bounds: Aabb }

export const aabbIntersects = (a: Aabb, b: Aabb): boolean =>
  a.minX <= b.maxX && a.maxX >= b.minX && a.minY <= b.maxY && a.maxY >= b.minY;

export const aabbContainsPoint = (a: Aabb, x: number, y: number): boolean =>
  x >= a.minX && x <= a.maxX && y >= a.minY && y <= a.maxY;

export class SpatialIndex {
  private entities: IndexedEntity[] = [];

  constructor(entities: IndexedEntity[] = []) {
    this.entities = entities;
  }

  add(entity: IndexedEntity): void {
    this.entities.push(entity);
  }

  get size(): number {
    return this.entities.length;
  }

  /** Entities intersecting the visible viewport bounds. */
  queryVisible(visible: Aabb): IndexedEntity[] {
    return this.entities.filter((entity) => aabbIntersects(entity.bounds, visible));
  }

  /** Entities whose bounds contain the world point (hit-testing). */
  queryPoint(x: number, y: number): IndexedEntity[] {
    return this.entities.filter((entity) => aabbContainsPoint(entity.bounds, x, y));
  }
}

export function pointBounds(x: number, y: number, radius: number): Aabb {
  return { minX: x - radius, minY: y - radius, maxX: x + radius, maxY: y + radius };
}

export function polygonBounds(points: [number, number][]): Aabb {
  let minX = Infinity; let minY = Infinity;
  let maxX = -Infinity; let maxY = -Infinity;
  for (const [x, y] of points) {
    minX = Math.min(minX, x); minY = Math.min(minY, y);
    maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
  }
  return { minX, minY, maxX, maxY };
}
