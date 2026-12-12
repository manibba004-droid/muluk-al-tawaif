/**
 * Warscore, war exhaustion and peace treaties (pure headless TS).
 * Wars are tracked deterministically; occupation and battle results
 * feed warscore, sieges/casualties feed exhaustion.
 */
import type { GameState, War } from './types';
import { PROVINCE_BY_ID } from './data/provinces';

export const clampWar = (n: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, n));

export function warBetween(s: GameState, a: string, b: string): War | undefined {
  return (s.wars ?? []).find(
    (w) => (w.a === a && w.b === b) || (w.a === b && w.b === a));
}

export function declareWar(s: GameState, a: string, b: string): War {
  s.wars ??= [];
  const existing = warBetween(s, a, b);
  if (existing) return existing;
  const war: War = {
    a, b, startedTick: s.tick, warscoreA: 0,
    exhaustionA: 0, exhaustionB: 0, occupiedByA: [], occupiedByB: [],
    battlesWonA: 0, battlesWonB: 0,
  };
  s.wars.push(war);
  return war;
}

/** Record a province capture inside an active war (feeds warscore). */
export function recordCapture(
  s: GameState, capturer: string, loser: string, provinceId: string,
): void {
  const war = warBetween(s, capturer, loser);
  if (!war) return;
  const list = war.a === capturer ? war.occupiedByA : war.occupiedByB;
  if (!list.includes(provinceId)) list.push(provinceId);
  recomputeWarscore(s, war);
}

export function recordBattleWin(s: GameState, winner: string, loser: string): void {
  const war = warBetween(s, winner, loser);
  if (!war) return;
  if (war.a === winner) war.battlesWonA++; else war.battlesWonB++;
  recomputeWarscore(s, war);
}

function occupationScore(provinces: string[]): number {
  return provinces.reduce((sum, pid) => {
    const seed = PROVINCE_BY_ID.get(pid);
    return sum + 12 + (seed?.wealth ?? 0) * 2 + (seed?.fortification ?? 0);
  }, 0);
}

export function recomputeWarscore(s: GameState, war: War): number {
  void s;
  war.warscoreA = clampWar(
    occupationScore(war.occupiedByA) - occupationScore(war.occupiedByB) +
      (war.battlesWonA - war.battlesWonB) * 10,
    -100, 100);
  return war.warscoreA;
}

/** Warscore from `faction`'s perspective. */
export function warscoreFor(s: GameState, faction: string, enemy: string): number {
  const war = warBetween(s, faction, enemy);
  if (!war) return 0;
  return war.a === faction ? war.warscoreA : -war.warscoreA;
}

export type PeaceKind = 'enforce' | 'whitePeace' | 'surrender';

/** Max provinces transferable per war, scaled by warscore (anti-wipe cap). */
export function maxTransfer(warscore: number): number {
  if (warscore >= 90) return 3;
  if (warscore >= 75) return 2;
  return 1;
}

export function canEnforce(s: GameState, faction: string, enemy: string): boolean {
  return warscoreFor(s, faction, enemy) >= 60;
}
export function canWhitePeace(s: GameState, faction: string, enemy: string): boolean {
  const war = warBetween(s, faction, enemy);
  if (!war) return false;
  return s.tick - war.startedTick >= 36 ||
    (war.exhaustionA >= 70 && war.exhaustionB >= 70);
}
