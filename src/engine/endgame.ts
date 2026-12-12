/**
 * Deterministic victory / game-over evaluation (pure headless TS).
 */
import type { GameState } from './types';
import { provincesOf } from './simulation';

export interface EndgameVerdict {
  kind: 'victory' | 'defeat';
  cause: 'masterOfAndalus' | 'eraTriumph' | 'noProvinces' | 'dynastyExtinct';
}

/** Andalusi provinces = Iberian Muslim-held core set used for unification. */
export const ANDALUSI_CORE = [
  'seville', 'cordoba', 'jaen', 'granada', 'malaga', 'ronda', 'algeciras',
  'cadiz', 'huelva', 'silves', 'badajoz', 'merida', 'toledo', 'madrid',
  'guadalajara', 'cuenca', 'valencia', 'murcia', 'almeria',
  'zaragoza', 'lleida', 'tortosa', 'teruel', 'chinchilla', 'balearics',
];

export function evaluateEndgame(
  s: GameState, freeplay = false,
): EndgameVerdict | null {
  const mine = provincesOf(s, s.playerFaction);
  const myHoldings = Object.values(s.holdings ?? {})
    .filter((h) => h.ownerId === s.playerFaction).length;
  if (mine.length === 0 && myHoldings === 0) {
    return { kind: 'defeat', cause: 'noProvinces' };
  }
  const dynasty = s.dynasties[s.playerFaction];
  const livingDynasts = Object.values(s.characters).filter(
    (c) => c.alive && c.factionId === s.playerFaction &&
      (c.role === 'ruler' || c.role === 'family'));
  if (dynasty && !dynasty.heir && livingDynasts.length === 0) {
    return { kind: 'defeat', cause: 'dynastyExtinct' };
  }
  if (freeplay) return null;
  const heldCore = ANDALUSI_CORE.filter(
    (pid) => s.provinces[pid]?.owner === s.playerFaction).length;
  if (heldCore >= Math.ceil(ANDALUSI_CORE.length * 0.75)) {
    return { kind: 'victory', cause: 'masterOfAndalus' };
  }
  if (s.flags.includes('caliphate_proclaimed') &&
      (dynasty?.ruler.legitimacy ?? 0) >= 80 && s.tick >= 60) {
    return { kind: 'victory', cause: 'masterOfAndalus' };
  }
  switch (s.bookmarkId) {
    case '92ah':
      if (s.provinces['toledo']?.owner === s.playerFaction &&
          s.provinces['cordoba']?.owner === s.playerFaction) {
        return { kind: 'victory', cause: 'eraTriumph' };
      }
      break;
    case '138ah':
      if (s.emirate?.proclaimed && mine.length >= 12) {
        return { kind: 'victory', cause: 'eraTriumph' };
      }
      break;
    case 'eve-of-zallaqa':
      if (s.tick >= 120 && mine.length >= 3) {
        return { kind: 'victory', cause: 'eraTriumph' };
      }
      break;
    default:
      break;
  }
  return null;
}
