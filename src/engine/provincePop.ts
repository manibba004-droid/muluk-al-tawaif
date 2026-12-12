/** Province population: rural households + urban artisans/merchants. */
import type { GameState } from './types';
import { PROVINCE_BY_ID } from './data/provinces';

const URBAN_CENTERS: Record<string, number> = {
  cordoba: 9000, seville: 8000, toledo: 6500, valencia: 6000,
  zaragoza: 5500, granada: 5000, almeria: 4500, malaga: 4200,
  murcia: 4000, badajoz: 3500, lisbon: 3800, fez: 6000,
  tangier: 3000, ceuta: 2800, balearics: 3200, denia: 2600,
};

export function seedProvincePop(s: GameState): void {
  if (s.provincePop && Object.keys(s.provincePop).length) return;
  s.provincePop = {};
  for (const province of Object.values(s.provinces)) {
    const seed = PROVINCE_BY_ID.get(province.id);
    const wealth = seed?.wealth ?? 4;
    const urban = URBAN_CENTERS[province.id] ?? wealth * 350;
    const rural = wealth * 1400 + (seed?.manpower ?? 3) * 500;
    s.provincePop[province.id] = { rural, urban, trend: 0 };
  }
}

/** Normalized around 1.0 at seed values so tax baselines hold. */
export function populationModifier(s: GameState, provinceId: string): number {
  const pop = s.provincePop?.[provinceId];
  if (!pop) return 1;
  const seed = PROVINCE_BY_ID.get(provinceId);
  const wealth = seed?.wealth ?? 4;
  const seedUrban = URBAN_CENTERS[provinceId] ?? wealth * 350;
  const seedRural = wealth * 1400 + (seed?.manpower ?? 3) * 500;
  const ratio = (pop.rural + pop.urban) / Math.max(1, seedRural + seedUrban);
  return Math.max(0.55, Math.min(1.45, 0.7 + ratio * 0.3));
}

export function provincePopTick(s: GameState): void {
  seedProvincePop(s);
  for (const province of Object.values(s.provinces)) {
    const pop = s.provincePop![province.id]!;
    const besieged = s.armies.some((a) => a.besieging === province.id);
    const upgrades = s.provinceUpgrades?.[province.id];
    let rate = 0.0012
      + (upgrades?.irrigation ?? 0) * 0.0006
      + (upgrades?.granary ?? 0) * 0.0004
      - province.unrest * 0.00002;
    const taxRate = s.factions[province.owner]?.taxRate ?? 1;
    if (taxRate === 0) rate *= 1.35;
    if (taxRate === 2) rate *= 0.6;
    if (besieged) rate = -0.02;
    const before = pop.rural + pop.urban;
    pop.rural = Math.max(200, Math.round(pop.rural * (1 + rate)));
    pop.urban = Math.max(100, Math.round(pop.urban * (1 + rate * 0.8)));
    pop.trend = (pop.rural + pop.urban) - before;
  }
}
