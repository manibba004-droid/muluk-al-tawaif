/** Multi-tier feudal hierarchy: ranks, tree, stances, contracts, authority. */
import type { GameState, VassalRecord } from './types';
import { eligibleForOffice } from './household';
import { ageOf } from './diplomacy';
import { ckTraitsOf } from './traits';
import { skillOf } from './skills';

export function vassalRecord(s: GameState, factionId: string): VassalRecord {
  s.vassals ??= {};
  s.vassals[factionId] ??= {
    liegeId: null, rank: 3, tributeRate: 0.2, levyRate: 0.2,
    rights: [], libertyDesire: 0,
  };
  return s.vassals[factionId]!;
}

export function wouldCreateVassalCycle(
  s: GameState, vassalId: string, liegeId: string,
): boolean {
  let current: string | null = liegeId;
  const seen = new Set<string>();
  while (current) {
    if (current === vassalId || seen.has(current)) return true;
    seen.add(current);
    current = s.vassals?.[current]?.liegeId ?? null;
  }
  return false;
}

export function setLiege(
  s: GameState, vassalId: string, liegeId: string | null,
): boolean {
  if (liegeId) {
    if (wouldCreateVassalCycle(s, vassalId, liegeId)) return false;
    if (vassalRecord(s, liegeId).rank <= vassalRecord(s, vassalId).rank) {
      return false;
    }
  }
  vassalRecord(s, vassalId).liegeId = liegeId;
  return true;
}

export function getTopLiege(s: GameState, factionId: string): string {
  let current = factionId;
  const seen = new Set<string>();
  while (s.vassals?.[current]?.liegeId && !seen.has(current)) {
    seen.add(current);
    current = s.vassals[current]!.liegeId!;
  }
  return current;
}

export const getDirectVassals = (s: GameState, factionId: string): string[] =>
  Object.entries(s.vassals ?? {})
    .filter(([, record]) => record.liegeId === factionId)
    .map(([id]) => id);

export function getAllSubVassals(s: GameState, factionId: string): string[] {
  const result: string[] = [];
  const queue = getDirectVassals(s, factionId);
  while (queue.length) {
    const next = queue.shift()!;
    if (result.includes(next)) continue;
    result.push(next);
    queue.push(...getDirectVassals(s, next));
  }
  return result;
}

export function getVassalChain(s: GameState, factionId: string): string[] {
  const chain: string[] = [];
  let current = s.vassals?.[factionId]?.liegeId ?? null;
  while (current && !chain.includes(current)) {
    chain.push(current);
    current = s.vassals?.[current]?.liegeId ?? null;
  }
  return chain;
}

export function getTotalRealmHoldings(s: GameState, factionId: string): number {
  const realm = new Set([factionId, ...getAllSubVassals(s, factionId)]);
  return Object.values(s.holdings ?? {})
    .filter((holding) => realm.has(holding.ownerId)).length;
}

export const directVassalCap = (s: GameState, factionId: string): number => {
  const ruler = Object.values(s.characters).find(
    (c) => c.alive && c.factionId === factionId && c.role === 'ruler');
  const bonus = ruler
    ? Math.floor((skillOf(s, ruler.id, 'diplomacy') +
        skillOf(s, ruler.id, 'stewardship')) / 6) : 0;
  return 6 + vassalRecord(s, factionId).rank + bonus;
};

export type VassalStance =
  | 'glory_hound' | 'courtly' | 'parochial' | 'zealot' | 'frontier';

export function vassalStance(s: GameState, factionId: string): VassalStance {
  const ruler = Object.values(s.characters).find(
    (c) => c.alive && c.factionId === factionId && c.role === 'ruler');
  if (!ruler) return 'parochial';
  const traits = ckTraitsOf(s, ruler.id);
  if (traits.includes('zealous') || ruler.traits.includes('pious')) return 'zealot';
  if (traits.includes('brave') || traits.includes('ambitious')) return 'glory_hound';
  if (traits.includes('gregarious')) return 'courtly';
  if (skillOf(s, ruler.id, 'prowess') >= 9) return 'frontier';
  return 'parochial';
}

/** Grant a holding: spawns Tier 1 sub-vassal faction for unlanded male. */
export function grantHolding(
  s: GameState, holdingId: string, characterId: string,
  log: (key: string, params: Record<string, string | number>) => void,
): string | null {
  const holding = s.holdings?.[holdingId];
  const character = s.characters[characterId];
  if (!holding || !character?.alive || ageOf(s, characterId) < 16) return null;
  if (!eligibleForOffice(s, characterId)) return null;
  if (holding.ownerId !== s.playerFaction) return null;
  const newFactionId = `vassal-${characterId}`;
  if (!s.factions[newFactionId]) {
    s.factions[newFactionId] = {
      id: newFactionId, treasury: 150, prestige: 20, taxRate: 1,
      court: { nobles: 55, berbers: 55, saqaliba: 55, ulema: 55 },
      warExhaustion: 0, alive: true, guard: 0,
    };
    character.factionId = newFactionId;
    character.role = 'ruler';
  }
  holding.ownerId = newFactionId;
  const record = vassalRecord(s, newFactionId);
  record.rank = 1;
  record.liegeId = s.playerFaction;
  s.opinionModifiers.push({
    observerId: characterId,
    targetId: Object.values(s.characters).find(
      (c) => c.alive && c.factionId === s.playerFaction && c.role === 'ruler')?.id ?? '',
    key: 'opinion.grantedLand', value: 40,
    sinceTick: s.tick, untilTick: s.tick + 240,
  });
  log('ev.grantHolding', { a: character.name.en });
  return newFactionId;
}

export function transferVassal(
  s: GameState, vassalId: string, toLiegeId: string,
): boolean {
  const record = vassalRecord(s, vassalId);
  if (record.liegeId !== s.playerFaction) return false;
  if (vassalRecord(s, toLiegeId).liegeId !== s.playerFaction) return false;
  if (vassalRecord(s, toLiegeId).rank <= record.rank) {
    vassalRecord(s, toLiegeId).rank =
      Math.min(3, record.rank + 1) as VassalRecord['rank'];
  }
  return setLiege(s, vassalId, toLiegeId);
}

export function retractVassal(s: GameState, vassalId: string): boolean {
  const record = vassalRecord(s, vassalId);
  if (!record.liegeId || record.liegeId === s.playerFaction) return false;
  if (getTopLiege(s, vassalId) !== s.playerFaction) return false;
  record.libertyDesire += 15;
  return setLiege(s, vassalId, s.playerFaction);
}

export function modifyContract(
  s: GameState, vassalId: string, tributeRate: 0.1 | 0.2 | 0.3,
): boolean {
  const record = vassalRecord(s, vassalId);
  if (record.liegeId !== s.playerFaction) return false;
  if (tributeRate > record.tributeRate) record.libertyDesire += 10;
  else record.libertyDesire = Math.max(0, record.libertyDesire - 10);
  record.tributeRate = tributeRate;
  return true;
}

export const realmAuthority = (s: GameState, factionId: string): number =>
  s.realmAuthority?.[factionId] ?? 2;

export function internalWarAllowed(
  s: GameState, attackerId: string,
): boolean {
  const liege = s.vassals?.[attackerId]?.liegeId;
  if (!liege) return true;
  if (vassalRecord(s, attackerId).rights.includes('war_declaration')) return true;
  return realmAuthority(s, getTopLiege(s, attackerId)) <= 2;
}

/** Bottom-up tribute received by a faction from direct vassals. */
export function vassalTributeReceived(
  s: GameState, factionId: string,
  grossOf: (factionId: string) => number,
): number {
  const authorityBonus = realmAuthority(s, getTopLiege(s, factionId)) >= 4
    ? 1.2 : realmAuthority(s, getTopLiege(s, factionId)) === 3 ? 1.1 : 1;
  return getDirectVassals(s, factionId).reduce((sum, vassalId) => {
    const record = vassalRecord(s, vassalId);
    const gross = grossOf(vassalId) +
      vassalTributeReceived(s, vassalId, grossOf);
    return sum + gross * record.tributeRate * authorityBonus;
  }, 0);
}

export function seedVassalRanks(s: GameState): void {
  for (const factionId of Object.keys(s.factions)) {
    const provinces = Object.values(s.provinces)
      .filter((p) => p.owner === factionId).length;
    const record = vassalRecord(s, factionId);
    record.rank = provinces >= 8 ? 4 : provinces >= 3 ? 3 : provinces >= 1 ? 2 : 1;
  }
  // Player rank at least 3 so Tier 1/2 vassals can nest beneath.
  const player = vassalRecord(s, s.playerFaction);
  if (player.rank < 3) player.rank = 3;
}
