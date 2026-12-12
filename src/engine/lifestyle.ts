/** Ruler lifestyle focus: 4 trees x 3 tiers, monthly focus points. */
import type { GameState, LifestyleId } from './types';

export const LIFESTYLES: LifestyleId[] = ['martial', 'stewardship', 'diplomacy', 'scholarship'];
export const PERK_COST = [100, 250, 500]; // focus points per tier

export function setLifestyle(state: GameState, lifestyle: LifestyleId): void {
  state.lifestyle = lifestyle;
}

/** Monthly focus accrual + passive perk effects. */
export function lifestyleTick(state: GameState): void {
  if (!state.lifestyle) return;
  const ruler = Object.values(state.characters).find(
    (c) => c.alive && c.factionId === state.playerFaction && c.role === 'ruler');
  const aptitude = state.lifestyle === 'martial' ? ruler?.martial ?? 5
    : state.lifestyle === 'scholarship' ? ruler?.learning ?? 5
    : ruler?.statecraft ?? 5;
  state.focusPoints += 8 + aptitude;
  const tier = state.perks[state.lifestyle];
  const me = state.factions[state.playerFaction]!;
  if (state.lifestyle === 'stewardship' && tier >= 1) me.treasury += 4 * tier;
  if (state.lifestyle === 'diplomacy' && tier >= 1) me.prestige = Math.min(100, me.prestige + 0.3 * tier);
  if (state.lifestyle === 'scholarship' && tier >= 2) me.court.ulema = Math.min(100, me.court.ulema + 0.4);
  if (state.lifestyle === 'martial' && tier >= 2) me.warExhaustion = Math.max(0, me.warExhaustion - 1);
}

/** Unlock next perk tier in the active lifestyle if affordable. */
export function unlockPerk(state: GameState): boolean {
  if (!state.lifestyle) return false;
  const tier = state.perks[state.lifestyle];
  if (tier >= 3) return false;
  const cost = PERK_COST[tier]!;
  if (state.focusPoints < cost) return false;
  state.focusPoints -= cost;
  state.perks[state.lifestyle] = tier + 1;
  return true;
}

export interface MajorDecision {
  id: string; labelKey: string; goldCost: number;
  available: (state: GameState) => boolean;
}
export const MAJOR_DECISIONS: MajorDecision[] = [
  { id: 'grand-library', labelKey: 'decision.library', goldCost: 200,
    available: (s) => (s.factions[s.playerFaction]?.treasury ?? 0) >= 200 },
  { id: 'fortify-strait', labelKey: 'decision.strait', goldCost: 150,
    available: (s) => ['algeciras', 'tangier', 'ceuta'].some(
      (pid) => s.provinces[pid]?.owner === s.playerFaction) },
  { id: 'poetic-assembly', labelKey: 'decision.poetry', goldCost: 80,
    available: (s) => (s.factions[s.playerFaction]?.treasury ?? 0) >= 80 },
  { id: 'proclaim-caliphate', labelKey: 'decision.caliphate', goldCost: 0,
    available: (s) => s.bookmarkId === '300ah' && !s.flags.includes('caliphate_proclaimed') },
  { id: 'summon-almoravids', labelKey: 'decision.almoravids', goldCost: 0,
    available: (s) => s.bookmarkId === '479ah' && !s.almoravid },
];

export function enactDecision(state: GameState, decisionId: string): boolean {
  const decision = MAJOR_DECISIONS.find((d) => d.id === decisionId);
  const me = state.factions[state.playerFaction]!;
  if (!decision || !decision.available(state) || me.treasury < decision.goldCost) return false;
  if (state.flags.includes(`decision:${decisionId}`) && decisionId !== 'poetic-assembly') return false;
  me.treasury -= decision.goldCost;
  state.flags.push(`decision:${decisionId}`);
  if (decisionId === 'grand-library') {
    me.court.ulema = Math.min(100, me.court.ulema + 15);
    me.prestige = Math.min(100, me.prestige + 8);
  } else if (decisionId === 'fortify-strait') {
    for (const pid of ['algeciras', 'tangier', 'ceuta']) {
      const prov = state.provinces[pid];
      if (prov?.owner === state.playerFaction) prov.garrison += 600;
    }
  } else if (decisionId === 'poetic-assembly') {
    me.court.nobles = Math.min(100, me.court.nobles + 10);
    me.prestige = Math.min(100, me.prestige + 5);
    state.stress = Math.max(0, state.stress - 25);
  }
  return true;
}
