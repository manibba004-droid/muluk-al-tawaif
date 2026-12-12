/** CK3 6-attribute skills with breakdowns. */
import type { GameState } from './types';
import { ckTraitsOf } from './traits';

export type SkillKey = 'diplomacy' | 'martial' | 'stewardship'
  | 'intrigue' | 'learning' | 'prowess';
export const SKILLS: SkillKey[] = [
  'diplomacy', 'martial', 'stewardship', 'intrigue', 'learning', 'prowess',
];

const TRAIT_MODS: Record<string, Partial<Record<SkillKey, number>>> = {
  brave: { martial: 2, prowess: 3 }, craven: { prowess: -3 },
  just: { stewardship: 2 }, arbitrary: { intrigue: 2 },
  generous: { diplomacy: 2 }, greedy: { stewardship: 1 },
  ambitious: { diplomacy: 1, martial: 1, stewardship: 1, intrigue: 1, learning: 1, prowess: 1 },
  diligent: { stewardship: 2, learning: 2 }, lazy: { stewardship: -2 },
  wrathful: { martial: 2, prowess: 2 }, calm: { diplomacy: 1, intrigue: 1 },
  deceitful: { intrigue: 3 }, honest: { diplomacy: 2, intrigue: -2 },
  zealous: { learning: 2 }, cynical: { intrigue: 1 },
  gregarious: { diplomacy: 2 }, shy: { diplomacy: -2 },
  sadistic: { intrigue: 2 }, merciful: { diplomacy: 1 },
  quick: { diplomacy: 2, martial: 2, stewardship: 2, intrigue: 2, learning: 2, prowess: 2 },
  intelligent: { diplomacy: 4, martial: 4, stewardship: 4, intrigue: 4, learning: 4, prowess: 4 },
  genius: { diplomacy: 6, martial: 6, stewardship: 6, intrigue: 6, learning: 6, prowess: 6 },
  slow: { diplomacy: -2, martial: -2, stewardship: -2, intrigue: -2, learning: -2, prowess: -2 },
  hale: { prowess: 2 }, robust: { prowess: 4 },
};

export interface SkillBreakdown {
  skill: SkillKey; base: number; traits: number; total: number;
}

export function getSkillBreakdown(
  s: GameState, characterId: string,
): SkillBreakdown[] {
  const character = s.characters[characterId];
  if (!character) return [];
  const base: Record<SkillKey, number> = {
    diplomacy: character.statecraft,
    martial: character.martial,
    stewardship: character.statecraft,
    intrigue: Math.round((character.statecraft + character.learning) / 2),
    learning: character.learning,
    prowess: character.martial,
  };
  return SKILLS.map((skill) => {
    let traits = 0;
    for (const trait of ckTraitsOf(s, characterId)) {
      traits += TRAIT_MODS[trait]?.[skill] ?? 0;
    }
    if (character.traits.includes('diplomatic') && skill === 'diplomacy') traits += 3;
    if (character.traits.includes('warlike') && skill === 'martial') traits += 3;
    if (character.traits.includes('scholarly') && skill === 'learning') traits += 3;
    if (character.traits.includes('greedy') && skill === 'stewardship') traits += 2;
    return {
      skill, base: base[skill], traits,
      total: Math.max(0, base[skill] + traits),
    };
  });
}

export const skillOf = (s: GameState, id: string, skill: SkillKey): number =>
  getSkillBreakdown(s, id).find((entry) => entry.skill === skill)?.total ?? 0;
