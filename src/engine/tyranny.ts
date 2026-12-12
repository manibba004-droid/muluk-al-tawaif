/** Tyranny 0..100, decaying; just cause avoids accrual. */
import type { GameState } from './types';

export const hasJustCause = (s: GameState, characterId: string): boolean =>
  (s.justCause ?? []).includes(characterId) ||
  (s.secrets ?? []).some((secret) =>
    secret.ownerId === characterId && secret.exposed &&
    (secret.type === 'murderer' || secret.type === 'attempted_murder' ||
     secret.type === 'clandestine_parias'));

export function addTyranny(s: GameState, amount: number): void {
  s.tyranny = Math.max(0, Math.min(100, (s.tyranny ?? 0) + amount));
}

export function tyrannyTick(s: GameState): void {
  s.tyranny = Math.max(0, (s.tyranny ?? 0) - 1);
}

/** Imprison with/without just cause; returns tyranny gained. */
export function imprisonCharacter(
  s: GameState, characterId: string,
  log: (key: string, params: Record<string, string | number>) => void,
): number {
  const character = s.characters[characterId];
  if (!character?.alive) return 0;
  if (s.prisoners.some((p) => p.characterId === characterId)) return 0;
  s.prisoners.push({
    characterId, captorFaction: s.playerFaction, sinceTick: s.tick,
  });
  const just = hasJustCause(s, characterId);
  const gained = just ? 0 : 20;
  if (gained) {
    addTyranny(s, gained);
    const rulerTraits = s.dynasties[s.playerFaction]?.ruler.traits ?? [];
    if (rulerTraits.includes('just')) s.stress = Math.min(300, s.stress + 15);
  }
  log(just ? 'ev.imprisonedJust' : 'ev.imprisonedTyrannical', { a: character.name.en });
  return gained;
}
