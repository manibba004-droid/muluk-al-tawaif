/** Wandering specialist pool: drift + recruitment. */
import type { GameState, WandererArchetype } from './types';
import { spawnCharacter } from './population';
import { nextRandom, randInt } from './rng';
import { hookOn, spendHook } from './hooks';
import { createSecret } from './secrets';

export const ARCHETYPES: WandererArchetype[] = [
  'agronomist', 'physician', 'poet_jurist', 'steward', 'frontier_captain',
];
export const WANDERER_POOL_TARGET = 15;
export const HIRE_COST = 100;

const SKILLS: Record<WandererArchetype, { martial: number; statecraft: number; learning: number }> = {
  agronomist: { martial: 3, statecraft: 8, learning: 8 },
  physician: { martial: 2, statecraft: 5, learning: 9 },
  poet_jurist: { martial: 3, statecraft: 7, learning: 9 },
  steward: { martial: 4, statecraft: 9, learning: 6 },
  frontier_captain: { martial: 9, statecraft: 5, learning: 4 },
};

export function seedWanderers(s: GameState): void {
  s.wanderers = s.wanderers ?? [];
  const courts = Object.keys(s.factions).filter((id) => s.factions[id]!.alive).sort();
  let index = s.wanderers.length;
  while (s.wanderers.length < WANDERER_POOL_TARGET && courts.length) {
    const archetype = ARCHETYPES[index % ARCHETYPES.length]!;
    const court = courts[randInt(s, 0, courts.length - 1)]!;
    const skills = SKILLS[archetype];
    const character = spawnCharacter(s, court, randInt(s, 28, 52), {
      role: archetype === 'frontier_captain' ? 'commander' : 'scholar',
      martial: skills.martial, statecraft: skills.statecraft,
      learning: skills.learning,
      traits: archetype === 'poet_jurist' ? ['scholarly'] : [],
    });
    if (nextRandom(s) < 0.2) {
      createSecret(s, character.id, 'heterodox_writings');
    }
    s.wanderers.push({
      characterId: character.id, archetype, courtFaction: court, sinceTick: s.tick,
    });
    index += 1;
  }
}

export function wanderersTick(s: GameState): void {
  seedWanderers(s);
  const courts = Object.keys(s.factions)
    .filter((id) => s.factions[id]!.alive)
    .sort((a, b) =>
      ((s.factions[b]!.treasury + s.factions[b]!.prestige * 4) -
       (s.factions[a]!.treasury + s.factions[a]!.prestige * 4)));
  for (const wanderer of s.wanderers ?? []) {
    const character = s.characters[wanderer.characterId];
    if (!character?.alive) continue;
    if (s.tick - wanderer.sinceTick >= 12 + (wanderer.characterId.length % 12)) {
      const destination = courts[randInt(s, 0, Math.min(5, courts.length - 1))]!;
      wanderer.courtFaction = destination;
      wanderer.sinceTick = s.tick;
      character.factionId = destination;
    }
  }
  s.wanderers = (s.wanderers ?? []).filter((w) => s.characters[w.characterId]?.alive);
}

export function hireWanderer(
  s: GameState, characterId: string,
  log: (key: string, params: Record<string, string | number>) => void,
): boolean {
  const wanderer = (s.wanderers ?? []).find((w) => w.characterId === characterId);
  const character = s.characters[characterId];
  const me = s.factions[s.playerFaction]!;
  if (!wanderer || !character?.alive) return false;
  const ruler = Object.values(s.characters).find(
    (c) => c.alive && c.factionId === s.playerFaction && c.role === 'ruler');
  const hooked = ruler ? !!hookOn(s, ruler.id, characterId) : false;
  if (!hooked && me.treasury < HIRE_COST) return false;
  const acceptance = 45 + me.prestige * 0.5 + (hooked ? 60 : 0);
  if (nextRandom(s) * 100 > acceptance) {
    log('ev.wandererRefused', { a: character.name.en });
    return false;
  }
  if (hooked && ruler) spendHook(s, ruler.id, characterId);
  else me.treasury -= HIRE_COST;
  character.factionId = s.playerFaction;
  s.wanderers = (s.wanderers ?? []).filter((w) => w.characterId !== characterId);
  log('ev.wandererHired', { a: character.name.en });
  return true;
}
