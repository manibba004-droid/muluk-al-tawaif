/** Holding castellans (Qa'id al-Hisn) + city qadis. */
import type { GameState } from './types';
import { spawnCharacter } from './population';
import { eligibleForOffice } from './household';
import { getOpinion } from './opinion';
import { hookOn, spendHook } from './hooks';

export function seedCastellans(s: GameState): void {
  s.castellans ??= {};
  for (const holding of Object.values(s.holdings ?? {})) {

    if (s.castellans[holding.id] &&
        s.characters[s.castellans[holding.id]!]?.alive) continue;
    const castellan = spawnCharacter(s, holding.ownerId, 30 + (holding.id.length % 20), {
      gender: 'M', role: 'commander',
      locationProvinceId: holding.provinceId,
      martial: 5 + (holding.id.charCodeAt(0) % 5),
    });
    s.castellans[holding.id] = castellan.id;
  }
}

export function castellanOf(s: GameState, holdingId: string): string | undefined {
  return s.castellans?.[holdingId];
}

/** Siege defense modifier -15%..+20% from castellan martial/opinion. */
export function siegeResilience(s: GameState, holdingId: string): number {
  const castellanId = castellanOf(s, holdingId);
  const castellan = castellanId ? s.characters[castellanId] : undefined;
  if (!castellan?.alive) return 1;
  const holding = s.holdings?.[holdingId];
  const liege = Object.values(s.characters).find(
    (c) => c.alive && c.factionId === holding?.ownerId && c.role === 'ruler');
  const opinion = liege ? getOpinion(s, castellan.id, liege.id) : 0;
  return Math.max(0.85, Math.min(1.2,
    0.95 + castellan.martial * 0.02 + opinion * 0.001));
}

/** Parley: hook or bribe a disloyal castellan to open the postern gate. */
export function parleyCastellan(
  s: GameState, holdingId: string,
  log: (key: string, params: Record<string, string | number>) => void,
): boolean {
  const holding = s.holdings?.[holdingId];
  const castellanId = castellanOf(s, holdingId);
  const castellan = castellanId ? s.characters[castellanId] : undefined;
  if (!holding || !castellan?.alive) return false;
  if (!eligibleForOffice(s, castellan.id)) return false;
  const ruler = Object.values(s.characters).find(
    (c) => c.alive && c.factionId === s.playerFaction && c.role === 'ruler');
  if (!ruler) return false;
  const hooked = !!hookOn(s, ruler.id, castellan.id);
  const liege = Object.values(s.characters).find(
    (c) => c.alive && c.factionId === holding.ownerId && c.role === 'ruler');
  const disloyal = liege ? getOpinion(s, castellan.id, liege.id) <= -30 : false;
  if (!hooked && !disloyal) return false;
  if (hooked) spendHook(s, ruler.id, castellan.id);
  else s.factions[s.playerFaction]!.treasury -= 80;
  holding.occupiedBy = s.playerFaction;
  holding.garrison = Math.round(holding.garrison * 0.4);
  log('ev.posternGate', { a: castellan.name.en });
  return true;
}

export function castellansTick(s: GameState): void {
  // Quarterly staggered replacement of dead castellans.
  if (s.tick % 3 !== 0) return;
  seedCastellans(s);
}
