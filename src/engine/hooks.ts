/** Weak/strong hooks + blackmail. */
import type { GameState, Hook } from './types';
import { isGrave } from './secrets';
import { getIntimidationState, intimidationBonus } from './dread';

export const hookOn = (s: GameState, holderId: string, targetId: string): Hook | undefined =>
  (s.hooks ?? []).find((h) => h.holderId === holderId && h.targetId === targetId &&
    (h.expiresTick === undefined || h.expiresTick > s.tick));

export function grantHook(
  s: GameState, holderId: string, targetId: string,
  tier: 'weak' | 'strong', source: string,
): Hook {
  s.hooks = (s.hooks ?? []).filter((h) =>
    !(h.holderId === holderId && h.targetId === targetId));
  const hook: Hook = {
    holderId, targetId, tier, source,
    ...(tier === 'weak' ? { expiresTick: s.tick + 120 } : {}),
  };
  s.hooks.push(hook);
  return hook;
}

/** Spend a hook; weak consumed, strong enters 3-year cooldown. Returns bonus. */
export function spendHook(s: GameState, holderId: string, targetId: string): number {
  const hook = hookOn(s, holderId, targetId);
  if (!hook) return 0;
  if (hook.tier === 'strong') {
    if ((hook.cooldownUntilTick ?? 0) > s.tick) return 0;
    hook.cooldownUntilTick = s.tick + 36;
    return 100;
  }
  s.hooks = (s.hooks ?? []).filter((h) => h !== hook);
  return 40;
}

export const hookBonusPreview = (s: GameState, holderId: string, targetId: string): number => {
  const hook = hookOn(s, holderId, targetId);
  if (!hook) return 0;
  if (hook.tier === 'strong' && (hook.cooldownUntilTick ?? 0) > s.tick) return 0;
  return hook.tier === 'strong' ? 100 : 40;
};

/** Strong hook hard-blocks coups/plots against the holder. */
export const strongHookBlocks = (s: GameState, actorId: string, holderId: string): boolean =>
  hookOn(s, holderId, actorId)?.tier === 'strong';

export function blackmailScore(s: GameState, secretId: string): number {
  const secret = (s.secrets ?? []).find((entry) => entry.id === secretId);
  if (!secret) return -100;
  const target = s.characters[secret.ownerId];
  if (!target) return -100;
  let score = isGrave(secret.type) ? 45 : 30;
  if (target.traits.includes('greedy')) score += 15;
  if (target.traits.includes('charismatic')) score -= 5;
  if (target.traits.includes('just')) score -= 20;
  if (target.traits.includes('pious')) score -= 10;
  if (target.traits.includes('warlike')) score -= 15;
  const ruler = Object.values(s.characters).find(
    (c) => c.alive && c.factionId === s.playerFaction && c.role === 'ruler');
  if (ruler) score += intimidationBonus(getIntimidationState(s, target.id, ruler.id));
  return score;
}

export function blackmailCharacter(
  s: GameState, secretId: string,
  log: (key: string, params: Record<string, string | number>) => void,
): boolean {
  const secret = (s.secrets ?? []).find((entry) => entry.id === secretId);
  const ruler = Object.values(s.characters).find(
    (c) => c.alive && c.factionId === s.playerFaction && c.role === 'ruler');
  if (!secret || !ruler || secret.exposed) return false;
  if (!secret.knownBy.includes(ruler.id)) return false;
  if (blackmailScore(s, secretId) <= 0) {
    const me = s.factions[s.playerFaction];
    if (me) me.prestige = Math.max(0, me.prestige - 5);
    log('ev.blackmailRefused', { a: s.characters[secret.ownerId]?.name.en ?? '' });
    return false;
  }
  grantHook(s, ruler.id, secret.ownerId,
    isGrave(secret.type) ? 'strong' : 'weak', secret.type);
  log('ev.blackmailAccepted', { a: s.characters[secret.ownerId]?.name.en ?? '' });
  return true;
}

/** Demand payment via hook; returns gold extorted. */
export function useHookPayment(
  s: GameState, targetId: string,
  log: (key: string, params: Record<string, string | number>) => void,
): number {
  const ruler = Object.values(s.characters).find(
    (c) => c.alive && c.factionId === s.playerFaction && c.role === 'ruler');
  const target = s.characters[targetId];
  if (!ruler || !target) return 0;
  const bonus = spendHook(s, ruler.id, targetId);
  if (!bonus) return 0;
  const targetFaction = s.factions[target.factionId];
  const gold = Math.min(200, Math.max(40,
    Math.round((targetFaction?.treasury ?? 200) * 0.15)));
  if (targetFaction && target.factionId !== s.playerFaction) {
    targetFaction.treasury -= gold;
  }
  s.factions[s.playerFaction]!.treasury += gold;
  log('ev.hookPayment', { a: target.name.en, n: gold });
  return gold;
}
