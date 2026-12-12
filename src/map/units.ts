/**
 * Miniature painted unit silhouettes, pitched siege camps, and live
 * battle clash effects (procedural canvas, zero assets).
 */
import type { MaaType } from '../engine/types';

export type UnitSpriteKey = MaaType | 'levy';

/** Deterministic dominant-regiment selector (ties break by fixed order). */
export function unitSpriteFor(maa: Record<MaaType, number> | undefined): UnitSpriteKey {
  if (!maa) return 'levy';
  const order: MaaType[] = ['jinetes', 'spearmen', 'crossbowmen', 'mangonels'];
  let best: UnitSpriteKey = 'levy';
  let bestCount = 0;
  for (const type of order) {
    if ((maa[type] ?? 0) > bestCount) {
      bestCount = maa[type]!;
      best = type;
    }
  }
  return best;
}

/** Miniature historical silhouette with grounded contact shadow. */
export function drawUnitSilhouette(
  ctx: CanvasRenderingContext2D, x: number, y: number,
  sprite: UnitSpriteKey, facing: 1 | -1 = 1, scale = 1,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(facing * scale, scale);
  ctx.fillStyle = 'rgba(30,22,14,0.35)';
  ctx.beginPath(); ctx.ellipse(0, 10, 13, 3.4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#2e2418';
  ctx.fillStyle = '#3d2c1c';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  if (sprite === 'jinetes') {
    // Andalusi horseman: horse body, rider, couched lance, round shield.
    ctx.beginPath(); ctx.ellipse(0, 2, 11, 4.6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(8, 0); ctx.lineTo(13, -6); ctx.lineTo(16, -4);
    ctx.moveTo(-7, 5); ctx.lineTo(-9, 10); ctx.moveTo(7, 5); ctx.lineTo(9, 10);
    ctx.moveTo(-11, 0); ctx.quadraticCurveTo(-15, 4, -13, 9);
    ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-1, -2); ctx.lineTo(0, -11); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, -13, 3, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(17, -13); ctx.stroke();
    ctx.beginPath(); ctx.arc(-4, -7, 4, 0, Math.PI * 2);
    ctx.fillStyle = '#7e2a22'; ctx.fill();
  } else if (sprite === 'mangonels') {
    ctx.beginPath();
    ctx.moveTo(-10, 9); ctx.lineTo(0, -6); ctx.lineTo(10, 9);
    ctx.moveTo(-12, 9); ctx.lineTo(12, 9);
    ctx.moveTo(0, -6); ctx.lineTo(13, -14);
    ctx.stroke();
    ctx.beginPath(); ctx.arc(-7, 10, 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(7, 10, 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(14, -15, 3, 0, Math.PI * 2); ctx.fill();
  } else {
    // Foot soldier: spearman / crossbowman / levy.
    ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(0, 3);
    ctx.moveTo(0, 3); ctx.lineTo(-4, 10); ctx.moveTo(0, 3); ctx.lineTo(4, 10);
    ctx.stroke();
    ctx.beginPath(); ctx.arc(0, -9, 3.2, 0, Math.PI * 2); ctx.fill();
    if (sprite === 'spearmen') {
      ctx.beginPath(); ctx.moveTo(6, 10); ctx.lineTo(6, -17); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(6, -17); ctx.lineTo(3.5, -12); ctx.lineTo(8.5, -12);
      ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.ellipse(-5, -1, 4, 6, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#5e4630'; ctx.fill();
    } else if (sprite === 'crossbowmen') {
      ctx.beginPath(); ctx.moveTo(1, -4); ctx.lineTo(11, -4);
      ctx.moveTo(11, -9); ctx.quadraticCurveTo(14, -4, 11, 1);
      ctx.stroke();
    } else {
      ctx.beginPath(); ctx.moveTo(5, 8); ctx.lineTo(9, -8); ctx.stroke();
    }
  }
  ctx.restore();
}

/** Striped campaign pavilions + mangonel around a besieged fortress. */
export function drawSiegeCampProps(
  ctx: CanvasRenderingContext2D, x: number, y: number, phase: number,
): void {
  for (const [dx, dy] of [[-30, 14], [28, 16], [-6, 24]] as const) {
    ctx.fillStyle = '#e8dcc4';
    ctx.beginPath();
    ctx.moveTo(x + dx - 10, y + dy); ctx.lineTo(x + dx, y + dy - 14);
    ctx.lineTo(x + dx + 10, y + dy); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#7e2a22';
    ctx.beginPath();
    ctx.moveTo(x + dx - 4, y + dy); ctx.lineTo(x + dx, y + dy - 14);
    ctx.lineTo(x + dx + 4, y + dy); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#5e4630'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(x + dx, y + dy - 14); ctx.lineTo(x + dx, y + dy - 19); ctx.stroke();
  }
  drawUnitSilhouette(ctx, x + 34, y - 2, 'mangonels', -1, 0.9);
  // Animated embers.
  for (let i = 0; i < 5; i++) {
    const rise = ((phase * 4 + i * 7) % 22);
    ctx.fillStyle = `rgba(224,138,60,${Math.max(0, 0.8 - rise / 28).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(x - 16 + i * 8 + Math.sin(phase * 1.4 + i) * 2, y + 6 - rise, 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Rhythmic clash sparks + dust between opposing silhouettes. */
export function drawBattleClash(
  ctx: CanvasRenderingContext2D, x: number, y: number, phase: number,
): void {
  drawUnitSilhouette(ctx, x - 20, y + 4, 'jinetes', 1, 0.95);
  drawUnitSilhouette(ctx, x + 20, y + 4, 'spearmen', -1, 0.95);
  const spark = Math.abs(Math.sin(phase * 2.6));
  ctx.strokeStyle = `rgba(255,214,120,${(0.35 + spark * 0.6).toFixed(3)})`;
  ctx.lineWidth = 1.8;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + phase;
    ctx.beginPath();
    ctx.moveTo(x, y - 8);
    ctx.lineTo(x + Math.cos(a) * (5 + spark * 6), y - 8 + Math.sin(a) * (5 + spark * 6));
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(170,150,116,0.30)';
  ctx.beginPath(); ctx.ellipse(x, y + 14, 30, 6, 0, 0, Math.PI * 2); ctx.fill();
}
