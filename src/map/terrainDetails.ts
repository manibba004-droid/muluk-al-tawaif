/**
 * Embedded terrain sprawl baked onto the cached relief canvas:
 * irrigated farmland patchwork, olive terraces, cliff striations,
 * beach/silt strips, harbor piers and capital curtain walls.
 * Deterministic seeded placement, zero external assets.
 */
import { RIVERS } from './terrainLayer';
import { reliefElevation } from './reliefMap';
import type { Season } from './atmosphere';

type ToCanvas = (lon: number, lat: number) => [number, number];
type LandTest = (lon: number, lat: number) => boolean;

function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const SEASON_TINT: Record<Season, string[]> = {
  winter: ['rgba(150,142,104,0.5)', 'rgba(112,124,88,0.5)', 'rgba(170,156,116,0.45)'],
  spring: ['rgba(128,152,84,0.55)', 'rgba(168,160,96,0.5)', 'rgba(104,138,78,0.5)'],
  summer: ['rgba(196,164,92,0.55)', 'rgba(150,140,80,0.5)', 'rgba(120,134,74,0.5)'],
  autumn: ['rgba(184,132,72,0.55)', 'rgba(150,116,70,0.5)', 'rgba(128,120,70,0.5)'],
};

/** Patchwork fields + olive rows near river basins and capitals. */
export function drawFarmland(
  ctx: CanvasRenderingContext2D, toCanvas: ToCanvas, landTest: LandTest,
  capitals: [number, number][], season: Season,
): void {
  const rand = seeded(0xfa12);
  const tints = SEASON_TINT[season];
  const anchors: [number, number][] = [...capitals];
  for (const river of Object.values(RIVERS)) {
    for (let i = 0; i < river.length; i += 2) anchors.push(river[i]!);
  }
  for (const [lon, lat] of anchors) {
    const patches = 7;
    for (let i = 0; i < patches; i++) {
      const plon = lon + (rand() - 0.5) * 0.85;
      const plat = lat + (rand() - 0.5) * 0.65;
      if (!landTest(plon, plat)) continue;
      if (reliefElevation(plon, plat) > 0.62) continue;
      const [x, y] = toCanvas(plon, plat);
      const w = 16 + rand() * 30, h = 10 + rand() * 18;
      const angle = rand() * Math.PI;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.fillStyle = tints[Math.floor(rand() * tints.length)]!;
      ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.strokeStyle = 'rgba(94,70,48,0.45)';
      ctx.lineWidth = 1;
      ctx.strokeRect(-w / 2, -h / 2, w, h);
      // Olive-grove rows / terrace lines.
      ctx.strokeStyle = 'rgba(74,88,52,0.55)';
      for (let row = -h / 2 + 3; row < h / 2; row += 4) {
        ctx.beginPath(); ctx.moveTo(-w / 2 + 2, row); ctx.lineTo(w / 2 - 2, row); ctx.stroke();
      }
      ctx.restore();
    }
  }
}

/** Cliff striations/scree on steep gradients + valley ambient occlusion. */
export function drawCliffs(
  ctx: CanvasRenderingContext2D, width: number, height: number,
  toLonLat: (px: number, py: number) => [number, number], landTest: LandTest,
): void {
  const rand = seeded(0xc11f);
  for (let i = 0; i < 2600; i++) {
    const px = rand() * width, py = rand() * height;
    const [lon, lat] = toLonLat(px, py);
    if (!landTest(lon, lat)) continue;
    const e = reliefElevation(lon, lat);
    const grad = Math.abs(reliefElevation(lon + 0.08, lat) - e) +
      Math.abs(reliefElevation(lon, lat + 0.08) - e);
    if (e > 0.55 && grad > 0.05) {
      ctx.strokeStyle = 'rgba(70,60,48,0.5)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(px - 5, py + 3);
      ctx.lineTo(px, py - 4);
      ctx.lineTo(px + 5, py + 3);
      ctx.stroke();
    } else if (e < 0.3) {
      ctx.fillStyle = 'rgba(60,48,32,0.10)';
      ctx.beginPath(); ctx.arc(px, py, 7, 0, Math.PI * 2); ctx.fill();
    }
  }
}

/** Sandy beach strips + river silt banks (drawn along coast/river lines). */
export function drawShorelines(
  ctx: CanvasRenderingContext2D, toCanvas: ToCanvas,
  coastRings: [number, number][][],
): void {
  ctx.strokeStyle = 'rgba(216,190,140,0.55)';
  ctx.lineWidth = 3;
  for (const ring of coastRings) {
    ctx.beginPath();
    ring.forEach(([lon, lat], i) => {
      const [x, y] = toCanvas(lon, lat);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(190,168,120,0.5)';
  ctx.lineWidth = 4;
  for (const river of Object.values(RIVERS)) {
    ctx.beginPath();
    river.forEach(([lon, lat], i) => {
      const [x, y] = toCanvas(lon, lat);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();
  }
}

/** Stone curtain-wall ring + harbor piers at capitals/ports (screen space). */
export function drawCapitalWalls(
  ctx: CanvasRenderingContext2D, x: number, y: number, radius: number,
): void {
  ctx.strokeStyle = 'rgba(90,76,58,0.9)';
  ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = 'rgba(90,76,58,0.95)';
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    ctx.fillRect(x + Math.cos(a) * radius - 2, y + Math.sin(a) * radius - 2, 4, 4);
  }
}
export function drawHarborPiers(
  ctx: CanvasRenderingContext2D, x: number, y: number, phase: number,
): void {
  ctx.strokeStyle = 'rgba(94,70,48,0.95)';
  ctx.lineWidth = 2.6;
  for (const dx of [-9, 0, 9]) {
    ctx.beginPath();
    ctx.moveTo(x + dx, y + 6);
    ctx.lineTo(x + dx + Math.sin(phase * 0.4 + dx) * 1.5, y + 20);
    ctx.stroke();
  }
}
