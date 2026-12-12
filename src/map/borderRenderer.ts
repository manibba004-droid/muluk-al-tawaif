/**
 * Dissolved realm borders: precompute shared polygon edge topology once,
 * then classify each segment as internal (same owner), external (different
 * owner), or coastline (no neighbor) for the current ownership map.
 */
export interface BorderSegment {
  a: [number, number]; b: [number, number];
  provinces: string[]; // 1 = coastline, 2 = shared edge
}
export type BorderKind = 'internal' | 'external' | 'coast';

interface ProvinceShape { id: string; polygons: [number, number][][][] }

const key = (p: [number, number]) => `${Math.round(p[0] * 1e5)},${Math.round(p[1] * 1e5)}`;

/** Build the shared-edge topology from province polygons (lon/lat rings). */
export function buildBorderTopology(provinces: ProvinceShape[]): BorderSegment[] {
  const segments = new Map<string, BorderSegment>();
  for (const province of provinces) {
    for (const polygon of province.polygons) {
      for (const ring of polygon) {
        for (let i = 0; i < ring.length; i++) {
          const a = ring[i]!;
          const b = ring[(i + 1) % ring.length]!;
          if (key(a) === key(b)) continue;
          const id = [key(a), key(b)].sort().join('|');
          const existing = segments.get(id);
          if (existing) {
            if (!existing.provinces.includes(province.id)) existing.provinces.push(province.id);
          } else {
            segments.set(id, { a, b, provinces: [province.id] });
          }
        }
      }
    }
  }
  return [...segments.values()];
}

export function classifySegment(
  segment: BorderSegment, owners: Record<string, string>,
): BorderKind {
  if (segment.provinces.length < 2) return 'coast';
  const [first, second] = segment.provinces;
  return owners[first!] === owners[second!] ? 'internal' : 'external';
}

export interface ClassifiedBorders {
  internal: BorderSegment[]; external: BorderSegment[]; coast: BorderSegment[];
}

export function classifyBorders(
  topology: BorderSegment[], owners: Record<string, string>,
): ClassifiedBorders {
  const out: ClassifiedBorders = { internal: [], external: [], coast: [] };
  for (const segment of topology) out[classifySegment(segment, owners)].push(segment);
  return out;
}

/** Draw classified borders. `project` maps lon/lat to screen pixels. */
export function drawBorders(
  ctx: CanvasRenderingContext2D,
  borders: ClassifiedBorders,
  project: (lon: number, lat: number) => [number, number],
): void {
  const stroke = (segments: BorderSegment[], style: string, width: number, dash: number[]) => {
    ctx.save();
    ctx.strokeStyle = style; ctx.lineWidth = width; ctx.setLineDash(dash);
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (const s of segments) {
      const [ax, ay] = project(s.a[0], s.a[1]);
      const [bx, by] = project(s.b[0], s.b[1]);
      ctx.moveTo(ax, ay); ctx.lineTo(bx, by);
    }
    ctx.stroke();
    ctx.restore();
  };
  // Internal province edges: subtle dashed ink.
  stroke(borders.internal, 'rgba(45,32,18,0.28)', 0.8, [3, 3]);
  // Coastline: engraved dark ink.
  stroke(borders.coast, 'rgba(43,29,14,0.75)', 1.4, []);
  // External realm borders: crisp thick dark-ink outline.
  stroke(borders.external, 'rgba(35,22,10,0.92)', 2.2, []);
}
