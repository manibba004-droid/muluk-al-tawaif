/** Categorized CK3 traits: personality pairs, congenital, health. */
import type { GameState } from './types';
import { nextRandom } from './rng';

export const OPPOSING_PAIRS: [string, string][] = [
  ['lustful', 'chaste'], ['brave', 'craven'], ['just', 'arbitrary'],
  ['generous', 'greedy'], ['ambitious', 'content'], ['diligent', 'lazy'],
  ['wrathful', 'calm'], ['deceitful', 'honest'], ['zealous', 'cynical'],
  ['gregarious', 'shy'], ['merciful', 'sadistic'],
];
export const PERSONALITY_TRAITS = OPPOSING_PAIRS.flat();
export const CONGENITAL_TRAITS = [
  'quick', 'intelligent', 'genius', 'slow', 'hale', 'robust', 'delicate',
  'comely', 'handsome_beautiful', 'fecund', 'infertile',
];
export const HEALTH_TRAITS = ['pregnant', 'ill', 'wounded', 'infirm', 'scarred'];

export const ckTraitsOf = (s: GameState, id: string): string[] =>
  s.characters[id]?.ckTraits ?? [];

export function addCkTrait(s: GameState, id: string, trait: string): boolean {
  const character = s.characters[id];
  if (!character) return false;
  character.ckTraits ??= [];
  const opposite = OPPOSING_PAIRS.find(
    ([a, b]) => a === trait || b === trait);
  if (opposite) {
    const other = opposite[0] === trait ? opposite[1] : opposite[0];
    if (character.ckTraits.includes(other)) return false;
  }
  if (!character.ckTraits.includes(trait)) character.ckTraits.push(trait);
  return true;
}

export function removeCkTrait(s: GameState, id: string, trait: string): void {
  const character = s.characters[id];
  if (character?.ckTraits) {
    character.ckTraits = character.ckTraits.filter((t) => t !== trait);
  }
}

const LINES: string[][] = [
  ['slow', 'quick', 'intelligent', 'genius'],
  ['delicate', 'hale', 'robust'],
  ['comely', 'handsome_beautiful'],
  ['infertile', 'fecund'],
];

export function rollInheritedTraits(
  s: GameState, fatherId: string, motherId: string,
): string[] {
  const father = ckTraitsOf(s, fatherId);
  const mother = ckTraitsOf(s, motherId);
  const inherited: string[] = [];
  for (const line of LINES) {
    const fatherTier = Math.max(-1, ...father.map((t) => line.indexOf(t)));
    const motherTier = Math.max(-1, ...mother.map((t) => line.indexOf(t)));
    if (fatherTier < 0 && motherTier < 0) continue;
    const both = fatherTier >= 0 && motherTier >= 0;
    const chance = both ? 0.72 : 0.3;
    if (nextRandom(s) < chance) {
      let tier = Math.max(fatherTier, motherTier);
      if (both && nextRandom(s) < 0.18 && tier < line.length - 1) tier += 1;
      else if (!both && tier > 1 && nextRandom(s) < 0.4) tier -= 1;
      inherited.push(line[tier]!);
    }
  }
  if (!inherited.length && nextRandom(s) < 0.02) {
    inherited.push(CONGENITAL_TRAITS[
      Math.floor(nextRandom(s) * CONGENITAL_TRAITS.length)]!);
  }
  return inherited;
}

/** Seed deterministic personality/congenital traits across the cast. */
export function seedCkTraits(s: GameState): void {
  for (const character of Object.values(s.characters)) {
    if (character.ckTraits?.length) continue;
    character.ckTraits = [];
    let hash = 0;
    for (const ch of character.id) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
    const pair = OPPOSING_PAIRS[hash % OPPOSING_PAIRS.length]!;
    character.ckTraits.push(pair[hash % 2]!);
    if (hash % 11 === 0) character.ckTraits.push('quick');
    if (hash % 23 === 0) character.ckTraits.push('comely');
    if (hash % 29 === 0) character.ckTraits.push('fecund');
    if (hash % 17 === 0) character.ckTraits.push('hale');
  }
}
