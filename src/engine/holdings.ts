/** Sub-provincial holdings: ownership, annexation, split provinces. */
import type { GameState, HoldingState } from './types';
import { HOLDING_SEEDS } from './data/holdings';

const WEIGHT = { madina: 0.45, hisn: 0.2, qarya: 0.12, mina: 0.18 } as const;
const FORT = { madina: 7, hisn: 6, qarya: 1, mina: 5 } as const;
export const WARSCORE_COST = { madina: 43, hisn: 26, qarya: 13, mina: 26 } as const;

export function seedHoldings(s: GameState): void {
  if (s.holdings && Object.keys(s.holdings).length) return;
  s.holdings = {};
  for (const seed of HOLDING_SEEDS) {
    const owner = s.provinces[seed.provinceId]?.owner ?? '';
    s.holdings[seed.id] = {
      id: seed.id, provinceId: seed.provinceId, type: seed.type,
      ownerId: owner, occupiedBy: null,
      garrison: seed.type === 'madina' ? 900 : seed.type === 'qarya' ? 120 : 450,
      fortification: FORT[seed.type], weight: WEIGHT[seed.type],
      dx: seed.dx, dy: seed.dy,
    };
  }
}

export const holdingsIn = (s: GameState, provinceId: string): HoldingState[] =>
  Object.values(s.holdings ?? {}).filter((h) => h.provinceId === provinceId);

export const isSplit = (s: GameState, provinceId: string): boolean =>
  new Set(holdingsIn(s, provinceId).map((h) => h.ownerId)).size > 1;

export const holdingsOwnedBy = (s: GameState, factionId: string): HoldingState[] =>
  Object.values(s.holdings ?? {}).filter((h) => h.ownerId === factionId);

/** Share of a province's income routed to a faction via its holdings. */
export function holdingShare(
  s: GameState, provinceId: string, factionId: string,
): number {
  const holdings = holdingsIn(s, provinceId);
  if (!holdings.length) {
    return s.provinces[provinceId]?.owner === factionId ? 1 : 0;
  }
  const total = holdings.reduce((sum, h) => sum + h.weight, 0);
  const mine = holdings.filter((h) => h.ownerId === factionId)
    .reduce((sum, h) => sum + h.weight, 0);
  return total > 0 ? mine / total : 0;
}

export function syncProvinceOwner(s: GameState, provinceId: string): void {
  const holdings = holdingsIn(s, provinceId);
  const madina = holdings.find((h) => h.type === 'madina');
  if (madina && s.provinces[provinceId]) {
    s.provinces[provinceId]!.owner = madina.ownerId;
  }
}

/** Transfer a single holding; creates/updates a split province. */
export function annexHolding(
  s: GameState, holdingId: string, newOwner: string,
): boolean {
  const holding = s.holdings?.[holdingId];
  if (!holding || holding.ownerId === newOwner) return false;
  holding.ownerId = newOwner;
  holding.occupiedBy = null;
  syncProvinceOwner(s, holding.provinceId);
  const province = s.provinces[holding.provinceId];
  if (province) province.unrest = Math.min(100, province.unrest + 15);
  return true;
}

/** When a whole province is captured, all holdings follow. */
export function captureProvinceHoldings(
  s: GameState, provinceId: string, newOwner: string,
): void {
  for (const holding of holdingsIn(s, provinceId)) {
    holding.ownerId = newOwner;
    holding.occupiedBy = null;
  }
}
