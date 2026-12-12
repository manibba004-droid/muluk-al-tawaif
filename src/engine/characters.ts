/**
 * Unified Character & Family Graph. Pure headless logic:
 * zero React/DOM imports, deterministic via the seeded PRNG in GameState.
 */
import type { RulerTrait } from './dynasty';

export type CharacterRole = 'ruler' | 'family' | 'commander' | 'scholar' | 'vizier';
export type CourtOffice = 'qadi' | 'vizier' | 'poet' | 'physician';
export type Discipline = 'fiqh' | 'poetry' | 'medicine' | 'history' | 'astronomy' | 'philosophy';

export interface Character {
  id: string;
  name: { en: string; ar: string };
  title?: { en: string; ar: string };
  gender: 'M' | 'F';
  birthYearHijri: number;
  historicalDeathYearHijri?: number;
  alive: boolean;
  isHistorical: boolean;
  dynastyId?: string;
  fatherId?: string;
  motherId?: string;
  spouseIds: string[];
  role: CharacterRole;
  factionId: string;
  locationProvinceId: string;
  assignedArmyId?: number;
  courtOffice?: CourtOffice;
  martial: number; // 1..10
  statecraft: number; // 1..10
  learning: number; // 1..10
  loyalty: number; // 0..100
  traits: RulerTrait[];
  ckTraits?: string[];
  discipline?: Discipline;
  isClaimant?: boolean;
}

export type CharacterMap = Record<string, Character>;

export function getChildren(characters: CharacterMap, id: string): Character[] {
  return Object.values(characters)
    .filter((c) => c.fatherId === id || c.motherId === id)
    .sort((a, b) => a.birthYearHijri - b.birthYearHijri || (a.id < b.id ? -1 : 1));
}

export function getSiblings(characters: CharacterMap, id: string): Character[] {
  const self = characters[id];
  if (!self) return [];
  return Object.values(characters)
    .filter((c) => c.id !== id &&
      ((self.fatherId && c.fatherId === self.fatherId) ||
       (self.motherId && c.motherId === self.motherId)))
    .sort((a, b) => a.birthYearHijri - b.birthYearHijri || (a.id < b.id ? -1 : 1));
}

export function getLivingMembersOfDynasty(characters: CharacterMap, dynastyId: string): Character[] {
  return Object.values(characters)
    .filter((c) => c.alive && c.dynastyId === dynastyId)
    .sort((a, b) => a.birthYearHijri - b.birthYearHijri || (a.id < b.id ? -1 : 1));
}

/**
 * Line of succession for a ruler character: eldest living sons first,
 * then brothers, then other adult male dynasty claimants (by age).
 */
export function getLineOfSuccession(
  characters: CharacterMap, rulerId: string, currentYearHijri: number,
): Character[] {
  const ruler = characters[rulerId];
  if (!ruler) return [];
  const adultMale = (c: Character) =>
    c.alive && c.gender === 'M' && currentYearHijri - c.birthYearHijri >= 14;
  const sons = getChildren(characters, rulerId).filter(adultMale);
  const brothers = getSiblings(characters, rulerId).filter(adultMale);
  const seen = new Set([rulerId, ...sons.map((c) => c.id), ...brothers.map((c) => c.id)]);
  const claimants = (ruler.dynastyId ? getLivingMembersOfDynasty(characters, ruler.dynastyId) : [])
    .filter((c) => adultMale(c) && !seen.has(c.id));
  return [...sons, ...brothers, ...claimants];
}

/** Era filtering: born by the bookmark year and not yet historically dead. */
export function aliveInEra(c: Character, bookmarkYearHijri: number): boolean {
  return c.birthYearHijri <= bookmarkYearHijri &&
    (!c.historicalDeathYearHijri || c.historicalDeathYearHijri > bookmarkYearHijri);
}

export function characterAge(c: Character, currentYearHijri: number): number {
  return currentYearHijri - c.birthYearHijri;
}
