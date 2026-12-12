/** 270-day pregnancy lifecycle + custom newborn naming. */
import type { GameState } from './types';
import { addCkTrait, removeCkTrait, rollInheritedTraits } from './traits';
import { spawnCharacter } from './population';
import { registerBirth } from './household';
import { nextRandom } from './rng';
import { createSecret } from './secrets';

export function pregnancyDayTick(
  s: GameState,
  log: (key: string, params: Record<string, string | number>) => void,
): void {
  for (const pregnancy of [...(s.pregnancies ?? [])]) {
    const mother = s.characters[pregnancy.motherId];
    if (!mother?.alive) {
      s.pregnancies = (s.pregnancies ?? []).filter((p) => p !== pregnancy);
      continue;
    }
    if (!pregnancy.revealed && s.totalDays - pregnancy.conceivedDay >= 60) {
      pregnancy.revealed = true;
      addCkTrait(s, pregnancy.motherId, 'pregnant');
      if (pregnancy.biologicalFatherId ===
          Object.values(s.characters).find((c) =>
            c.alive && c.factionId === s.playerFaction && c.role === 'ruler')?.id) {
        log('ev.pregnant', { a: mother.name.en });
      }
      if (pregnancy.disputedHeritage) {
        createSecret(s, pregnancy.motherId, 'disputed_heritage');
      }
    }
    if (s.totalDays >= pregnancy.dueDay) {
      deliver(s, pregnancy.id, log);
    }
  }
}

export function deliver(
  s: GameState, pregnancyId: string,
  log: (key: string, params: Record<string, string | number>) => void,
): string | null {
  const pregnancy = (s.pregnancies ?? []).find((p) => p.id === pregnancyId);
  if (!pregnancy) return null;
  s.pregnancies = (s.pregnancies ?? []).filter((p) => p !== pregnancy);
  const mother = s.characters[pregnancy.motherId]!;
  const father = s.characters[pregnancy.biologicalFatherId];
  removeCkTrait(s, mother.id, 'pregnant');
  const gender = nextRandom(s) < 0.5 ? 'M' : 'F';
  const child = spawnCharacter(s, father?.factionId ?? mother.factionId, 0, {
    gender, role: 'family',
    locationProvinceId: mother.locationProvinceId,
    fatherId: pregnancy.biologicalFatherId,
    motherId: pregnancy.motherId,
    ...(father?.dynastyId ? { dynastyId: father.dynastyId } : {}),
  });
  child.ckTraits = rollInheritedTraits(
    s, pregnancy.biologicalFatherId, pregnancy.motherId);
  if (father) registerBirth(s, father.id, mother.id);
  const playerRuler = Object.values(s.characters).find(
    (c) => c.alive && c.factionId === s.playerFaction && c.role === 'ruler');
  if (father?.id === playerRuler?.id) {
    s.pendingBirth = { childId: child.id, motherId: mother.id };
  }
  log(gender === 'M' ? 'ev.sonBorn' : 'ev.daughterBorn', { a: child.name.en });
  return child.id;
}

export function nameNewborn(
  s: GameState, childId: string, customName: string,
): boolean {
  const child = s.characters[childId];
  if (!child || !customName.trim()) return false;
  const isArabic = /[\u0600-\u06FF]/.test(customName);
  child.name = isArabic
    ? { en: child.name.en, ar: customName.trim() }
    : { en: customName.trim(), ar: child.name.ar };
  if (s.pendingBirth?.childId === childId) s.pendingBirth = null;
  return true;
}
