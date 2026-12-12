/** Ruler stress 0..300, thresholds 100/200/300, mental-break coping. */
import type { GameState } from './types';

export type StressLevel = 0 | 1 | 2 | 3;
export const stressLevelFor = (stress: number): StressLevel =>
  stress >= 300 ? 3 : stress >= 200 ? 2 : stress >= 100 ? 1 : 0;

/** Add stress; returns true when a new threshold triggers a mental break. */
export function addStress(state: GameState, amount: number): boolean {
  const before = stressLevelFor(state.stress);
  state.stress = Math.max(0, Math.min(300, state.stress + amount));
  const after = stressLevelFor(state.stress);
  if (after > before && !state.pendingMentalBreak) {
    state.pendingMentalBreak = true;
    return true;
  }
  return false;
}

/** Trait-contradiction stress for common ruler actions. */
export function stressForAction(
  traits: string[], action: 'payTribute' | 'backDown' | 'declareWar' | 'execute' | 'patronize',
): number {
  switch (action) {
    case 'payTribute': return traits.includes('pious') ? 25 : traits.includes('warlike') ? 15 : 5;
    case 'backDown': return traits.includes('warlike') ? 25 : traits.includes('charismatic') ? 10 : -5;
    case 'declareWar': return traits.includes('diplomatic') ? 20 : traits.includes('warlike') ? -15 : 5;
    case 'execute': return traits.includes('just') || traits.includes('pious') ? 30 : -5;
    case 'patronize': return traits.includes('scholarly') ? -20 : traits.includes('greedy') ? 10 : -5;
  }
}

/** Resolve a mental break: 0 retreat, 1 tax crackdown, 2 coping trait. */
export function resolveMentalBreak(state: GameState, choice: 0 | 1 | 2): void {
  if (!state.pendingMentalBreak) return;
  state.pendingMentalBreak = false;
  const me = state.factions[state.playerFaction]!;
  if (choice === 0) {
    me.treasury = Math.max(0, me.treasury - 60);
    state.stress = Math.max(0, state.stress - 80);
  } else if (choice === 1) {
    me.treasury += 120;
    for (const court of ['nobles', 'berbers', 'saqaliba', 'ulema'] as const) {
      me.court[court] = Math.max(0, me.court[court] - 12);
    }
    state.stress = Math.max(0, state.stress - 50);
  } else {
    const trait = state.copingTraits.length % 2 === 0 ? 'reclusive' : 'irritable';
    if (!state.copingTraits.includes(trait)) state.copingTraits.push(trait);
    state.stress = Math.max(0, state.stress - 100);
  }
}
