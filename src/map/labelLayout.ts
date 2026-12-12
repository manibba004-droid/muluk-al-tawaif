/**
 * Zoom-responsive label layout (LOD): contiguous realm clusters with a
 * principal orientation axis (PCA) for macro realm names, and greedy
 * collision avoidance for province labels at close zoom.
 */
export interface LabelBox { x: number; y: number; w: number; h: number }
export interface RealmCluster {
  faction: string;
  provinces: string[];
  center: [number, number]; // lon/lat centroid
  angle: number; // principal axis, radians in projected space
  span: number; // extent along principal axis (projected units)
  area: number; // province count proxy
}

const COS = Math.cos((38.5 * Math.PI) / 180);

/** Largest contiguous land cluster per faction (sea straits don't connect). */
export function realmClusters(
  owners: Record<string, string>,
  adjacency: Record<string, { to: string; kind: string }[]>,
  centers: Record<string, [number, number]>,
): RealmCluster[] {
  const visited = new Set<string>();
  const byFaction = new Map<string, string[][]>();
  for (const pid of Object.keys(owners)) {
    if (visited.has(pid)) continue;
    const faction = owners[pid]!;
    const cluster: string[] = [];
    const queue = [pid];
    visited.add(pid);
    while (queue.length) {
      const current = queue.pop()!;
      cluster.push(current);
      for (const edge of adjacency[current] ?? []) {
        if (edge.kind === 'sea_strait') continue;
        if (owners[edge.to] === faction && !visited.has(edge.to)) {
          visited.add(edge.to);
          queue.push(edge.to);
        }
      }
    }
    const list = byFaction.get(faction) ?? [];
    list.push(cluster);
    byFaction.set(faction, list);
  }
  const clusters: RealmCluster[] = [];
  for (const [faction, lists] of byFaction) {
    const largest = lists.sort((a, b) => b.length - a.length)[0]!;
    const points = largest.map((pid) => {
      const [lon, lat] = centers[pid]!;
      return [lon * COS, -lat] as [number, number];
    });
    const cx = points.reduce((s, p) => s + p[0], 0) / points.length;
    const cy = points.reduce((s, p) => s + p[1], 0) / points.length;
    // PCA principal axis.
    let sxx = 0, syy = 0, sxy = 0;
    for (const [x, y] of points) {
      sxx += (x - cx) ** 2; syy += (y - cy) ** 2; sxy += (x - cx) * (y - cy);
    }
    const angle = points.length > 1 ? 0.5 * Math.atan2(2 * sxy, sxx - syy) : 0;
    const projections = points.map(([x, y]) =>
      (x - cx) * Math.cos(angle) + (y - cy) * Math.sin(angle));
    const span = Math.max(...projections) - Math.min(...projections);
    clusters.push({
      faction, provinces: largest,
      center: [cx / COS, -cy], angle, span, area: largest.length,
    });
  }
  return clusters.sort((a, b) => b.area - a.area);
}

export function boxesOverlap(a: LabelBox, b: LabelBox, pad = 2): boolean {
  return a.x - pad < b.x + b.w && a.x + a.w + pad > b.x &&
    a.y - pad < b.y + b.h && a.y + a.h + pad > b.y;
}

/** Greedy collision avoidance: keep labels in priority order, drop overlaps. */
export function avoidCollisions<T extends { box: LabelBox; priority: number }>(labels: T[]): T[] {
  const kept: T[] = [];
  for (const label of [...labels].sort((a, b) => b.priority - a.priority)) {
    if (!kept.some((k) => boxesOverlap(k.box, label.box))) kept.push(label);
  }
  return kept;
}

/** LOD cross-fade alphas from camera scale. */
export function lodAlphas(scale: number): { realm: number; province: number } {
  const t = Math.max(0, Math.min(1, (scale - 88) / 44)); // 88..132 cross-fade (fit scale ~80)
  return { realm: 1 - t, province: t };
}
