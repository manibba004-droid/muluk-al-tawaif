/**
 * Organic fractal province borders: shared inland edges are subdivided
 * with deterministic seeded midpoint displacement. Both neighbors reuse
 * the exact same displaced polyline (keyed by sorted endpoints), so the
 * rebuilt polygons have zero cracks/gaps. Coastline and triple-junction
 * vertices stay fixed.
 */
export type Ring = [number, number][];
export interface ProvinceShape { id: string; polygons: Ring[][] }

const key = (p: [number, number]) => `${Math.round(p[0] * 1e5)},${Math.round(p[1] * 1e5)}`;
const edgeKey = (a: [number, number], b: [number, number]) =>
  key(a) < key(b) ? `${key(a)}|${key(b)}` : `${key(b)}|${key(a)}`;

function hashSeed(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function seededUnit(seed: number, n: number): number {
  let h = (seed ^ Math.imul(n + 1, 2654435761)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0;
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

/** Displace a shared edge into an organic polyline (endpoints fixed). */
export function displaceEdge(a: [number, number], b: [number, number], levels = 3): [number, number][] {
  const seed = hashSeed(edgeKey(a, b));
  // Canonical direction so both neighbors generate identical vertices.
  const flip = key(a) > key(b);
  const start = flip ? b : a;
  const end = flip ? a : b;
  let points: [number, number][] = [start, end];
  let counter = 0;
  for (let level = 0; level < levels; level++) {
    const next: [number, number][] = [points[0]!];
    for (let i = 0; i < points.length - 1; i++) {
      const p = points[i]!, q = points[i + 1]!;
      const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
      const dx = q[0] - p[0], dy = q[1] - p[1];
      const length = Math.hypot(dx, dy) || 1;
      // Clamp displacement to 18% of segment length: no self-intersection.
      const offset = (seededUnit(seed, counter++) - 0.5) * 0.36 * length;
      next.push([mx + (-dy / length) * offset, my + (dx / length) * offset]);
      next.push(q);
    }
    points = next;
  }
  return flip ? [...points].reverse() : points;
}

/**
 * Rebuild provinces with organic inland borders. An edge is "inland
 * shared" when it appears in two different provinces; coastline edges
 * (single province) keep their real geometry untouched.
 */
export function organicProvinces<T extends ProvinceShape>(provinces: T[]): T[] {
  const edgeOwners = new Map<string, Set<string>>();
  for (const province of provinces) {
    for (const poly of province.polygons) for (const ring of poly) {
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i]!, b = ring[(i + 1) % ring.length]!;
        if (key(a) === key(b)) continue;
        const k = edgeKey(a, b);
        if (!edgeOwners.has(k)) edgeOwners.set(k, new Set());
        edgeOwners.get(k)!.add(province.id);
      }
    }
  }
  const cache = new Map<string, [number, number][]>();
  const displaced = (a: [number, number], b: [number, number]): [number, number][] => {
    const k = edgeKey(a, b);
    if (!cache.has(k)) cache.set(k, displaceEdge(a, b));
    const line = cache.get(k)!;
    // Orient to a->b.
    return key(line[0]!) === key(a) ? line : [...line].reverse();
  };
  return provinces.map((province) => ({
    ...province,
    polygons: province.polygons.map((poly) => poly.map((ring) => {
      const rebuilt: Ring = [];
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i]!, b = ring[(i + 1) % ring.length]!;
        if (key(a) === key(b)) continue;
        const shared = (edgeOwners.get(edgeKey(a, b))?.size ?? 0) >= 2;
        if (shared) {
          const line = displaced(a, b);
          for (let j = 0; j < line.length - 1; j++) rebuilt.push(line[j]!);
        } else {
          rebuilt.push(a);
        }
      }
      return rebuilt;
    })),
  }));
}

/** Signed area (winding) of a ring. */
export function ringArea(ring: Ring): number {
  let area = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x1, y1] = ring[i]!;
    const [x2, y2] = ring[(i + 1) % ring.length]!;
    area += x1 * y2 - x2 * y1;
  }
  return area / 2;
}
