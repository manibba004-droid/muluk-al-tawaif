/** Seasonal palette mapping, drifting cloud shadows, golden vignette. */
export type Season = 'winter' | 'spring' | 'summer' | 'autumn';

/** Gregorian month (1-12) -> season. */
export function seasonForMonth(monthCE: number): Season {
  const month = ((monthCE - 1) % 12 + 12) % 12 + 1;
  if (month === 12 || month <= 2) return 'winter';
  if (month <= 5) return 'spring';
  if (month <= 8) return 'summer';
  return 'autumn';
}

/** Lightweight drifting cloud shadows + warm vignette (per-frame, cheap). */
export function drawAtmosphere(
  ctx: CanvasRenderingContext2D, width: number, height: number, phase: number,
): void {
  ctx.save();
  for (let i = 0; i < 7; i++) {
    const speed = 0.35 + (i % 3) * 0.14;
    const x = ((i * 317 + phase * speed * 6) % (width + 420)) - 210;
    const y = ((i * 197) % Math.max(1, height)) + Math.sin(phase * 0.05 + i) * 14;
    const radius = 130 + (i % 4) * 55;
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, 'rgba(28,30,44,0.09)');
    gradient.addColorStop(1, 'rgba(28,30,44,0)');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.ellipse(x, y, radius * 1.5, radius * 0.62, 0.2, 0, Math.PI * 2);
    ctx.fill();
  }
  const vignette = ctx.createRadialGradient(
    width / 2, height / 2, Math.min(width, height) * 0.42,
    width / 2, height / 2, Math.max(width, height) * 0.78);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(64,38,10,0.20)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}
