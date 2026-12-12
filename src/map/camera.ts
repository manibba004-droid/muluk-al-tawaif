/** Pure camera math for the portolan map: pan, cursor zoom, pinch, clamping. */
export interface View { scale: number; ox: number; oy: number }
export interface WorldBounds { minX: number; minY: number; maxX: number; maxY: number }

export const MIN_SCALE = 18;
export const MAX_SCALE = 420;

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
