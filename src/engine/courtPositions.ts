/** CK3 court positions with aptitude. */
import type { GameState } from './types';
import { skillOf, type SkillKey } from './skills';
import { ckTraitsOf } from './traits';
import { eligibleForOffice } from './household';
import { ageOf } from './diplomacy';

export interface CourtPosition {
  id: string; skills: SkillKey[]; traits: string[]; salary: number;
}
export const COURT_POSITIONS: CourtPosition[] = [
  { id: 'physician', skills: ['learning'], traits: ['diligent'], salary: 2 },
  { id: 'shurta', skills: ['prowess', 'intrigue'], traits: ['brave'], salary: 2 },
  { id: 'tutor', skills: ['learning', 'diplomacy'], traits: ['diligent'], salary: 1.5 },
  { id: 'muhtasib', skills: ['stewardship'], traits: ['just', 'honest'], salary: 1.5 },
  { id: 'hunt', skills: ['prowess', 'martial'], traits: ['brave'], salary: 1 },
  { id: 'builder', skills: ['stewardship', 'learning'], traits: [], salary: 1.5 },
  { id: 'chronicler', skills: ['diplomacy', 'learning'], traits: ['gregarious'], salary: 1 },
  { id: 'admiral', skills: ['martial', 'stewardship'], traits: [], salary: 2 },
];

export function aptitude(
  s: GameState, positionId: string, characterId: string,
): number {
  const position = COURT_POSITIONS.find((p) => p.id === positionId);
  if (!position) return 0;
  const skillAvg = position.skills.reduce(
    (sum, skill) => sum + skillOf(s, characterId, skill), 0) / position.skills.length;
  let score = skillAvg * 6;
  for (const trait of position.traits) {
    if (ckTraitsOf(s, characterId).includes(trait)) score += 12;
  }
  return Math.max(0, Math.min(100, Math.round(score)));
}

export const aptitudeTier = (score: number): string =>
  score >= 80 ? 'excellent' : score >= 60 ? 'good' : score >= 40 ? 'average'
    : score >= 20 ? 'poor' : 'terrible';

export function appointCourtPosition(
  s: GameState, factionId: string, positionId: string, characterId: string,
): boolean {
  const character = s.characters[characterId];
  if (!character?.alive || ageOf(s, characterId) < 16) return false;
  if (!eligibleForOffice(s, characterId)) return false;
  s.courtPositions ??= {};
  s.courtPositions[factionId] ??= {};
  s.courtPositions[factionId]![positionId] = characterId;
  const ruler = Object.values(s.characters).find(
    (c) => c.alive && c.factionId === factionId && c.role === 'ruler');
  if (ruler) {
    s.opinionModifiers.push({
      observerId: characterId, targetId: ruler.id,
      key: 'opinion.courtPosition', value: 12,
      sinceTick: s.tick, untilTick: s.tick + 240,
    });
  }
  return true;
}

export const courtHolder = (
  s: GameState, factionId: string, positionId: string,
): string | undefined => s.courtPositions?.[factionId]?.[positionId];

export function courtSalaries(s: GameState, factionId: string): number {
  const positions = s.courtPositions?.[factionId] ?? {};
  let total = 0;
  for (const position of COURT_POSITIONS) {
    if (positions[position.id]) total += position.salary;
  }
  total += (s.hospitality?.[factionId] ?? 0) * 3;
  return total;
}

/** Mechanical multipliers scaled by aptitude. */
export function positionBonus(
  s: GameState, factionId: string, positionId: string,
): number {
  const holder = courtHolder(s, factionId, positionId);
  if (!holder || !s.characters[holder]?.alive) return 0;
  return aptitude(s, positionId, holder) / 100;
}

export function aiCourtTick(s: GameState): void {
  for (const faction of Object.values(s.factions)) {
    if (faction.id === s.playerFaction || faction.treasury < 200) continue;
    for (const positionId of ['physician', 'shurta', 'muhtasib']) {
      if (courtHolder(s, faction.id, positionId)) continue;
      const candidate = Object.values(s.characters)
        .filter((c) => c.alive && c.factionId === faction.id &&
          c.role !== 'ruler' && eligibleForOffice(s, c.id) &&
          ageOf(s, c.id) >= 16)
        .sort((a, b) => aptitude(s, positionId, b.id) -
          aptitude(s, positionId, a.id))[0];
      if (candidate) appointCourtPosition(s, faction.id, positionId, candidate.id);
    }
  }
}
