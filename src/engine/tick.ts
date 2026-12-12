/**
 * Hybrid Daily / Monthly / Yearly pulse helpers (pure headless TS).
 * The daily step itself lives in simulation.ts (it drives the monthly
 * pulse); this module holds travel-time and multi-day battle math.
 */
import type { ActiveBattle, EdgeKind } from './types';
import { applyCommand } from './simulation';
import type { GameState } from './types';

export const TRAVEL_DAYS: Record<EdgeKind, number> = {
  land: 10, river_crossing: 14, sea_strait: 18, mountain_pass: 22,
};

/** Deterministic travel duration, shortened by commander martial skill. */
export function travelDaysFor(kind: EdgeKind, commanderMartial = 5): number {
  const base = TRAVEL_DAYS[kind];
  const factor = 1 - Math.max(0, commanderMartial - 5) * 0.03;
  return Math.max(4, Math.round(base * factor));
}

export type BattlePhase = 'skirmish' | 'melee' | 'pursuit';
export function battlePhase(battle: ActiveBattle): BattlePhase {
  const weaker = Math.min(
    battle.attackerStrength / Math.max(1, battle.attackerInitial),
    battle.defenderStrength / Math.max(1, battle.defenderInitial));
  if (battle.days < 2) return 'skirmish';
  return weaker < 0.45 ? 'pursuit' : 'melee';
}

/**
 * One day of battle: deterministic casualties scaled by phase and the
 * Men-at-Arms counter efficiency captured at battle start. Mutates the
 * battle record; returns true when a side breaks.
 */
export function advanceBattleDay(battle: ActiveBattle): boolean {
  battle.days += 1;
  const phase = battlePhase(battle);
  const intensity = phase === 'skirmish' ? 0.035 : phase === 'melee' ? 0.07 : 0.11;
  const defenderLoss = Math.round(battle.attackerStrength * intensity * battle.counterEfficiency * 1.3);
  const attackerLoss = Math.round(battle.defenderStrength * intensity * 0.8 / Math.max(0.4, battle.counterEfficiency));
  battle.defenderStrength = Math.max(0, battle.defenderStrength - defenderLoss);
  battle.attackerStrength = Math.max(0, battle.attackerStrength - attackerLoss);
  battle.attackerMorale = Math.max(0, Math.round(
    100 * battle.attackerStrength / Math.max(1, battle.attackerInitial)));
  battle.defenderMorale = Math.max(0, Math.round(
    100 * battle.defenderStrength / Math.max(1, battle.defenderInitial)));
  return battle.attackerMorale <= 25 || battle.defenderMorale <= 25 ||
    battle.attackerStrength === 0 || battle.defenderStrength === 0;
}

/** Fast-forward helper for tests/UI: loop stepDay until n monthly pulses fire. */
export function stepMonths(state: GameState, months: number): GameState {
  let current = state;
  const targetTick = state.tick + months;
  let guard = 0;
  while (current.tick < targetTick && guard < months * 40 + 40) {
    if (current.pendingEvent) {
      current = applyCommand(current, { type: 'eventChoice', choiceIndex: 0 });
    } else if (current.pendingMentalBreak) {
      current = applyCommand(current, { type: 'mentalBreakChoice', choice: 2 });
    } else {
      current = applyCommand(current, { type: 'stepDay' });
    }
    guard += 1;
  }
  return current;
}
