/** Fertility, intimacy, lovers, seduce/romance. */
import type { GameState } from './types';
import { ageOf } from './diplomacy';
import { ckTraitsOf } from './traits';
import { fertilityMultiplier, householdOf } from './household';
import { nextRandom } from './rng';
import { createSecret } from './secrets';
import { skillOf } from './skills';

export function computeFertility(s: GameState, characterId: string): number {
  const character = s.characters[characterId];
  if (!character?.alive) return 0;
  const age = ageOf(s, characterId);
  const traits = ckTraitsOf(s, characterId);
  let base: number;
  if (character.gender === 'F') {
    const maxAge = traits.includes('fecund') ? 50 : 45;
    if (age < 16 || age >= maxAge) return 0;
    base = age <= 29 ? 0.5 : 0.5 * (1 - (age - 29) / (maxAge - 29));
  } else {
    if (age < 16) return 0;
    base = age <= 50 ? 0.5 : Math.max(0.05, 0.5 - (age - 50) * 0.015);
  }
  let mult = 1;
  if (traits.includes('lustful')) mult *= 1.25;
  if (traits.includes('chaste')) mult *= 0.75;
  if (traits.includes('fecund')) mult *= 1.5;
  if (traits.includes('infertile')) mult *= 0.5;
  if (traits.includes('hale')) mult *= 1.1;
  if (traits.includes('robust')) mult *= 1.15;
  if (traits.includes('comely')) mult *= 1.1;
  if (traits.includes('handsome_beautiful')) mult *= 1.2;
  if (traits.includes('ill') || traits.includes('infirm')) mult *= 0.6;
  if ((s.lovers ?? []).some((l) =>
    (l.a === characterId || l.b === characterId) && l.soulmate)) mult *= 1.2;
  return Math.max(0, Math.min(1.2, base * mult));
}

export function conceive(
  s: GameState, fatherId: string, motherId: string, disputed = false,
): boolean {
  if ((s.pregnancies ?? []).some((p) => p.motherId === motherId)) return false;
  const combined = (computeFertility(s, fatherId) + computeFertility(s, motherId)) / 2;
  const chance = combined * fertilityMultiplier(s, fatherId) * 0.9;
  if (nextRandom(s) >= chance) return false;
  s.pregnancies ??= [];
  s.pregnancies.push({
    id: `preg-${s.totalDays}-${motherId}`,
    motherId, biologicalFatherId: fatherId,
    presumedFatherId: s.characters[motherId]?.spouseIds[0] ?? fatherId,
    conceivedDay: s.totalDays, dueDay: s.totalDays + 270,
    revealed: false, disputedHeritage: disputed,
  });
  return true;
}

export function visitChambers(
  s: GameState, rulerId: string, partnerId: string,
  log: (key: string, params: Record<string, string | number>) => void,
): boolean {
  const partner = s.characters[partnerId];
  if (!partner?.alive || ageOf(s, partnerId) < 16) return false;
  if ((s.pregnancies ?? []).some((p) => p.motherId === partnerId)) return false;
  s.visitCooldowns ??= {};
  if (s.totalDays - (s.visitCooldowns[partnerId] ?? -9999) < 60) return false;
  s.visitCooldowns[partnerId] = s.totalDays;
  const lover = (s.lovers ?? []).some((l) =>
    (l.a === rulerId && l.b === partnerId) || (l.b === rulerId && l.a === partnerId));
  const lustful = ckTraitsOf(s, rulerId).includes('lustful');
  s.stress = Math.max(0, s.stress - (lover || lustful ? 16 : 8));
  s.opinionModifiers.push({
    observerId: partnerId, targetId: rulerId, key: 'opinion.intimacy',
    value: 8, sinceTick: s.tick, untilTick: s.tick + 60,
  });
  const conceived = conceive(s, rulerId, partnerId);
  log(conceived ? 'ev.visitConceived' : 'ev.visitChambers', { a: partner.name.en });
  return true;
}

export function seduce(
  s: GameState, rulerId: string, targetId: string,
  log: (key: string, params: Record<string, string | number>) => void,
): boolean {
  const target = s.characters[targetId];
  if (!target?.alive || ageOf(s, targetId) < 16) return false;
  const traits = ckTraitsOf(s, targetId);
  let score = 30 + skillOf(s, rulerId, 'intrigue') * 3 +
    skillOf(s, rulerId, 'diplomacy') * 2;
  if (traits.includes('lustful')) score += 25;
  if (traits.includes('chaste')) score -= 45;
  if (traits.includes('zealous')) score -= 30;
  if (nextRandom(s) * 100 >= score) {
    log('ev.seduceRefused', { a: target.name.en });
    return false;
  }
  s.lovers ??= [];
  if (!s.lovers.some((l) => l.a === rulerId && l.b === targetId)) {
    s.lovers.push({ a: rulerId, b: targetId, soulmate: false });
  }
  const household = householdOf(s, rulerId);
  const sanctioned = household.wifeIds.includes(targetId) ||
    household.concubineIds.includes(targetId);
  if (!sanctioned) createSecret(s, rulerId, 'illicit_liaison');
  conceive(s, rulerId, targetId, !sanctioned);
  log('ev.seduceSuccess', { a: target.name.en });
  return true;
}

export function romance(
  s: GameState, rulerId: string, targetId: string,
  log: (key: string, params: Record<string, string | number>) => void,
): boolean {
  const target = s.characters[targetId];
  if (!target?.alive) return false;
  const score = 45 + skillOf(s, rulerId, 'diplomacy') * 4;
  if (nextRandom(s) * 100 >= score) return false;
  s.lovers ??= [];
  const existing = s.lovers.find((l) =>
    (l.a === rulerId && l.b === targetId) || (l.b === rulerId && l.a === targetId));
  if (existing) existing.soulmate = true;
  else s.lovers.push({ a: rulerId, b: targetId, soulmate: true });
  s.opinionModifiers.push({
    observerId: targetId, targetId: rulerId, key: 'opinion.soulmate',
    value: 45, sinceTick: s.tick, untilTick: s.tick + 600,
  });
  log('ev.soulmate', { a: target.name.en });
  return true;
}
