/**
 * CK3-style physical relief layer: deterministic procedural elevation +
 * biome field with northwest hillshading, rendered once into a high-DPI
 * offscreen canvas and cross-faded against the paper map by zoom.
 * Visual only — never touches simulation RNG or determinism.
 */
import { RANGES, RIVERS, type Projector } from './terrainLayer';
import { reliefColor } from './reliefMap';
import type { Season } from './atmosphere';

interface ProvinceShape { id: string; polygons: [number, number][][][] }

/** Smooth zoom-blend alpha: 0 = paper map, 1 = physical terrain. */
export function zoomBlendAlpha(zoomRatio: number): number {
  const t = Math.max(0, Math.min(1, (zoomRatio - 1.25) / (1.9 - 1.25)));
  return t * t * (3 - 2 * t); // smoothstep
}

function hashNoise(x: number, y: number): number {
  let h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  h = h - Math.floor(h);
  return h;
}
function valueNoise(x: number, y: number): number {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hashNoise(xi, yi), b = hashNoise(xi + 1, yi);
  const c = hashNoise(xi, yi + 1), d = hashNoise(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x: number, y: number): number {
  return valueNoise(x, y) * 0.55 + valueNoise(x * 2.1, y * 2.1) * 0.3 +
    valueNoise(x * 4.3, y * 4.3) * 0.15;
}

function distToSegment(
  px: number, py: number, ax: number, ay: number, bx: number, by: number,
): number {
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

/**
 * Deterministic elevation 0..1 at lon/lat: mountain spines raise ridges,
 * river valleys carve lush lowlands, Meseta plateau in the center.
 */
export function elevationAt(lon: number, lat: number): number {
  let elevation = 0.16 + fbm(lon * 1.6 + 10, lat * 1.6) * 0.22;
  // Central Meseta plateau.
  const meseta = Math.exp(-(((lon + 4) / 2.6) ** 2 + ((lat - 40.2) / 1.7) ** 2));
  elevation += meseta * 0.22;
  // Mountain ranges.
  for (const spine of Object.values(RANGES)) {
    const d = distToPolyline(lon, lat, spine);
    elevation += Math.exp(-(d * d) / 0.10) * 0.52;
  }
  // River valleys carve down.
  for (const river of Object.values(RIVERS)) {
    const d = distToPolyline(lon, lat, river);
    elevation -= Math.exp(-(d * d) / 0.05) * 0.16;
  }
  return Math.max(0, Math.min(1, elevation));
}

/** Northwest hillshade factor 0.55..1.25 from elevation gradient. */
export function hillshadeAt(lon: number, lat: number): number {
  const e = 0.045;
  const dx = elevationAt(lon + e, lat) - elevationAt(lon - e, lat);
  const dy = elevationAt(lon, lat + e) - elevationAt(lon, lat - e);
  // Light from northwest: bright where slope faces NW.
  const shade = 1 + (-dx + dy) * 2.6;
  return Math.max(0.55, Math.min(1.25, shade));
}

/** Biome color for elevation + moisture (river proximity), hillshaded. */
export function biomeColor(lon: number, lat: number): [number, number, number] {
  const elevation = elevationAt(lon, lat);
  let riverDist = Infinity;
  for (const river of Object.values(RIVERS)) {
    riverDist = Math.min(riverDist, distToPolyline(lon, lat, river));
  }
  const lush = Math.exp(-(riverDist * riverDist) / 0.22);
  // Dry golden-ochre base -> emerald valleys -> rocky -> snowy ridges.
  let r = 196, g = 164, b = 96;
  r += (74 - r) * lush; g += (140 - g) * lush; b += (74 - b) * lush;
  const rock = Math.max(0, Math.min(1, (elevation - 0.55) / 0.25));
  r += (128 - r) * rock; g += (112 - g) * rock; b += (96 - b) * rock;
  const snow = Math.max(0, Math.min(1, (elevation - 0.88) / 0.10));
  r += (246 - r) * snow; g += (248 - g) * snow; b += (250 - b) * snow;
  const shade = hillshadeAt(lon, lat);
  return [
    Math.max(0, Math.min(255, Math.round(r * shade))),
    Math.max(0, Math.min(255, Math.round(g * shade))),
    Math.max(0, Math.min(255, Math.round(b * shade))),
  ];
}

/**
 * Render the physical relief layer: sunlit ocean with turquoise shelves,
 * hillshaded biome land clipped to real polygons, water shimmer seeds.
 */
export function drawRelief(
  ctx: CanvasRenderingContext2D, width: number, height: number,
  provinces: ProvinceShape[], project: Projector,
  unproject: (x: number, y: number) => [number, number],
  season: Season = 'summer',
): void {
  // Deep sunlit ocean.
  const ocean = ctx.createRadialGradient(width / 2, height / 2, height * 0.15, width / 2, height / 2, height);
  ocean.addColorStop(0, '#3d7d8c');
  ocean.addColorStop(0.6, '#2c6478');
  ocean.addColorStop(1, '#1d4a63');
  ctx.fillStyle = ocean;
  ctx.fillRect(0, 0, width, height);
  const landPath = () => {
    ctx.beginPath();
    for (const p of provinces) for (const poly of p.polygons) for (const ring of poly) {
      ring.forEach(([lon, lat], i) => {
        const [x, y] = project(lon, lat);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.closePath();
    }
  };
  // Turquoise shallow shelves.
  for (const [lw, alpha] of [[26, 0.16], [16, 0.22], [8, 0.30]] as const) {
    landPath();
    ctx.strokeStyle = `rgba(94,205,196,${alpha})`;
    ctx.lineWidth = lw;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
  // Elevation/biome field sampled on a grid, clipped to land.
  const cell = 7;
  const cols = Math.ceil(width / cell), rows = Math.ceil(height / cell);
  const field = document.createElement('canvas');
  field.width = cols; field.height = rows;
  const fctx = field.getContext('2d')!;
  const image = fctx.createImageData(cols, rows);
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const [lon, lat] = unproject(col * cell, row * cell);
      const [r, g, b] = reliefColor(lon, lat, season);
      const idx = (row * cols + col) * 4;
      image.data[idx] = r; image.data[idx + 1] = g; image.data[idx + 2] = b;
      image.data[idx + 3] = 255;
    }
  }
  fctx.putImageData(image, 0, 0);
  ctx.save();
  landPath();
  ctx.clip('evenodd');
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(field, 0, 0, width, height);
  ctx.restore();
  // Crisp coastline.
  landPath();
  ctx.strokeStyle = 'rgba(30,42,40,0.65)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
}
