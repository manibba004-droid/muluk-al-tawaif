/** Al-Filaha: regional produce, province works, agronomist synergy. */
import type { GameState } from './types';
import { PROVINCE_BY_ID } from './data/provinces';

export type ProduceType = 'grain_olives' | 'huerta_silk' | 'saffron_pasture'
  | 'terraced_orchards' | 'maritime_trade';

const PRODUCE: Record<string, ProduceType> = {
  seville: 'grain_olives', cordoba: 'grain_olives', jaen: 'grain_olives',
  huelva: 'grain_olives', cadiz: 'maritime_trade', algeciras: 'maritime_trade',
  valencia: 'huerta_silk', murcia: 'huerta_silk', almeria: 'huerta_silk',
  malaga: 'huerta_silk', denia: 'maritime_trade', balearics: 'maritime_trade',
  toledo: 'saffron_pasture', badajoz: 'saffron_pasture', zaragoza: 'saffron_pasture',
  madrid: 'saffron_pasture', cuenca: 'saffron_pasture', merida: 'saffron_pasture',
  granada: 'terraced_orchards', ronda: 'terraced_orchards',
  ceuta: 'maritime_trade', tangier: 'maritime_trade', sale: 'maritime_trade',
  lisbon: 'maritime_trade', silves: 'maritime_trade', porto: 'maritime_trade',
  rif: 'terraced_orchards', fez: 'grain_olives', meknes: 'grain_olives',
};
export const produceOf = (provinceId: string): ProduceType =>
  PRODUCE[provinceId] ?? 'saffron_pasture';

export const zoneOf = (provinceId: string): string => {
  const produce = produceOf(provinceId);
  if (produce === 'grain_olives') return 'guadalquivir';
  if (produce === 'huerta_silk') return 'levante';
  if (produce === 'terraced_orchards') return 'sierra';
  return 'meseta';
};
export const WEATHER_ZONES = ['guadalquivir', 'levante', 'meseta', 'sierra'];

export type WorkKind = 'irrigation' | 'noria' | 'funduq' | 'granary' | 'fortification';
export const WORK_COST: Record<WorkKind, number> = {
  irrigation: 220, noria: 180, funduq: 200, granary: 160, fortification: 220,
};

export function hasAgronomist(s: GameState, factionId: string): boolean {
  // Hired agronomist: wanderer archetype no longer listed once hired, so
  // detect by high learning+statecraft scholar at court OR governor.
  const governorIds = new Set(Object.values(s.governors ?? {}));
  return Object.values(s.characters).some((c) =>
    c.alive && c.factionId === factionId && c.role === 'scholar' &&
    c.learning >= 8 && c.statecraft >= 8 &&
    (governorIds.has(c.id) || !(s.wanderers ?? []).some((w) => w.characterId === c.id)));
}

export function workCost(s: GameState, factionId: string, work: WorkKind): number {
  let cost = WORK_COST[work];
  if ((work === 'irrigation' || work === 'noria') && hasAgronomist(s, factionId)) {
    cost = Math.round(cost * 0.8);
  }
  const debasement = s.debasement?.[factionId];
  if (debasement && debasement.untilTick > s.tick) {
    cost = Math.round(cost * (1 + debasement.level));
  }
  return cost;
}

export function buildWork(
  s: GameState, provinceId: string, work: WorkKind,
): boolean {
  const province = s.provinces[provinceId];
  if (!province || province.owner !== s.playerFaction) return false;
  s.provinceUpgrades ??= {};
  const upgrades = s.provinceUpgrades[provinceId] ??=
    { irrigation: 0, fortification: 0, granary: 0, noria: 0, funduq: 0 };
  const tier = upgrades[work] ?? 0;
  if (tier >= 3) return false;
  const cost = workCost(s, s.playerFaction, work);
  const me = s.factions[s.playerFaction]!;
  if (me.treasury < cost) return false;
  me.treasury -= cost;
  upgrades[work] = tier + 1;
  void PROVINCE_BY_ID;
  return true;
}
