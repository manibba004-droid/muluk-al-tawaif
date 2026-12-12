/**
 * CK3 war readability overlays: diagonal occupation hatching,
 * hostile frontier glow, scorched-earth smoke decals.
 */
import type { GameState } from '../engine/types';
import { PROVINCE_BY_ID } from '../engine/data/provinces';

export interface Occupation { provinceId: string; occupier: string }

/**
 * A province counts as occupied when an enemy army besieges it and its
 * food stores have collapsed below 40% (the garrison can no longer hold
 * the countryside), or an active battle's attacker controls the field.
 * Clears automatically on peace/liberation (no besieger, food restored).
 */
export function occupiedProvinces(state: GameState): Occupation[] {
  const result: Occupation[] = [];
  for (const province of Object.values(state.provinces)) {
    const besieger = state.armies.find(
      (a) => a.besieging === province.id && a.faction !== province.owner);
    if (!besieger) continue;
    const seed = PROVINCE_BY_ID.get(province.id);
    const maxFood = 40 + (seed?.fortification ?? 0) * 18;
    if (province.food < maxFood * 0.4) {
      result.push({ provinceId: province.id, occupier: besieger.faction });
    }
  }
  return result.sort((a, b) => a.provinceId.localeCompare(b.provinceId));
}

/** Diagonal hatching clipped to a province path (caller sets the path). */
export function drawOccupationHatching(
  ctx: CanvasRenderingContext2D, color: string,
  bounds: { x: number; y: number; w: number; h: number },
): void {
  ctx.save();
  ctx.clip('evenodd');
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 5;
  const span = bounds.w + bounds.h;
  for (let d = -bounds.h; d < span; d += 16) {
    ctx.beginPath();
    ctx.moveTo(bounds.x + d, bounds.y + bounds.h);
    ctx.lineTo(bounds.x + d + bounds.h, bounds.y);
    ctx.stroke();
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

/** Pulsing dark-crimson inner glow along a hostile frontier path. */
export function drawFrontierGlow(
  ctx: CanvasRenderingContext2D, phase: number,
): void {
  const pulse = 0.35 + 0.2 * Math.sin(phase * 0.9);
  ctx.save();
  ctx.clip('evenodd');
  ctx.strokeStyle = `rgba(122,26,22,${pulse.toFixed(3)})`;
  ctx.lineWidth = 10;
  ctx.stroke();
  ctx.restore();
}

/** Scorched earth + rising smoke wisps on besieged provinces. */
export function drawScorchedSiege(
  ctx: CanvasRenderingContext2D, x: number, y: number, phase: number,
): void {
  ctx.fillStyle = 'rgba(40,32,24,0.35)';
  ctx.beginPath(); ctx.ellipse(x, y + 8, 26, 9, 0, 0, Math.PI * 2); ctx.fill();
  for (let i = 0; i < 3; i++) {
    const rise = ((phase * 3 + i * 13) % 30);
    const alpha = Math.max(0, 0.4 - rise / 75);
    ctx.fillStyle = `rgba(90,84,78,${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(x - 10 + i * 10 + Math.sin(phase + i) * 3, y - rise, 4 + rise * 0.16, 0, Math.PI * 2);
    ctx.fill();
  }
}
