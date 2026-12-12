/** Dread 0..100 + intimidation states vs deterministic boldness. */
import type { GameState } from './types';

export const naturalDread = (traits: string[]): number =>
  traits.includes('cruel') ? 45
    : traits.includes('warlike') ? 25
    : traits.includes('just') || traits.includes('pious') ? 0
    : 10;

export const dreadOf = (s: GameState, rulerId: string): number =>
  s.dread?.[rulerId] ?? naturalDread(s.characters[rulerId]?.traits ?? []);

export function addDread(s: GameState, rulerId: string, amount: number): void {
  s.dread = s.dread ?? {};
  s.dread[rulerId] = Math.max(0, Math.min(100, dreadOf(s, rulerId) + amount));
}

export function boldnessOf(s: GameState, characterId: string): number {
  const c = s.characters[characterId];
  if (!c) return 50;
  let boldness = 45 + (c.martial - 5) * 4;
  if (c.traits.includes('warlike')) boldness += 25;
  if (c.traits.includes('pious')) boldness += 15;
  if (c.traits.includes('just')) boldness += 15;
  if (c.traits.includes('greedy')) boldness -= 10;
  if (c.traits.includes('diplomatic')) boldness -= 10;
  if (c.traits.includes('scholarly')) boldness -= 15;
  return Math.max(0, Math.min(100, boldness));
}

export type IntimidationState = 'terrified' | 'intimidated' | 'unbowed';
export function getIntimidationState(
  s: GameState, observerId: string, rulerId: string,
): IntimidationState {
  const dread = dreadOf(s, rulerId);
  const boldness = boldnessOf(s, observerId);
  if (dread >= boldness + 25) return 'terrified';
  if (dread >= boldness && dread >= 30) return 'intimidated';
  return 'unbowed';
}

export const intimidationBonus = (state: IntimidationState): number =>
  state === 'terrified' ? 25 : state === 'intimidated' ? 12 : 0;

export function dreadTick(s: GameState): void {
  s.dread = s.dread ?? {};
  for (const ruler of Object.values(s.characters).filter(
    (c) => c.alive && c.role === 'ruler')) {
    const current = dreadOf(s, ruler.id);
    const target = naturalDread(ruler.traits);
    s.dread[ruler.id] = current + Math.sign(target - current) *
      Math.min(1, Math.abs(target - current));
  }
}
