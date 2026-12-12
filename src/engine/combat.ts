/** Men-at-Arms regiments, RPS counters, champions, battle reports. */
import type { GameState, MaaType } from './types';
import { nextRandom } from './rng';

export const MAA_TYPES: MaaType[] = ['jinetes', 'spearmen', 'crossbowmen', 'mangonels'];
export const MAA_COST: Record<MaaType, number> = {
  jinetes: 90, spearmen: 70, crossbowmen: 80, mangonels: 120,
};
export const MAA_SIZE = 400;

/** Rock-paper-scissors counter multiplier of attacker type vs defender type. */
export function counterMultiplier(attacker: MaaType, defender: MaaType): number {
  const counters: Record<MaaType, MaaType> = {
    jinetes: 'crossbowmen', // light cavalry rides down archers
    spearmen: 'jinetes', // spear wall stops cavalry
    crossbowmen: 'spearmen', // bolts pierce spear blocks
    mangonels: 'spearmen',
  };
  if (counters[attacker] === defender) return 1.5;
  if (counters[defender] === attacker) return 0.67;
  return 1;
}

/** Terrain multiplier per regiment type. */
export function terrainMultiplier(type: MaaType, terrain: string): number {
  switch (type) {
    case 'jinetes': return terrain === 'plains' || terrain === 'steppe' ? 1.4 : terrain === 'mountains' ? 0.6 : 1;
    case 'spearmen': return terrain === 'mountains' || terrain === 'river' ? 1.4 : 1;
    case 'crossbowmen': return terrain === 'hills' || terrain === 'mountains' ? 1.35 : 1;
    case 'mangonels': return 1;
  }
}

export type MaaComposition = Record<MaaType, number>;
export const emptyMaa = (): MaaComposition => ({
  jinetes: 0, spearmen: 0, crossbowmen: 0, mangonels: 0,
});

/** Effective strength of a composition vs an enemy composition on terrain. */
export function maaEffectiveness(
  own: MaaComposition, enemy: MaaComposition, terrain: string,
): number {
  const enemyTotal = MAA_TYPES.reduce((sum, t) => sum + enemy[t], 0) || 1;
  let total = 0;
  for (const type of MAA_TYPES) {
    if (!own[type]) continue;
    let counter = 0;
    for (const foe of MAA_TYPES) {
      counter += (enemy[foe] / enemyTotal) * counterMultiplier(type, foe);
    }
    total += own[type] * terrainMultiplier(type, terrain) * (counter || 1);
  }
  return total;
}

export interface ChampionOutcome {
  characterId: string; outcome: 'unharmed' | 'wounded' | 'slain' | 'captured';
}
export interface BattleReport {
  tick: number; provinceId: string;
  attackerFaction: string; defenderFaction: string;
  attackerStrength: number; defenderStrength: number;
  attackerCasualties: number; defenderCasualties: number;
  attackerWon: boolean; counterEfficiency: number;
  champions: ChampionOutcome[];
}

/** Deterministic battle resolution with champion fate rolls (seeded PRNG). */
export function resolveBattle(
  state: GameState, provinceId: string, attackerFaction: string, defenderFaction: string,
  attackerStrength: number, defenderStrength: number,
  attackerMaa: MaaComposition, defenderMaa: MaaComposition, terrain: string,
): BattleReport {
  const atkEff = maaEffectiveness(attackerMaa, defenderMaa, terrain);
  const defEff = maaEffectiveness(defenderMaa, attackerMaa, terrain);
  const counterEfficiency = atkEff + defEff > 0 ? atkEff / (atkEff + defEff) : 0.5;
  const atkPower = attackerStrength * (0.8 + counterEfficiency * 0.6) * (0.9 + nextRandom(state) * 0.2);
  const defPower = defenderStrength * (1.1 - counterEfficiency * 0.4) * (0.9 + nextRandom(state) * 0.2);
  const attackerWon = atkPower > defPower;
  const loserCasualtyRate = 0.28 + nextRandom(state) * 0.18;
  const winnerCasualtyRate = 0.08 + nextRandom(state) * 0.1;
  const champions: ChampionOutcome[] = [];
  const championIds = Object.values(state.characters)
    .filter((c) => c.alive && (c.factionId === attackerFaction || c.factionId === defenderFaction) &&
      (c.role === 'commander' || c.martial >= 7))
    .sort((a, b) => a.id.localeCompare(b.id))
    .slice(0, 8);
  for (const champion of championIds) {
    const roll = nextRandom(state);
    const onLosingSide = (champion.factionId === attackerFaction) !== attackerWon;
    let outcome: ChampionOutcome['outcome'] = 'unharmed';
    if (onLosingSide && roll < 0.12) outcome = 'slain';
    else if (onLosingSide && roll < 0.3) outcome = 'captured';
    else if (roll < 0.18) outcome = 'wounded';
    champions.push({ characterId: champion.id, outcome });
    if (outcome === 'slain') champion.alive = false;
    if (outcome === 'captured') {
      state.prisoners.push({
        characterId: champion.id,
        captorFaction: champion.factionId === attackerFaction ? defenderFaction : attackerFaction,
        sinceTick: state.tick,
      });
    }
  }
  return {
    tick: state.tick, provinceId, attackerFaction, defenderFaction,
    attackerStrength, defenderStrength,
    attackerCasualties: Math.round(attackerStrength * (attackerWon ? winnerCasualtyRate : loserCasualtyRate)),
    defenderCasualties: Math.round(defenderStrength * (attackerWon ? loserCasualtyRate : winnerCasualtyRate)),
    attackerWon, counterEfficiency: Math.round(counterEfficiency * 100) / 100, champions,
  };
}
