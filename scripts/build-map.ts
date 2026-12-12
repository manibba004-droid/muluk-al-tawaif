/**
 * Deterministic map generation.
 * Real 1:50m land polygons (world-atlas/land-50m.json) bounded to Iberia +
 * northern Maghreb, Voronoi cells (d3-delaunay) around historical seed points,
 * each cell clipped against the land geometry (polygon-clipping) so the
 * coastline and Strait of Gibraltar are geographically accurate.
 * Output: src/engine/data/map.json (consumed offline at runtime).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { Delaunay } from 'd3-delaunay';
import { feature } from 'topojson-client';
import polygonClipping from 'polygon-clipping';
import { PROVINCE_SEEDS } from '../src/engine/data/provinces';

type Pair = [number, number];
type Ring = Pair[];
type Polygon = Ring[];
type MultiPolygon = Polygon[];

export const BBOX = { minLon: -10.5, maxLon: 5.0, minLat: 33.5, maxLat: 44.0 };

const round = (n: number) => Math.round(n * 1000) / 1000;
const ringArea = (ring: Ring): number => {
  let a = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    const p = ring[i]!, q = ring[i + 1]!;
    a += p[0] * q[1] - q[0] * p[1];
  }
  return Math.abs(a / 2);
};
function clean(mp: MultiPolygon): MultiPolygon {
  const out: MultiPolygon = [];
  for (const poly of mp) {
    const rings: Ring[] = [];
    for (const ring of poly) {
      const pts: Ring = [];
      for (const [x, y] of ring) {
        const pt: Pair = [round(x), round(y)];
        const last = pts[pts.length - 1];
        if (!last || last[0] !== pt[0] || last[1] !== pt[1]) pts.push(pt);
      }
      if (pts.length >= 4 && ringArea(pts) > 0.0008) rings.push(pts);
    }
    if (rings.length) out.push(rings);
  }
  out.sort((a, b) => ringArea(b[0]!) - ringArea(a[0]!));
  // Keep the mainland body plus sizeable islands; drop cartographic specks.
  return out.filter((poly, i) => i === 0 || ringArea(poly[0]!) > 0.01);
}
function pointInRing([x, y]: Pair, ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i]!, b = ring[j]!;
    if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}
const pointOnLand = (pt: Pair, land: MultiPolygon): boolean =>
  land.some((poly) => pointInRing(pt, poly[0]!) && !poly.slice(1).some((hole) => pointInRing(pt, hole)));

// --- 1. Real land geometry, clipped to the theatre bounding box ---
const topo = JSON.parse(readFileSync(new URL('../node_modules/world-atlas/land-50m.json', import.meta.url), 'utf8')) as never;
const fc = feature(topo, (topo as { objects: { land: never } }).objects.land) as unknown as {
  features?: { geometry: { type: string; coordinates: unknown } }[];
  geometry?: { type: string; coordinates: unknown };
};
const geometries = fc.features ? fc.features.map((f) => f.geometry) : [fc.geometry!];
const worldLand: MultiPolygon = [];
for (const g of geometries) {
  if (g.type === 'Polygon') worldLand.push(g.coordinates as Polygon);
  else if (g.type === 'MultiPolygon') worldLand.push(...(g.coordinates as MultiPolygon));
}
// Theatre boundary: bbox, but the northern edge follows the Pyrenees so
// southern France is excluded; the eastern edge cuts the Mediterranean.
const bboxPoly: Polygon = [[
  [BBOX.minLon, BBOX.minLat], [BBOX.maxLon, BBOX.minLat], [BBOX.maxLon, 41.6],
  [3.25, 42.45], [1.8, 42.55], [0.7, 42.7], [-0.5, 42.95], [-1.8, 43.35],
  [-4.0, 43.75], [BBOX.minLon, BBOX.maxLat], [BBOX.minLon, BBOX.minLat],
]];
const regionalLand = clean(polygonClipping.intersection(worldLand, bboxPoly) as MultiPolygon);
if (!regionalLand.length) throw new Error('No land inside bounding box');
console.log(`regional land polygons: ${regionalLand.length}, vertices: ${regionalLand.flat(2).length}`);

// --- 2. Voronoi cells around historical seeds, clipped to land ---
const points: Pair[] = PROVINCE_SEEDS.map((s) => [s.lon, s.lat]);
const delaunay = Delaunay.from(points);
const voronoi = delaunay.voronoi([BBOX.minLon, BBOX.minLat, BBOX.maxLon, BBOX.maxLat]);

const provinces = PROVINCE_SEEDS.map((seed, i) => {
  const cell = voronoi.cellPolygon(i);
  if (!cell) throw new Error(`No Voronoi cell for ${seed.id}`);
  const clipped = clean(polygonClipping.intersection([cell as Ring], regionalLand) as MultiPolygon);
  if (!clipped.length) throw new Error(`Province ${seed.id} clipped to nothing (seed off land?)`);
  return { id: seed.id, lon: seed.lon, lat: seed.lat, polygons: clipped };
});

// --- 3. Symmetric adjacency graph with edge kinds ---
export type EdgeKind = 'land' | 'mountain_pass' | 'river_crossing' | 'sea_strait';
const MOUNTAIN_BOXES = [ // Pyrenees, Sistema Central, Sierra Morena, Rif, Atlas foothills
  { minLon: -2.0, maxLon: 3.2, minLat: 42.45, maxLat: 43.05 },
  { minLon: -6.2, maxLon: -2.4, minLat: 40.55, maxLat: 41.25 },
  { minLon: -7.0, maxLon: -2.8, minLat: 38.15, maxLat: 38.65 },
  { minLon: -6.0, maxLon: -2.8, minLat: 34.95, maxLat: 35.65 },
  { minLon: -6.5, maxLon: -3.5, minLat: 33.6, maxLat: 34.2 },
];
const RIVERS = [ // Duero, Ebro, Tagus, Guadiana, Guadalquivir (simplified courses)
  { a: [-8.6, 41.15] as Pair, b: [-2.4, 41.75] as Pair },
  { a: [-3.4, 42.9] as Pair, b: [0.7, 40.8] as Pair },
  { a: [-9.1, 38.75] as Pair, b: [-2.0, 40.4] as Pair },
  { a: [-7.4, 37.2] as Pair, b: [-4.2, 39.0] as Pair },
  { a: [-6.35, 36.8] as Pair, b: [-2.9, 38.0] as Pair },
];
function segmentsCross(p1: Pair, p2: Pair, p3: Pair, p4: Pair): boolean {
  const d = (a: Pair, b: Pair, c: Pair) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const d1 = d(p3, p4, p1), d2 = d(p3, p4, p2), d3 = d(p1, p2, p3), d4 = d(p1, p2, p4);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}
function edgeKind(a: Pair, b: Pair): EdgeKind {
  const mid: Pair = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  // Sample the segment: mostly-water crossings are straits/sea lanes.
  let water = 0;
  for (let i = 1; i < 10; i++) {
    const t = i / 10;
    if (!pointOnLand([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], regionalLand)) water++;
  }
  if (water >= 4) return 'sea_strait';
  for (let i = 0; i <= 20; i++) {
    const t = i / 20, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t;
    if (MOUNTAIN_BOXES.some((m) => x >= m.minLon && x <= m.maxLon && y >= m.minLat && y <= m.maxLat)) return 'mountain_pass';
  }
  void mid;
  if (RIVERS.some((r) => segmentsCross(a, b, r.a, r.b))) return 'river_crossing';
  return 'land';
}
const COST: Record<EdgeKind, number> = { land: 1, river_crossing: 1.4, mountain_pass: 2.2, sea_strait: 2.5 };
const adjacency: Record<string, { to: string; kind: EdgeKind; cost: number }[]> = {};
for (const s of PROVINCE_SEEDS) adjacency[s.id] = [];
const addEdge = (i: number, j: number, force?: EdgeKind) => {
  const a = PROVINCE_SEEDS[i]!, b = PROVINCE_SEEDS[j]!;
  if (adjacency[a.id]!.some((e) => e.to === b.id)) return;
  const kind = force ?? edgeKind(points[i]!, points[j]!);
  adjacency[a.id]!.push({ to: b.id, kind, cost: COST[kind] });
  adjacency[b.id]!.push({ to: a.id, kind, cost: COST[kind] });
};
for (let i = 0; i < PROVINCE_SEEDS.length; i++) {
  for (const j of delaunay.neighbors(i)) {
    const dx = points[i]![0] - points[j]![0], dy = points[i]![1] - points[j]![1];
    const dist = Math.hypot(dx, dy);
    // Drop long open-sea Delaunay links, but keep long coastal land links
    // (e.g. Oran–Algiers along the Maghreb shore).
    if (dist > 4.5 || (dist > 3.4 && edgeKind(points[i]!, points[j]!) === 'sea_strait')) continue;
    addEdge(i, j);
  }
}
// The Strait of Gibraltar crossings, guaranteed regardless of Delaunay output.
const idx = new Map(PROVINCE_SEEDS.map((s, i) => [s.id, i]));
for (const [a, b] of [['algeciras', 'ceuta'], ['algeciras', 'tangier'], ['cadiz', 'tangier'], ['malaga', 'ceuta']] as const) {
  addEdge(idx.get(a)!, idx.get(b)!, 'sea_strait');
}
for (const id of Object.keys(adjacency)) adjacency[id]!.sort((x, y) => x.to.localeCompare(y.to));

// --- 4. Validation: symmetry + connectivity (no orphans) ---
for (const [id, edges] of Object.entries(adjacency)) {
  if (!edges.length) throw new Error(`Orphan province: ${id}`);
  for (const e of edges) {
    const back = adjacency[e.to]?.find((x) => x.to === id);
    if (!back || back.kind !== e.kind) throw new Error(`Asymmetric edge ${id}->${e.to}`);
  }
}
const seen = new Set<string>([PROVINCE_SEEDS[0]!.id]);
const queue = [...seen];
while (queue.length) for (const e of adjacency[queue.pop()!]!) if (!seen.has(e.to)) { seen.add(e.to); queue.push(e.to); }
if (seen.size !== PROVINCE_SEEDS.length) throw new Error(`Unreachable provinces: ${PROVINCE_SEEDS.filter((s) => !seen.has(s.id)).map((s) => s.id)}`);

const out = { bbox: BBOX, source: 'world-atlas land-50m (Natural Earth 1:50m), Voronoi-clipped', provinces, adjacency };
writeFileSync(new URL('../src/engine/data/map.json', import.meta.url), JSON.stringify(out));
const kinds = Object.values(adjacency).flat().reduce<Record<string, number>>((m, e) => ((m[e.kind] = (m[e.kind] ?? 0) + 1), m), {});
console.log(`provinces: ${provinces.length}, directed edges: ${Object.values(adjacency).flat().length}`, kinds);
console.log(`map.json bytes: ${JSON.stringify(out).length}`);
