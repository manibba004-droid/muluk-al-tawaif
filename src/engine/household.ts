/** Royal household: up to 4 equal wives, uncapped jawari/umm walad. */
import type { GameState, Household } from './types';
import { getOpinion } from './opinion';
import { addTyranny } from './tyranny';
import { setRelationship } from './relationships';
import { nextRandom } from './rng';
import { ageOf } from './diplomacy';

export const MAX_WIVES = 4;

export function householdOf(s: GameState, rulerId: string): Household {
  s.households ??= {};
  const household = s.households[rulerId] ??=
    { wifeIds: [], concubineIds: [], ummWaladIds: [] };
  // Sync existing marriages into equal wife list (backwards compatible).
  const ruler = s.characters[rulerId];
  if (ruler) {
    for (const spouseId of ruler.spouseIds) {
      const spouse = s.characters[spouseId];
      if (spouse?.gender === 'F' && !household.wifeIds.includes(spouseId) &&
          household.wifeIds.length < MAX_WIVES) {
        household.wifeIds.push(spouseId);
      }
    }
  }
  household.wifeIds = household.wifeIds.filter((id) => s.characters[id]?.alive);
  household.concubineIds = household.concubineIds
    .filter((id) => s.characters[id]?.alive);
  household.ummWaladIds = household.ummWaladIds
    .filter((id) => household.concubineIds.includes(id));
  return household;
}

export const isHouseholdMember = (s: GameState, characterId: string): boolean =>
  Object.values(s.households ?? {}).some((h) =>
    h.wifeIds.includes(characterId) || h.concubineIds.includes(characterId));

/** Hard rule: wives/concubines/female household never hold state office. */
export function eligibleForOffice(s: GameState, characterId: string): boolean {
  const character = s.characters[characterId];
  if (!character?.alive) return false;
  if (isHouseholdMember(s, characterId)) return false;
  if (character.gender === 'F') return false;
  return true;
}

export function takeConcubine(
  s: GameState, rulerId: string, characterId: string,
  log: (key: string, params: Record<string, string | number>) => void,
): boolean {
  const character = s.characters[characterId];
  if (!character?.alive || character.gender !== 'F' || ageOf(s, characterId) < 16) {
    return false;
  }
  const household = householdOf(s, rulerId);
  if (household.wifeIds.includes(characterId) ||
      household.concubineIds.includes(characterId)) return false;
  household.concubineIds.push(characterId);
  character.factionId = s.characters[rulerId]?.factionId ?? character.factionId;
  log('ev.concubineTaken', { a: character.name.en });
  return true;
}

export function dismissConcubine(
  s: GameState, rulerId: string, characterId: string,
): { ok: boolean; tyranny: number } {
  const household = householdOf(s, rulerId);
  if (!household.concubineIds.includes(characterId)) return { ok: false, tyranny: 0 };
  const protectedUmm = household.ummWaladIds.includes(characterId);
  const tyranny = protectedUmm ? 15 : 0;
  if (tyranny) addTyranny(s, tyranny);
  household.concubineIds = household.concubineIds.filter((id) => id !== characterId);
  household.ummWaladIds = household.ummWaladIds.filter((id) => id !== characterId);
  return { ok: true, tyranny };
}

export function manumitAndMarry(
  s: GameState, rulerId: string, characterId: string,
  log: (key: string, params: Record<string, string | number>) => void,
): boolean {
  const household = householdOf(s, rulerId);
  if (household.wifeIds.length >= MAX_WIVES) return false;
  if (!household.concubineIds.includes(characterId)) return false;
  household.concubineIds = household.concubineIds.filter((id) => id !== characterId);
  household.ummWaladIds = household.ummWaladIds.filter((id) => id !== characterId);
  household.wifeIds.push(characterId);
  const ruler = s.characters[rulerId]!;
  const wife = s.characters[characterId]!;
  ruler.spouseIds = [...new Set([...ruler.spouseIds, characterId])];
  wife.spouseIds = [...new Set([...wife.spouseIds, rulerId])];
  s.opinionModifiers.push({
    observerId: characterId, targetId: rulerId, key: 'opinion.manumitted',
    value: 40, sinceTick: s.tick, untilTick: s.tick + 240,
  });
  log('ev.manumitted', { a: wife.name.en });
  return true;
}

export function divorceWife(
  s: GameState, rulerId: string, characterId: string,
  log: (key: string, params: Record<string, string | number>) => void,
): boolean {
  const household = householdOf(s, rulerId);
  if (!household.wifeIds.includes(characterId)) return false;
  household.wifeIds = household.wifeIds.filter((id) => id !== characterId);
  const ruler = s.characters[rulerId]!;
  const wife = s.characters[characterId]!;
  ruler.spouseIds = ruler.spouseIds.filter((id) => id !== characterId);
  wife.spouseIds = wife.spouseIds.filter((id) => id !== rulerId);
  setRelationship(s, rulerId, characterId, 'rival');
  log('ev.divorced', { a: wife.name.en });
  return true;
}

/** Childbirth: concubine mother becomes umm walad automatically. */
export function registerBirth(
  s: GameState, rulerId: string, motherId: string,
): void {
  const household = householdOf(s, rulerId);
  if (household.concubineIds.includes(motherId) &&
      !household.ummWaladIds.includes(motherId)) {
    household.ummWaladIds.push(motherId);
  }
}

export function householdStipend(s: GameState, factionId: string): number {
  const ruler = Object.values(s.characters).find(
    (c) => c.alive && c.factionId === factionId && c.role === 'ruler');
  if (!ruler) return 0;
  const household = householdOf(s, ruler.id);
  return household.wifeIds.length * 1.0 +
    Math.max(0, household.concubineIds.length - 2) * 0.6;
}

/** Diminishing fertility multiplier by living children count. */
export function fertilityMultiplier(s: GameState, rulerId: string): number {
  const children = Object.values(s.characters).filter(
    (c) => c.alive && (c.fatherId === rulerId || c.motherId === rulerId)).length;
  if (children <= 4) return 1;
  if (children <= 6) return 0.5;
  if (children <= 8) return 0.15;
  return 0.02;
}

export function householdTick(
  s: GameState,
  log: (key: string, params: Record<string, string | number>) => void,
): void {
  const ruler = Object.values(s.characters).find(
    (c) => c.alive && c.factionId === s.playerFaction && c.role === 'ruler');
  if (!ruler) return;
  const household = householdOf(s, ruler.id);
  // Equitable harmony: gentle stress relief with 2+ wives.
  if (household.wifeIds.length >= 2) {
    s.stress = Math.max(0, s.stress - 0.5);
  }
  // Rate-limited dilemmas.
  if (s.pendingHousehold || s.tick % 18 !== 9) return;
  const devoted = [...household.wifeIds, ...household.ummWaladIds]
    .find((id) => getOpinion(s, id, ruler.id) >= 55);
  const plotActive = (s.aiPlots ?? []).length > 0 ||
    s.schemes.some((scheme) => scheme.type === 'assassinate');
  if (devoted && plotActive) {
    s.pendingHousehold = { kind: 'whisper', characterId: devoted };
  } else if (household.wifeIds.length >= 2 && nextRandom(s) < 0.5) {
    s.pendingHousehold = { kind: 'equity', characterId: household.wifeIds[1]! };
  } else if (household.ummWaladIds.length && nextRandom(s) < 0.4) {
    s.pendingHousehold = { kind: 'plea', characterId: household.ummWaladIds[0]! };
  }
  void log;
}

export function householdChoice(
  s: GameState, choice: 0 | 1,
  log: (key: string, params: Record<string, string | number>) => void,
): void {
  const pending = s.pendingHousehold;
  s.pendingHousehold = null;
  if (!pending) return;
  const ruler = Object.values(s.characters).find(
    (c) => c.alive && c.factionId === s.playerFaction && c.role === 'ruler');
  if (!ruler) return;
  if (choice === 0) {
    s.factions[s.playerFaction]!.treasury -= 40;
    s.opinionModifiers.push({
      observerId: pending.characterId, targetId: ruler.id,
      key: 'opinion.householdKindness', value: 15,
      sinceTick: s.tick, untilTick: s.tick + 120,
    });
    log('ev.householdHarmony', {});
  } else {
    s.opinionModifiers.push({
      observerId: pending.characterId, targetId: ruler.id,
      key: 'opinion.householdNeglect', value: -15,
      sinceTick: s.tick, untilTick: s.tick + 120,
    });
    if (pending.kind === 'equity') {
      const household = householdOf(s, ruler.id);
      if (household.wifeIds.length >= 2) {
        setRelationship(s, household.wifeIds[0]!, household.wifeIds[1]!, 'rival');
      }
    }
    log('ev.householdDiscord', {});
  }
}
