/**
 * Living micro-geography: procedural forests/olive groves, road network
 * with stone bridges, ambient lateen vessels and shoreline surf.
 * Pre-rendered on the cached terrain layer; ships/surf animate per frame.
 */
import { RIVERS } from './terrainLayer';
import { reliefElevation } from './reliefMap';
import type { Season } from './atmosphere';

type Projector = (lon: number, lat: number) => [number, number];

function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/** Deterministic forest/grove clusters masked by elevation and rivers. */
export function drawForests(
  ctx: CanvasRenderingContext2D, width: number, height: number,
  project: Projector, unproject: (x: number, y: number) => [number, number],
  landTest: (lon: number, lat: number) => boolean,
  capitals: [number, number][], season: Season,
): void {
  const rand = seeded(0xA17A1);
  const cell = 26;
  for (let y = cell; y < height; y += cell) {
    for (let x = cell; x < width; x += cell) {
      const jx = x + (rand() - 0.5) * cell;
      const jy = y + (rand() - 0.5) * cell;
      const [lon, lat] = unproject(jx, jy);
      if (!landTest(lon, lat)) continue;
      const elevation = reliefElevation(lon, lat);
      if (elevation > 0.78) continue; // snowy peaks bare
      if (capitals.some(([clon, clat]) => Math.hypot(lon - clon, lat - clat) < 0.32)) continue;
      const density = elevation > 0.42 ? 0.75 : lat > 40 ? 0.55 : 0.34;
      if (rand() > density) continue;
      const trees = 3 + Math.floor(rand() * 5);
      for (let i = 0; i < trees; i++) {
        const tx = jx + (rand() - 0.5) * 20;
        const ty = jy + (rand() - 0.5) * 14;
        const size = 3.4 + rand() * 3.4;
        const pine = elevation > 0.45 || lat > 41;
        const canopy = season === 'autumn' && !pine ? '#a86a34'
          : pine ? '#2c4a34' : '#5d7038';
        ctx.beginPath();
        ctx.ellipse(tx + 2.2, ty + 2.6, size, size * 0.42, 0, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(30,26,14,0.28)';
        ctx.fill();
        ctx.beginPath();
        if (pine) {
          ctx.moveTo(tx, ty - size * 1.7);
          ctx.lineTo(tx - size * 0.72, ty + size * 0.5);
          ctx.lineTo(tx + size * 0.72, ty + size * 0.5);
          ctx.closePath();
        } else {
          ctx.arc(tx, ty, size * 0.82, 0, Math.PI * 2);
        }
        ctx.fillStyle = canopy;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(tx - size * 0.28, ty - size * 0.3, size * 0.34, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(240,230,190,0.30)';
        ctx.fill();
      }
    }
  }
  void project;
}

/** Roads between adjacent capitals + arch bridges over major rivers. */
export function drawRoads(
  ctx: CanvasRenderingContext2D,
  roads: { from: [number, number]; to: [number, number]; kind: string }[],
  project: Projector,
): void {
  ctx.save();
  ctx.lineCap = 'round';
  for (const road of roads) {
    const [x1, y1] = project(road.from[0], road.from[1]);
    const [x2, y2] = project(road.to[0], road.to[1]);
    const mx = (x1 + x2) / 2 + (y2 - y1) * 0.08;
    const my = (y1 + y2) / 2 - (x2 - x1) * 0.08;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo(mx, my, x2, y2);
    ctx.strokeStyle = road.kind === 'mountain_pass'
      ? 'rgba(122,96,64,0.55)' : 'rgba(150,118,74,0.62)';
    ctx.lineWidth = 2.6;
    ctx.setLineDash(road.kind === 'mountain_pass' ? [5, 4] : []);
    ctx.stroke();
    ctx.setLineDash([]);
    // Bridge markers where the road crosses a major river (sampled).
    for (const river of Object.values(RIVERS)) {
      for (let i = 0; i < river.length - 1; i++) {
        const [rx, ry] = project(river[i]![0], river[i]![1]);
        const dist = Math.hypot(rx - mx, ry - my);
        if (dist < 26) {
          ctx.beginPath();
          ctx.arc(rx, ry, 5.5, Math.PI, 0);
          ctx.strokeStyle = '#e8dcc0';
          ctx.lineWidth = 2.4;
          ctx.stroke();
          break;
        }
      }
    }
  }
  ctx.restore();
}

const SEA_LANES: [number, number][][] = [
  [[-5.9, 36.0], [-5.4, 35.9], [-5.0, 35.9]], // Gibraltar
  [[-2.2, 36.7], [-1.2, 36.2], [-0.3, 35.9]], // Almeria-Oran
  [[-0.3, 39.5], [1.2, 39.2], [2.6, 39.6]], // Valencia-Balearics
];

/** Animated lateen vessels drifting along deterministic sea lanes. */
export function drawSeaTraffic(
  ctx: CanvasRenderingContext2D, project: Projector, phase: number, alpha: number,
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  SEA_LANES.forEach((lane, laneIndex) => {
    for (let ship = 0; ship < 2; ship++) {
      const t = ((phase * 0.006 + ship * 0.47 + laneIndex * 0.21) % 1);
      const segment = Math.min(lane.length - 2, Math.floor(t * (lane.length - 1)));
      const local = t * (lane.length - 1) - segment;
      const a = lane[segment]!, b = lane[segment + 1]!;
      const lon = a[0] + (b[0] - a[0]) * local;
      const lat = a[1] + (b[1] - a[1]) * local + Math.sin(phase * 0.2 + ship) * 0.012;
      const [x, y] = project(lon, lat);
      ctx.beginPath();
      ctx.moveTo(x - 7, y + 3);
      ctx.quadraticCurveTo(x, y + 6, x + 8, y + 3);
      ctx.lineTo(x + 5, y);
      ctx.lineTo(x - 5, y);
      ctx.closePath();
      ctx.fillStyle = '#6e4526';
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(x, y - 10);
      ctx.lineTo(x + 7, y - 1);
      ctx.lineTo(x + 0.5, y - 1);
      ctx.closePath();
      ctx.fillStyle = '#f6efdc';
      ctx.fill();
      ctx.strokeStyle = 'rgba(43,29,14,0.8)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }
  });
  ctx.restore();
}
