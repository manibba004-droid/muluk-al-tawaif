/** Pure camera math for the portolan map: pan, cursor zoom, pinch, clamping. */
export interface View { scale: number; ox: number; oy: number }
export interface WorldBounds { minX: number; minY: number; maxX: number; maxY: number }

export const MIN_SCALE = 18;
export const MAX_SCALE = 1100;

export function fitView(w: number, h: number, b: WorldBounds): View {
  const scale = Math.min(w / (b.maxX - b.minX), h / (b.maxY - b.minY)) * 0.98;
  return {
    scale,
    ox: (w - (b.maxX - b.minX) * scale) / 2 - b.minX * scale,
    oy: (h - (b.maxY - b.minY) * scale) / 2 - b.minY * scale,
  };
}

/** Clamp scale and keep the world from being panned entirely off-screen. */
export function clampView(view: View, w: number, h: number, b: WorldBounds): View {
  const scale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, view.scale));
  const margin = 120;
  const minOx = margin - b.maxX * scale;
  const maxOx = w - margin - b.minX * scale;
  const minOy = margin - b.maxY * scale;
  const maxOy = h - margin - b.minY * scale;
  return {
    scale,
    ox: Math.max(minOx, Math.min(maxOx, view.ox)),
    oy: Math.max(minOy, Math.min(maxOy, view.oy)),
  };
}

/** Cursor-centered zoom: the world point under (mx,my) stays fixed. */
export function zoomAt(view: View, mx: number, my: number, factor: number,
  w: number, h: number, b: WorldBounds): View {
  const scale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, view.scale * factor));
  const k = scale / view.scale;
  return clampView({
    scale,
    ox: mx - (mx - view.ox) * k,
    oy: my - (my - view.oy) * k,
  }, w, h, b);
}

export function panBy(view: View, dx: number, dy: number,
  w: number, h: number, b: WorldBounds): View {
  return clampView({ ...view, ox: view.ox + dx, oy: view.oy + dy }, w, h, b);
}

/** Two-finger pinch: zoom about the moving midpoint plus midpoint pan. */
export function pinchView(view: View,
  prev: { x: number; y: number; dist: number },
  next: { x: number; y: number; dist: number },
  w: number, h: number, b: WorldBounds): View {
  const factor = prev.dist > 0 ? next.dist / prev.dist : 1;
  const zoomed = zoomAt(view, prev.x, prev.y, factor, w, h, b);
  return panBy(zoomed, next.x - prev.x, next.y - prev.y, w, h, b);
}

/** Cubic ease-out for camera glides. */
export function easeOutCubic(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - clamped, 3);
}

export interface FlyTo { from: View; to: View; startedAt: number; durationMs: number }

/** View centered on world point (x, y) at target scale. */
export function viewCenteredOn(x: number, y: number, scale: number, w: number, h: number): View {
  return { scale, ox: w / 2 - x * scale, oy: h / 2 - y * scale };
}

/** Interpolated view during a flyTo glide; done=true at/after duration. */
export function flyToView(fly: FlyTo, now: number): { view: View; done: boolean } {
  const t = fly.durationMs <= 0 ? 1 : (now - fly.startedAt) / fly.durationMs;
  const e = easeOutCubic(t);
  return {
    view: {
      scale: fly.from.scale + (fly.to.scale - fly.from.scale) * e,
      ox: fly.from.ox + (fly.to.ox - fly.from.ox) * e,
      oy: fly.from.oy + (fly.to.oy - fly.from.oy) * e,
    },
    done: t >= 1,
  };
}

export const screenToWorld = (view: View, mx: number, my: number) => ({
  x: (mx - view.ox) / view.scale,
  y: (my - view.oy) / view.scale,
});

export function visibleBounds(view: View, w: number, h: number, bleed = 0.5) {
  const topLeft = screenToWorld(view, -w * bleed * 0.1, -h * bleed * 0.1);
  const bottomRight = screenToWorld(view, w * (1 + bleed * 0.1), h * (1 + bleed * 0.1));
  return {
    minX: Math.min(topLeft.x, bottomRight.x),
    minY: Math.min(topLeft.y, bottomRight.y),
    maxX: Math.max(topLeft.x, bottomRight.x),
    maxY: Math.max(topLeft.y, bottomRight.y),
  };
}

/** Normalized wheel delta: identical feel for trackpads and notched wheels. */
export const wheelFactor = (deltaY: number): number =>
  Math.exp(-Math.max(-120, Math.min(120, deltaY)) * 0.0016);

/** Crisp stroke width at any zoom. */
export const zoomStroke = (basePx: number, zoomRatio: number): number =>
  basePx / Math.pow(Math.max(1, zoomRatio), 0.72);

export type ZoomTier = 'macro' | 'regional' | 'local' | 'closeup';
export const zoomTier = (zoomRatio: number): ZoomTier =>
  zoomRatio >= 6 ? 'closeup' : zoomRatio >= 3.5 ? 'local'
    : zoomRatio >= 1.8 ? 'regional' : 'macro';
