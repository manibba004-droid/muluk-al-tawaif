/** Named personal relationships: friend (nadim), rival, nemesis, dynastic feuds. */
import type { GameState, RelationshipType } from './types';

export const relationshipBetween = (
  s: GameState, a: string, b: string,
): RelationshipType | null =>
  (s.relationships ?? []).find((r) =>
    (r.a === a && r.b === b) || (r.a === b && r.b === a))?.type ?? null;

export function setRelationship(
  s: GameState, a: string, b: string, type: RelationshipType | null,
): void {
  s.relationships = (s.relationships ?? []).filter((r) =>
    !((r.a === a && r.b === b) || (r.a === b && r.b === a)));
  if (type && a !== b) s.relationships.push({ a, b, type, sinceTick: s.tick });
}

export const hasFeud = (s: GameState, dynastyA?: string, dynastyB?: string): boolean =>
  !!dynastyA && !!dynastyB && dynastyA !== dynastyB &&
  (s.feuds ?? []).some((f) =>
    (f.a === dynastyA && f.b === dynastyB) || (f.a === dynastyB && f.b === dynastyA));

export function igniteFeud(s: GameState, dynastyA: string, dynastyB: string, cause: string): void {
  if (!dynastyA || !dynastyB || dynastyA === dynastyB || hasFeud(s, dynastyA, dynastyB)) return;
  s.feuds = [...(s.feuds ?? []), { a: dynastyA, b: dynastyB, sinceTick: s.tick, cause }];
}

/** Friend stress relief + rival/nemesis escalation; called on monthly pulse. */
export function relationshipsTick(s: GameState): void {
  const ruler = Object.values(s.characters).find(
    (c) => c.alive && c.factionId === s.playerFaction && c.role === 'ruler');
  if (!ruler) return;
  const friends = (s.relationships ?? []).filter((r) =>
    r.type === 'friend' && (r.a === ruler.id || r.b === ruler.id) &&
    s.characters[r.a === ruler.id ? r.b : r.a]?.alive);
  if (friends.length) s.stress = Math.max(0, s.stress - 1.5 * Math.min(2, friends.length));
}

/** Friends never join hostile coups/plots against their friend. */
export const blocksHostileAction = (s: GameState, actorId: string, targetId: string): boolean =>
  relationshipBetween(s, actorId, targetId) === 'friend';

/** Defeating a rival/nemesis grants major stress relief. */
export function rivalDefeated(s: GameState, defeatedId: string): void {
  const ruler = Object.values(s.characters).find(
    (c) => c.alive && c.factionId === s.playerFaction && c.role === 'ruler');
  if (!ruler) return;
  const rel = relationshipBetween(s, ruler.id, defeatedId);
  if (rel === 'rival' || rel === 'nemesis') {
    s.stress = Math.max(0, s.stress - 35);
    setRelationship(s, ruler.id, defeatedId, null);
  }
}
