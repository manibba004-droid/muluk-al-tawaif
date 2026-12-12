/** Discoverable court secrets + Vizier Find Secrets assignment. */
import type { GameState, Secret, SecretType } from './types';
import { nextRandom } from './rng';
import { setRelationship } from './relationships';

export const GRAVE_SECRETS: SecretType[] = ['murderer', 'clandestine_parias'];
export const isGrave = (type: SecretType): boolean => GRAVE_SECRETS.includes(type);

export function createSecret(
  s: GameState, ownerId: string, type: SecretType, knownBy: string[] = [],
): Secret {
  s.secrets = s.secrets ?? [];
  const existing = s.secrets.find((secret) =>
    secret.ownerId === ownerId && secret.type === type && !secret.exposed);
  if (existing) {
    existing.knownBy = [...new Set([...existing.knownBy, ...knownBy])];
    return existing;
  }
  const secret: Secret = {
    id: `secret-${ownerId}-${type}-${s.tick}`, ownerId, type,
    knownBy: [...new Set(knownBy)], sinceTick: s.tick,
  };
  s.secrets.push(secret);
  return secret;
}

/** Seed sparing secrets on AI courtiers deterministically at campaign start. */
export function seedSecrets(s: GameState): void {
  if ((s.secrets ?? []).length) return;
  const types: SecretType[] = [
    'diwan_embezzlement', 'heterodox_writings', 'forged_lineage', 'clandestine_parias',
  ];
  const courtiers = Object.values(s.characters)
    .filter((c) => c.alive && c.factionId !== s.playerFaction)
    .sort((a, b) => a.id.localeCompare(b.id));
  // Hash-based seeding: does not perturb the simulation PRNG stream.
  let seeded = 0;
  for (const courtier of courtiers) {
    if (seeded >= 8) break;
    let hash = 0;
    for (const ch of courtier.id) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
    if (hash % 8 === 0) {
      createSecret(s, courtier.id, types[seeded % types.length]!);
      seeded += 1;
    }
  }
}

export function secretsTick(
  s: GameState,
  log: (key: string, params: Record<string, string | number>) => void,
): void {
  seedSecrets(s);
  const targetFaction = s.findSecretsTarget;
  if (!targetFaction) return;
  const ruler = Object.values(s.characters).find(
    (c) => c.alive && c.factionId === s.playerFaction && c.role === 'ruler');
  if (!ruler) return;
  const vizier = Object.values(s.characters).find((c) =>
    c.alive && c.factionId === s.playerFaction && c.courtOffice === 'vizier');
  const skill = vizier?.statecraft ?? 4;
  const undiscovered = (s.secrets ?? []).filter((secret) =>
    !secret.exposed && !secret.knownBy.includes(ruler.id) &&
    s.characters[secret.ownerId]?.alive &&
    s.characters[secret.ownerId]?.factionId === targetFaction);
  for (const secret of undiscovered) {
    const loyalty = s.characters[secret.ownerId]?.loyalty ?? 50;
    const chance = 0.05 + skill * 0.02 + Math.max(0, (60 - loyalty)) * 0.002;
    if (nextRandom(s) < chance) {
      secret.knownBy.push(ruler.id);
      if (!s.pendingSecretDiscovery) {
        s.pendingSecretDiscovery = { secretId: secret.id };
      }
      log('ev.secretDiscovered', {
        a: s.characters[secret.ownerId]?.name.en ?? '',
      });
      return;
    }
  }
}

export function exposeSecret(
  s: GameState, secretId: string,
  log: (key: string, params: Record<string, string | number>) => void,
): boolean {
  const secret = (s.secrets ?? []).find((entry) => entry.id === secretId);
  if (!secret || secret.exposed) return false;
  secret.exposed = true;
  const owner = s.characters[secret.ownerId];
  if (owner) {
    owner.loyalty = Math.max(0, owner.loyalty - 25);
    const dynasty = s.dynasties[owner.factionId];
    if (dynasty && owner.role === 'ruler') {
      dynasty.ruler.legitimacy = Math.max(0, dynasty.ruler.legitimacy -
        (isGrave(secret.type) ? 15 : 8));
    }
    if (owner.factionId === s.playerFaction) {
      s.justCause = [...new Set([...(s.justCause ?? []), owner.id])];
    }
    const ruler = Object.values(s.characters).find(
      (c) => c.alive && c.factionId === s.playerFaction && c.role === 'ruler');
    if (ruler && owner.id !== ruler.id) setRelationship(s, ruler.id, owner.id, 'rival');
  }
  s.opinionModifiers.push({
    observerId: secret.ownerId,
    targetId: Object.values(s.characters).find(
      (c) => c.alive && c.factionId === s.playerFaction && c.role === 'ruler')?.id ?? secret.ownerId,
    key: 'opinion.exposed', value: -40, sinceTick: s.tick, untilTick: s.tick + 120,
  });
  log('ev.secretExposed', { a: owner?.name.en ?? '' });
  return true;
}
