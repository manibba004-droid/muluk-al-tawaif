/**
 * Portolan & parchment terrain base layer. Rendered once into a high-DPI
 * offscreen canvas in world-projected coordinates (seeded grain, rhumb
 * lines, compass rose, bathymetry ripples, rivers, mountain hachures),
 * then blitted each frame — no per-frame noise recalculation, no external
 * images/fonts/CDNs.
 */
export type Projector = (lon: number, lat: number) => [number, number];

interface ProvinceShape { id: string; polygons: [number, number][][][] }

/** Deterministic seeded grain (visual only; never touches simulation RNG). */
function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Major rivers as lon/lat polylines (source -> mouth). */
export const RIVERS: Record<string, [number, number][]> = {
  guadalquivir: [[-2.9, 37.9], [-3.8, 37.9], [-4.8, 37.9], [-5.9, 37.6], [-6.0, 37.4], [-6.35, 36.8]],
  ebro: [[-4.4, 42.9], [-3.5, 42.6], [-2.4, 42.5], [-1.2, 42.2], [-0.5, 41.6], [0.4, 41.2], [0.8, 40.7]],
  tagus: [[-1.7, 40.3], [-3.0, 39.9], [-4.0, 39.9], [-5.0, 39.8], [-6.2, 39.7], [-7.4, 39.6], [-8.7, 39.2], [-9.1, 38.7]],
  guadiana: [[-3.0, 39.0], [-4.2, 38.9], [-5.4, 38.9], [-6.4, 38.9], [-7.0, 38.0], [-7.4, 37.2]],
  duero: [[-2.4, 41.9], [-3.7, 41.6], [-4.7, 41.5], [-5.7, 41.5], [-6.8, 41.3], [-7.9, 41.1], [-8.6, 41.15]],
  sebou: [[-4.7, 33.8], [-5.3, 34.0], [-5.9, 34.2], [-6.6, 34.25]],
  moulouya: [[-3.2, 33.9], [-3.0, 34.5], [-2.9, 35.0], [-2.3, 35.1]],
};

/** Mountain ranges as lon/lat spine polylines for engraved hachures. */
export const RANGES: Record<string, [number, number][]> = {
  sierraNevada: [[-3.6, 37.05], [-3.3, 37.05], [-3.0, 37.0], [-2.6, 37.1]],
  sierraMorena: [[-6.2, 38.1], [-5.2, 38.25], [-4.2, 38.35], [-3.2, 38.3], [-2.4, 38.4]],
  sistemaCentral: [[-5.9, 40.25], [-5.0, 40.35], [-4.1, 40.7], [-3.4, 41.0], [-2.6, 41.15]],
  cantabrian: [[-7.2, 43.0], [-6.2, 43.05], [-5.2, 43.0], [-4.2, 42.95], [-3.4, 43.0]],
  pyrenees: [[-1.8, 43.0], [-0.8, 42.75], [0.2, 42.6], [1.2, 42.5], [2.2, 42.45], [3.1, 42.45]],
  rif: [[-5.9, 35.2], [-5.2, 35.05], [-4.5, 34.95], [-3.8, 35.0], [-3.0, 35.1]],
};

function traceRing(ctx: CanvasRenderingContext2D, ring: [number, number][], project: Projector): void {
  ring.forEach(([lon, lat], i) => {
    const [x, y] = project(lon, lat);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.closePath();
}

function landPath(ctx: CanvasRenderingContext2D, provinces: ProvinceShape[], project: Projector): void {
  ctx.beginPath();
  for (const p of provinces) for (const poly of p.polygons) for (const ring of poly) traceRing(ctx, ring, project);
}

/** Engraved Andalusi compass rose with 16 points and a fleur-de-lis north. */
function drawCompassRose(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = 'rgba(90,64,32,0.65)';
  ctx.fillStyle = 'rgba(90,64,32,0.5)';
  for (const ring of [r, r * 0.72, r * 0.3]) {
    ctx.beginPath(); ctx.arc(0, 0, ring, 0, Math.PI * 2);
    ctx.lineWidth = 1; ctx.stroke();
  }
  for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * Math.PI * 2;
    const len = i % 4 === 0 ? r : i % 2 === 0 ? r * 0.72 : r * 0.45;
    const spread = 0.09;
    ctx.beginPath();
    ctx.moveTo(Math.cos(angle - spread) * r * 0.08, Math.sin(angle - spread) * r * 0.08);
    ctx.lineTo(Math.cos(angle) * len, Math.sin(angle) * len);
    ctx.lineTo(Math.cos(angle + spread) * r * 0.08, Math.sin(angle + spread) * r * 0.08);
    ctx.closePath();
    ctx.fillStyle = i % 2 === 0 ? 'rgba(120,84,40,0.55)' : 'rgba(240,226,190,0.5)';
    ctx.fill(); ctx.stroke();
  }
  // North fleur: small diamond + cross.
  ctx.beginPath();
  ctx.moveTo(0, -r - 14); ctx.lineTo(6, -r - 2); ctx.lineTo(0, -r + 8); ctx.lineTo(-6, -r - 2);
  ctx.closePath();
  ctx.fillStyle = 'rgba(140,60,40,0.75)'; ctx.fill();
  ctx.beginPath(); ctx.arc(0, 0, 4, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(90,64,32,0.8)'; ctx.fill();
  ctx.restore();
}

/**
 * Render the full terrain base into `ctx` covering width x height pixels.
 * `project` maps lon/lat into that pixel space.
 */
export function drawTerrain(
  ctx: CanvasRenderingContext2D, width: number, height: number,
  provinces: ProvinceShape[], project: Projector,
): void {
  const rand = seeded(0xA17A105);
  // Ocean: antique teal-slate with vignette.
  const ocean = ctx.createRadialGradient(width / 2, height / 2, height * 0.2, width / 2, height / 2, height);
  ocean.addColorStop(0, '#6d8291');
  ocean.addColorStop(0.6, '#4d6577');
  ocean.addColorStop(1, '#33495c');
  ctx.fillStyle = ocean;
  ctx.fillRect(0, 0, width, height);
  // Seeded ocean grain.
  ctx.fillStyle = 'rgba(240,230,200,0.05)';
  for (let i = 0; i < 2600; i++) ctx.fillRect(rand() * width, rand() * height, 1.6, 1.6);
  // Rhumb lines from two ocean focal points (Atlantic + Mediterranean).
  const focals = [project(-9.6, 35.2), project(3.6, 38.6)];
  ctx.save();
  ctx.strokeStyle = 'rgba(70,52,30,0.28)';
  ctx.lineWidth = 0.8;
  for (const [fx, fy] of focals) {
    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.lineTo(fx + Math.cos(angle) * width, fy + Math.sin(angle) * width);
      ctx.stroke();
    }
  }
  ctx.restore();
  // Coastal bathymetry ripples: concentric shoreline strokes into the sea.
  for (const [lw, alpha] of [[16, 0.10], [10, 0.14], [5, 0.20]] as const) {
    landPath(ctx, provinces, project);
    ctx.strokeStyle = `rgba(230,238,220,${alpha})`;
    ctx.lineWidth = lw;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
  // Land: warm aged vellum.
  landPath(ctx, provinces, project);
  const land = ctx.createLinearGradient(0, 0, 0, height);
  land.addColorStop(0, '#e8d9ae');
  land.addColorStop(0.55, '#dfc996');
  land.addColorStop(1, '#d3ba82');
  ctx.fillStyle = land;
  ctx.fill('evenodd');
  // Parchment grain + age spots, clipped to land.
  ctx.save();
  landPath(ctx, provinces, project);
  ctx.clip('evenodd');
  ctx.fillStyle = 'rgba(120,90,50,0.06)';
  for (let i = 0; i < 5200; i++) ctx.fillRect(rand() * width, rand() * height, 1.8, 1.8);
  for (let i = 0; i < 26; i++) {
    const x = rand() * width, y = rand() * height, r = 18 + rand() * 60;
    const spot = ctx.createRadialGradient(x, y, 0, x, y, r);
    spot.addColorStop(0, 'rgba(150,110,60,0.10)');
    spot.addColorStop(1, 'rgba(150,110,60,0)');
    ctx.fillStyle = spot;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  // Rivers: tapered ink-blue strokes.
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const river of Object.values(RIVERS)) {
    for (let i = 0; i < river.length - 1; i++) {
      const [ax, ay] = project(river[i]![0], river[i]![1]);
      const [bx, by] = project(river[i + 1]![0], river[i + 1]![1]);
      ctx.beginPath();
      ctx.moveTo(ax, ay); ctx.lineTo(bx, by);
      ctx.strokeStyle = 'rgba(52,92,120,0.75)';
      ctx.lineWidth = 1 + (i / river.length) * 2.4;
      ctx.stroke();
    }
  }
  // Mountain hachures: engraved peaks along range spines.
  ctx.strokeStyle = 'rgba(96,68,38,0.8)';
  ctx.fillStyle = 'rgba(226,204,160,0.55)';
  ctx.lineWidth = 1.1;
  for (const spine of Object.values(RANGES)) {
    for (let i = 0; i < spine.length - 1; i++) {
      const [ax, ay] = project(spine[i]![0], spine[i]![1]);
      const [bx, by] = project(spine[i + 1]![0], spine[i + 1]![1]);
      const dist = Math.hypot(bx - ax, by - ay);
      const peaks = Math.max(2, Math.floor(dist / 26));
      for (let k = 0; k < peaks; k++) {
        const t = (k + rand() * 0.6) / peaks;
        const x = ax + (bx - ax) * t + (rand() - 0.5) * 14;
        const y = ay + (by - ay) * t + (rand() - 0.5) * 10;
        const s = 9 + rand() * 9;
        ctx.beginPath();
        ctx.moveTo(x - s, y + s * 0.55);
        ctx.lineTo(x, y - s * 0.75);
        ctx.lineTo(x + s, y + s * 0.55);
        ctx.closePath();
        ctx.fill(); ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x, y - s * 0.75); ctx.lineTo(x + s * 0.3, y + s * 0.55);
        ctx.stroke();
      }
    }
  }
  ctx.restore();
  // Compass rose in the open Atlantic southwest of Iberia.
  const [cx, cy] = project(-9.6, 35.2);
  drawCompassRose(ctx, cx, cy, Math.min(width, height) * 0.085);
}
