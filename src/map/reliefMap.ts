/**
 * Anatomical Iberian/Maghreb relief: explicit ridge splines + carved
 * river valleys + fBm detail, surface-normal NW lighting, valley AO,
 * seasonal snowline. Deterministic, visual only.
 */
import { RIVERS } from './terrainLayer';
import type { Season } from './atmosphere';

export const RIDGES: Record<string, [number, number][]> = {
  pyrenees: [[-1.8, 43.2], [-0.5, 42.8], [0.7, 42.6], [1.8, 42.5], [3.1, 42.4]],
  cantabrian: [[-7.2, 43.4], [-5.8, 43.1], [-4.2, 43.0], [-2.6, 43.1]],
  sistemaCentral: [[-6.2, 40.2], [-4.8, 40.6], [-3.6, 40.9], [-2.2, 41.2], [-1.2, 41.6]],
  sistemaIberico: [[-2.4, 41.9], [-1.6, 41.2], [-0.9, 40.5], [-0.4, 39.9]],
  sierraMorena: [[-6.6, 38.1], [-5.4, 38.3], [-4.2, 38.4], [-3.0, 38.3], [-2.0, 38.2]],
  sierraNevada: [[-3.7, 37.0], [-3.3, 37.05], [-2.8, 37.1]],
  rif: [[-5.9, 35.4], [-5.2, 35.2], [-4.4, 35.1], [-3.6, 35.0], [-2.9, 35.1]],
  middleAtlas: [[-5.2, 33.6], [-4.4, 33.4], [-3.6, 33.6], [-2.9, 34.0]],
};

function hashNoise(x: number, y: number): number {
  const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return h - Math.floor(h);
}
function valueNoise(x: number, y: number): number {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hashNoise(xi, yi), b = hashNoise(xi + 1, yi);
  const c = hashNoise(xi, yi + 1), d = hashNoise(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (x: number, y: number) =>
  valueNoise(x, y) * 0.5 + valueNoise(x * 2.2, y * 2.2) * 0.32 + valueNoise(x * 4.7, y * 4.7) * 0.18;

function distToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}
function distToPolyline(lon: number, lat: number, line: [number, number][]): number {
  let best = Infinity;
  for (let i = 0; i < line.length - 1; i++) {
    best = Math.min(best, distToSegment(lon, lat, line[i]![0], line[i]![1], line[i + 1]![0], line[i + 1]![1]));
  }
  return best;
}

/** Anatomical elevation 0..1. */
export function reliefElevation(lon: number, lat: number): number {
  let elevation = 0.14 + fbm(lon * 1.7 + 7, lat * 1.7) * 0.2;
  const meseta = Math.exp(-(((lon + 4) / 2.7) ** 2 + ((lat - 40.3) / 1.8) ** 2));
  elevation += meseta * 0.24;
  for (const spine of Object.values(RIDGES)) {
    const d = distToPolyline(lon, lat, spine);
    elevation += Math.exp(-(d * d) / 0.09) * 0.58;
  }
  for (const river of Object.values(RIVERS)) {
    const d = distToPolyline(lon, lat, river);
    elevation -= Math.exp(-(d * d) / 0.045) * 0.18;
  }
  return Math.max(0, Math.min(1, elevation));
}

/** Surface normal + NW sunlight factor with valley ambient occlusion. */
export function reliefLighting(lon: number, lat: number): number {
  const e = 0.04;
  const dx = (reliefElevation(lon + e, lat) - reliefElevation(lon - e, lat)) / (2 * e);
  const dy = (reliefElevation(lon, lat + e) - reliefElevation(lon, lat - e)) / (2 * e);
  // Normal (-dx, -dy, k); light from northwest (-0.55, 0.55, 0.62).
  const k = 2.4;
  const len = Math.hypot(dx, dy, k) || 1;
  const dot = (-dx * -0.55 + -dy * 0.55 + k * 0.62) / len;
  const ao = 0.82 + reliefElevation(lon, lat) * 0.18; // valleys darker
  return Math.max(0.45, Math.min(1.3, (0.55 + dot * 0.75) * ao));
}

export const SNOWLINE: Record<Season, number> = {
  winter: 0.80, spring: 0.76, summer: 0.88, autumn: 0.8,
};

/** Seasonal biome color with normal lighting and snow mask. */
export function reliefColor(lon: number, lat: number, season: Season): [number, number, number] {
  const elevation = reliefElevation(lon, lat);
  let riverDist = Infinity;
  for (const river of Object.values(RIVERS)) {
    riverDist = Math.min(riverDist, distToPolyline(lon, lat, river));
  }
  const lush = Math.exp(-(riverDist * riverDist) / 0.2);
  const palettes: Record<Season, { dry: [number, number, number]; lush: [number, number, number] }> = {
    winter: { dry: [164, 152, 120], lush: [84, 108, 82] },
    spring: { dry: [182, 160, 104], lush: [86, 124, 74] },
    summer: { dry: [206, 166, 96], lush: [104, 128, 76] },
    autumn: { dry: [190, 138, 82], lush: [122, 114, 66] },
  };
  const palette = palettes[season];
  let [r, g, b] = palette.dry;
  r += (palette.lush[0] - r) * lush;
  g += (palette.lush[1] - g) * lush;
  b += (palette.lush[2] - b) * lush;
  const rock = Math.max(0, Math.min(1, (elevation - 0.55) / 0.25));
  r += (126 - r) * rock; g += (110 - g) * rock; b += (94 - b) * rock;
  const ridged = 1 - Math.abs(2 * fbm(lon * 14 + 31, lat * 14) - 1);
  const crag = 1 - Math.abs(2 * fbm(lon * 34, lat * 34) - 1);
  const ridgeNoise = ridged * 0.11 + crag * 0.05;
  const snow = Math.max(0, Math.min(1,
    (elevation + ridgeNoise - 0.16 - SNOWLINE[season]) / 0.018));
  r += (248 - r) * snow; g += (250 - g) * snow; b += (252 - b) * snow;
  const light = reliefLighting(lon, lat);
  return [
    Math.max(0, Math.min(255, Math.round(r * light))),
    Math.max(0, Math.min(255, Math.round(g * light))),
    Math.max(0, Math.min(255, Math.round(b * light))),
  ];
}
