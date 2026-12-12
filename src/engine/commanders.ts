/** Commanders, commander traits, Fursan knights, recruitment. */
import type { GameState } from './types';
import { skillOf } from './skills';
import { eligibleForOffice } from './household';
import { ageOf } from './diplomacy';
import { spawnCharacter } from './population';
import { nextRandom } from './rng';

export const COMMANDER_TRAITS = [
  'siege_engineer', 'mountain_warrior', 'cavalry_raider', 'organizer',
  'unyielding_defender', 'aggressive_attacker', 'desert_frontier',
  'inspiring_leader',
];

export function assignCommander(
  s: GameState, armyId: number, characterId: string,
): boolean {
  const army = s.armies.find((a) => a.id === armyId);
  const character = s.characters[characterId];
  if (!army || !character?.alive || ageOf(s, characterId) < 16) return false;
  if (!eligibleForOffice(s, characterId)) return false;
  army.commanderId = characterId;
  character.assignedArmyId = armyId;
  return true;
}

export function knightCap(s: GameState, factionId: string): number {
  const provinces = Object.values(s.provinces)
    .filter((p) => p.owner === factionId).length;
  return Math.min(12, 4 + Math.floor(provinces / 2));
}

export function eligibleKnights(s: GameState, factionId: string) {
  return Object.values(s.characters)
    .filter((c) => c.alive && c.factionId === factionId &&
      ageOf(s, c.id) >= 16 && eligibleForOffice(s, c.id) &&
      (s.knightFlags?.[c.id] ?? 'allow') !== 'forbid')
    .sort((a, b) => {
      const forced = (id: string) => (s.knightFlags?.[id] === 'force' ? 100 : 0);
      return (forced(b.id) + skillOf(s, b.id, 'prowess')) -
        (forced(a.id) + skillOf(s, a.id, 'prowess'));
    });
}

export const activeKnights = (s: GameState, factionId: string) =>
  eligibleKnights(s, factionId).slice(0, knightCap(s, factionId));

export function recruitCandidates(
  s: GameState, kind: 'champions' | 'learned',
  log: (key: string, params: Record<string, string | number>) => void,
): boolean {
  const faction = s.factions[s.playerFaction]!;
  const cost = kind === 'champions' ? 120 : 100;
  s.recruitCooldowns ??= {};
  if (s.tick - (s.recruitCooldowns[kind] ?? -999) < 24) return false;
  if (faction.treasury < cost) return false;
  faction.treasury -= cost;
  s.recruitCooldowns[kind] = s.tick;
  const count = 2 + (nextRandom(s) < 0.5 ? 1 : 0);
  for (let i = 0; i < count; i++) {
    const candidate = spawnCharacter(s, s.playerFaction, 24 + i * 6, {
      gender: 'M',
      role: kind === 'champions' ? 'commander' : 'scholar',
      martial: kind === 'champions' ? 8 : 4,
      statecraft: kind === 'learned' ? 8 : 4,
      learning: kind === 'learned' ? 8 : 4,
    });
    candidate.ckTraits = [
      ...(candidate.ckTraits ?? []),
      kind === 'champions'
        ? COMMANDER_TRAITS[Math.floor(nextRandom(s) * COMMANDER_TRAITS.length)]!
        : 'diligent',
    ];
  }
  log(kind === 'champions' ? 'ev.summonChampions' : 'ev.inviteLearned',
    { a: String(count) });
  return true;
}
