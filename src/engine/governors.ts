/** Provincial governors (walis): remittance, embezzlement, dismissal. */
import type { GameState } from './types';
import { FACTION_BY_ID } from './data/factions';
import { getOpinion } from './opinion';
import { getIntimidationState } from './dread';
import { strongHookBlocks } from './hooks';
import { createSecret } from './secrets';
import { addTyranny, hasJustCause } from './tyranny';
import { setRelationship } from './relationships';
import { nextRandom } from './rng';
import { ageOf } from './diplomacy';
import { eligibleForOffice } from './household';

export const governorOf = (s: GameState, provinceId: string): string | undefined =>
  s.governors?.[provinceId];

export function remittanceEfficiency(s: GameState, provinceId: string): number {
  const province = s.provinces[provinceId];
  if (!province) return 1;
  const capital = FACTION_BY_ID.get(province.owner)?.capital;
  if (provinceId === capital) return 1;
  const governorId = governorOf(s, provinceId);
  const governor = governorId ? s.characters[governorId] : undefined;
  if (!governor?.alive) return 0.82;
  const ruler = Object.values(s.characters).find(
    (c) => c.alive && c.factionId === province.owner && c.role === 'ruler');
  const opinion = ruler ? getOpinion(s, governor.id, ruler.id) : 0;
  const efficiency = 0.85 + governor.statecraft * 0.03 + opinion * 0.0015;
  return Math.max(0.75, Math.min(1.25, efficiency));
}

export function appointGovernor(
  s: GameState, provinceId: string, characterId: string,
): boolean {
  const province = s.provinces[provinceId];
  const character = s.characters[characterId];
  if (!province || !character?.alive) return false;
  if (FACTION_BY_ID.get(province.owner)?.capital === provinceId) return false;
  if (character.factionId !== province.owner || ageOf(s, characterId) < 16) return false;
  if (!eligibleForOffice(s, characterId)) return false;
  s.governors = s.governors ?? {};
  for (const [pid, gid] of Object.entries(s.governors)) {
    if (gid === characterId) delete s.governors[pid];
  }
  s.governors[provinceId] = characterId;
  character.locationProvinceId = provinceId;
  return true;
}

export function dismissGovernor(
  s: GameState, provinceId: string,
  log: (key: string, params: Record<string, string | number>) => void,
): number {
  const governorId = governorOf(s, provinceId);
  if (!governorId) return 0;
  delete s.governors![provinceId];
  const just = hasJustCause(s, governorId);
  const gained = just ? 0 : 12;
  if (gained) {
    addTyranny(s, gained);
    const ruler = Object.values(s.characters).find(
      (c) => c.alive && c.factionId === s.playerFaction && c.role === 'ruler');
    if (ruler) setRelationship(s, ruler.id, governorId, 'rival');
  }
  log(just ? 'ev.governorDismissedJust' : 'ev.governorDismissed',
    { a: s.characters[governorId]?.name.en ?? '' });
  return gained;
}

export function governorsTick(
  s: GameState,
  log: (key: string, params: Record<string, string | number>) => void,
): void {
  s.governors = s.governors ?? {};
  // AI assignment + disloyal skimming.
  for (const province of Object.values(s.provinces)) {
    const owner = province.owner;
    if (!s.factions[owner]?.alive) continue;
    if (FACTION_BY_ID.get(owner)?.capital === province.id) continue;
    const governorId = s.governors[province.id];
    const governor = governorId ? s.characters[governorId] : undefined;
    if (governor && (!governor.alive || governor.factionId !== owner)) {
      delete s.governors[province.id];
      continue;
    }
    if (!governor && owner !== s.playerFaction) {
      const assigned = new Set(Object.values(s.governors));
      const candidate = Object.values(s.characters)
        .filter((c) => c.alive && c.factionId === owner && c.role !== 'ruler' && eligibleForOffice(s, c.id) &&
          ageOf(s, c.id) >= 16 && !assigned.has(c.id))
        .sort((a, b) => (b.statecraft + b.loyalty / 10) -
          (a.statecraft + a.loyalty / 10))[0];
      if (candidate) appointGovernor(s, province.id, candidate.id);
      continue;
    }
    if (governor) {
      const ruler = Object.values(s.characters).find(
        (c) => c.alive && c.factionId === owner && c.role === 'ruler');
      if (!ruler) continue;
      const opinion = getOpinion(s, governor.id, ruler.id);
      const deterred = getIntimidationState(s, governor.id, ruler.id) === 'terrified' ||
        strongHookBlocks(s, governor.id, ruler.id);
      if (opinion <= -25 && !deterred && nextRandom(s) < 0.08) {
        createSecret(s, governor.id, 'diwan_embezzlement');
        const skim = Math.round(10 + governor.statecraft * 2);
        s.factions[owner]!.treasury -= skim;
        log('ev.governorSkims', { a: governor.name.en });
      }
    }
  }
}
