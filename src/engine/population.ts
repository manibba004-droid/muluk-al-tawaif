/** Extended dynasties, historical name generator, character soft cap. */
import type { GameState } from './types';
import type { Character } from './characters';
import { generateAndalusiName } from './onomastics';
import { randInt } from './rng';
import { ageOf } from './diplomacy';

export const SOFT_CAP = 650;

const CHRISTIAN_M: [string, string][] = [
  ['Fernando', 'فرناندو'], ['Sancho', 'سانشو'], ['Alfonso', 'ألفونسو'],
  ['Rodrigo', 'رودريغو'], ['Garcia', 'غارسيا'], ['Ramiro', 'راميرو'],
];
const CHRISTIAN_F: [string, string][] = [
  ['Urraca', 'أوراكا'], ['Elvira', 'إلفيرا'], ['Sancha', 'سانشا'],
  ['Teresa', 'تيريسا'], ['Jimena', 'خيمينا'],
];

export function generateHistoricalName(
  s: GameState, gender: 'M' | 'F', culture: 'andalusi' | 'christian',
  fatherNameEn?: string,
): { en: string; ar: string } {
  if (culture === 'andalusi') return generateAndalusiName(s, gender, fatherNameEn);
  const pool = gender === 'M' ? CHRISTIAN_M : CHRISTIAN_F;
  const ism = pool[randInt(s, 0, pool.length - 1)]!;
  const father = CHRISTIAN_M[randInt(s, 0, CHRISTIAN_M.length - 1)]!;
  const suffix = gender === 'M' ? 'ez' : 'ez';
  return {
    en: `${ism[0]} ${father[0]}${suffix}`,
    ar: `${ism[1]} بن ${father[1]}`,
  };
}

export function spawnCharacter(
  s: GameState, factionId: string, ageYears: number,
  options: Partial<Character> = {},
): Character {
  const hijriYear = Math.round((s.yearCE - 622) * 33 / 32);
  const gender = options.gender ?? (randInt(s, 0, 1) === 0 ? 'M' : 'F');
  const christian = ['leon', 'castile', 'navarre', 'aragon', 'catalonia', 'asturias']
    .includes(factionId);
  const name = options.name ?? generateHistoricalName(
    s, gender, christian ? 'christian' : 'andalusi');
  const character: Character = {
    id: options.id ?? `gen-${Object.keys(s.characters).length}-${randInt(s, 0, 99999)}`,
    name, gender,
    birthYearHijri: hijriYear - ageYears,
    alive: true, isHistorical: false,
    spouseIds: [], role: 'family', factionId,
    locationProvinceId: options.locationProvinceId ?? 'cordoba',
    martial: randInt(s, 2, 8), statecraft: randInt(s, 2, 8),
    learning: randInt(s, 2, 8), loyalty: randInt(s, 45, 85),
    traits: [],
    ...options,
  };
  character.gender = gender;
  character.name = name;
  s.characters[character.id] = character;
  return character;
}

/** Seed extended families + notables for major courts (once per campaign). */
export function seedExtendedFamilies(s: GameState): void {
  if (s.populationSeeded) return;
  s.populationSeeded = true;
  const rulers = Object.values(s.characters).filter(
    (c) => c.alive && c.role === 'ruler');
  for (const ruler of rulers) {
    const courtSize = Object.values(s.characters).filter(
      (c) => c.alive && c.factionId === ruler.factionId).length;
    if (courtSize >= 10) continue;
    const rulerAge = ageOf(s, ruler.id);
    // Spouse if unmarried adult.
    if (!ruler.spouseIds.length && rulerAge >= 20) {
      const spouse = spawnCharacter(s, ruler.factionId,
        Math.max(18, rulerAge - randInt(s, 0, 6)), {
          gender: ruler.gender === 'M' ? 'F' : 'M',
          locationProvinceId: ruler.locationProvinceId,
          ...(ruler.dynastyId ? { dynastyId: ruler.dynastyId } : {}),
        });
      ruler.spouseIds.push(spouse.id);
      spouse.spouseIds.push(ruler.id);
    }
    // Sibling / cousin.
    spawnCharacter(s, ruler.factionId,
      Math.max(16, rulerAge + randInt(s, -8, 8)), {
        locationProvinceId: ruler.locationProvinceId,
        ...(ruler.dynastyId ? { dynastyId: ruler.dynastyId } : {}),
      });
    // Young heir/ward.
    if (rulerAge >= 30) {
      spawnCharacter(s, ruler.factionId, randInt(s, 6, 14), {
        gender: 'M',
        locationProvinceId: ruler.locationProvinceId,
        ...(ruler.dynastyId ? { dynastyId: ruler.dynastyId } : {}),
        ...(ruler.gender === 'M' ? { fatherId: ruler.id } : {}),
      });
    }
    // Unlanded notables.
    for (let i = 0; i < 2; i++) {
      spawnCharacter(s, ruler.factionId, randInt(s, 25, 50), {
        role: i === 0 ? 'scholar' : 'commander',
        locationProvinceId: ruler.locationProvinceId,
      });
    }
  }
}

/** Prune elderly unlanded non-essential characters above the soft cap. */
export function enforceSoftCap(s: GameState): number {
  const living = Object.values(s.characters).filter((c) => c.alive);
  if (living.length <= SOFT_CAP) return 0;
  const governorIds = new Set(Object.values(s.governors ?? {}));
  const wandererIds = new Set((s.wanderers ?? []).map((w) => w.characterId));
  const candidates = living.filter((c) =>
    ageOf(s, c.id) >= 52 && c.role !== 'ruler' && !c.courtOffice && !c.isHistorical &&
    !governorIds.has(c.id) && !wandererIds.has(c.id) &&
    !c.spouseIds.some((id) => s.characters[id]?.role === 'ruler') &&
    !(s.hooks ?? []).some((h) => h.targetId === c.id || h.holderId === c.id) &&
    !s.schemes.some((scheme) => scheme.targetId === c.id))
    .sort((a, b) => ageOf(s, b.id) - ageOf(s, a.id));
  let pruned = 0;
  for (const candidate of candidates) {
    if (living.length - pruned <= SOFT_CAP) break;
    candidate.alive = false;
    pruned += 1;
  }
  return pruned;
}

/** Massive expansion: fuller courts + notables per realm (once). */
export function expandCourts(s: GameState): void {
  const rulers = Object.values(s.characters).filter(
    (c) => c.alive && c.role === 'ruler');
  for (const ruler of rulers) {
    const courtSize = Object.values(s.characters).filter(
      (c) => c.alive && c.factionId === ruler.factionId).length;
    const target = rulers.length < 10 ? 46 : rulers.length < 14 ? 34 : 24;
    for (let i = courtSize; i < target; i++) {
      const gender = i % 3 === 2 ? 'F' : 'M';
      spawnCharacter(s, ruler.factionId, 18 + ((i * 7) % 38), {
        gender,
        role: i % 4 === 0 ? 'scholar' : i % 4 === 1 ? 'commander' : 'family',
        locationProvinceId: ruler.locationProvinceId,
        ...(ruler.dynastyId && i % 2 === 0 ? { dynastyId: ruler.dynastyId } : {}),
      });
    }
  }
}

export type SimTier = 'active' | 'regional' | 'background';
export function simulationTier(s: GameState, characterId: string): SimTier {
  const character = s.characters[characterId];
  if (!character) return 'background';
  if (character.role === 'ruler' || character.courtOffice ||
      character.factionId === s.playerFaction ||
      Object.values(s.governors ?? {}).includes(characterId) ||
      s.schemes.some((scheme) => scheme.targetId === characterId)) {
    return 'active';
  }
  if (Object.values(s.castellans ?? {}).includes(characterId) ||
      (s.wanderers ?? []).some((w) => w.characterId === characterId)) {
    return 'regional';
  }
  return 'background';
}
