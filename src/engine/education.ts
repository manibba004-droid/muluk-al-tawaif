/** Heir guardianship, formative dilemmas at 8/11/14, education trait at 16. */
import type { GameState } from './types';
import { ageOf } from './diplomacy';
import { nextRandom } from './rng';

export const DILEMMA_AGES = [8, 11, 14];
export const DILEMMAS = [
  { key: 'education.dilemma8', choices: ['generous', 'greedy'] },
  { key: 'education.dilemma11', choices: ['brave', 'cautious'] },
  { key: 'education.dilemma14', choices: ['pious', 'scholarly'] },
] as const;

export function assignGuardian(s: GameState, wardId: string, guardianId: string): boolean {
  const ward = s.characters[wardId];
  const guardian = s.characters[guardianId];
  if (!ward?.alive || !guardian?.alive) return false;
  const age = ageOf(s, wardId);
  if (age < 6 || age > 15 || ageOf(s, guardianId) < 16) return false;
  s.guardianships = [...(s.guardianships ?? []).filter((g) => g.wardId !== wardId),
    { wardId, guardianId, sinceTick: s.tick }];
  s.education = s.education ?? {};
  s.education[wardId] = s.education[wardId] ?? { choices: [], dilemmasDone: [] };
  return true;
}

export function educationTick(
  s: GameState,
  log: (key: string, params: Record<string, string | number>) => void,
): void {
  if (s.pendingEducation) return;
  for (const g of s.guardianships ?? []) {
    const ward = s.characters[g.wardId];
    if (!ward?.alive) continue;
    const age = ageOf(s, g.wardId);
    s.education = s.education ?? {};
    const record = s.education[g.wardId] ??
      (s.education[g.wardId] = { choices: [], dilemmasDone: [] });
    const dilemmaAge = DILEMMA_AGES.find((a) => age >= a && !record.dilemmasDone.includes(a));
    if (dilemmaAge !== undefined && age <= 15) {
      s.pendingEducation = { wardId: g.wardId, age: dilemmaAge };
      return;
    }
    if (age >= 16 && !record.trait) {
      const guardian = s.characters[g.guardianId];
      const scores = {
        martial: (guardian?.martial ?? 5) + record.choices.filter((c) => c === 'brave').length * 2,
        stewardship: (guardian?.statecraft ?? 5) + record.choices.filter((c) => c === 'greedy').length * 2,
        diplomacy: (guardian?.statecraft ?? 5) + record.choices.filter((c) => c === 'generous').length * 2,
        scholarship: (guardian?.learning ?? 5) + record.choices.filter((c) => c === 'scholarly' || c === 'pious').length * 2,
      };
      const focus = (Object.entries(scores).sort((a, b) => b[1] - a[1])[0]![0]) as
        'martial' | 'stewardship' | 'diplomacy' | 'scholarship';
      const roll = nextRandom(s);
      const base = scores[focus];
      const tier = Math.max(1, Math.min(4,
        Math.round(base / 4) + (roll > 0.8 ? 1 : roll < 0.15 ? -1 : 0)));
      record.trait = { focus, tier };
      if (focus === 'martial') ward.martial = Math.min(10, ward.martial + tier);
      if (focus === 'scholarship') ward.learning = Math.min(10, ward.learning + tier);
      if (focus === 'stewardship' || focus === 'diplomacy') {
        ward.statecraft = Math.min(10, ward.statecraft + tier);
      }
      log('ev.educationComplete', { a: ward.name.en, n: tier });
    }
  }
}

export function educationChoice(s: GameState, choice: 0 | 1): void {
  const pending = s.pendingEducation;
  if (!pending) return;
  const index = DILEMMA_AGES.indexOf(pending.age);
  const picked = DILEMMAS[index]?.choices[choice] ?? 'generous';
  s.education = s.education ?? {};
  const record = s.education[pending.wardId] ??
    (s.education[pending.wardId] = { choices: [], dilemmasDone: [] });
  record.choices.push(picked);
  record.dilemmasDone.push(pending.age);
  const ward = s.characters[pending.wardId];
  const guardianId = (s.guardianships ?? []).find((g) => g.wardId === pending.wardId)?.guardianId;
  const guardian = guardianId ? s.characters[guardianId] : undefined;
  // Pushing against the guardian's nature stresses the ruler.
  const againstNature =
    (picked === 'greedy' && guardian?.traits.includes('just')) ||
    (picked === 'brave' && guardian?.traits.includes('scholarly')) ||
    (picked === 'scholarly' && guardian?.traits.includes('warlike'));
  if (againstNature) s.stress = Math.min(300, s.stress + 12);
  const traitMap: Record<string, string> = {
    greedy: 'greedy', pious: 'pious', scholarly: 'scholarly', brave: 'warlike',
  };
  const trait = traitMap[picked];
  if (ward && trait && !ward.traits.includes(trait as never) && ward.traits.length < 3) {
    ward.traits.push(trait as never);
  }
  s.pendingEducation = null;
}
