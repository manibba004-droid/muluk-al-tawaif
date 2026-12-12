/** Seasonal weather (1 Apr) + autumn harvest (1 Oct). */
import type { GameState, WeatherKind } from './types';
import { WEATHER_ZONES, hasAgronomist, zoneOf } from './agriculture';
import { provinceHarvest } from './treasury';
import { nextRandom } from './rng';

export function rollWeather(s: GameState): void {
  s.weather = {};
  for (const zone of WEATHER_ZONES) {
    const roll = nextRandom(s);
    s.weather[zone] = roll < 0.18 ? 'bumper'
      : roll < 0.68 ? 'normal' : roll < 0.88 ? 'dry_spell' : 'drought';
  }
}

export function autumnHarvest(
  s: GameState,
  log: (key: string, params: Record<string, string | number>) => void,
): void {
  const totals = new Map<string, number>();
  for (const province of Object.values(s.provinces)) {
    const occupied = s.armies.some((a) =>
      a.besieging === province.id && a.faction !== province.owner);
    if (occupied) continue;
    let yieldDinars = provinceHarvest(s, province.id);
    if (hasAgronomist(s, province.owner)) yieldDinars *= 1.15;
    totals.set(province.owner, (totals.get(province.owner) ?? 0) + yieldDinars);
    const pop = s.provincePop?.[province.id];
    if (pop) {
      pop.rural = Math.round(pop.rural * 1.008);
      province.food = Math.min(220, province.food +
        12 + (s.provinceUpgrades?.[province.id]?.granary ?? 0) * 10);
    }
  }
  for (const [factionId, amount] of [...totals.entries()].sort()) {
    if (s.factions[factionId]?.alive) {
      s.factions[factionId]!.treasury += amount;
      if (factionId === s.playerFaction) {
        log('ev.harvest', { amount: Math.round(amount) });
      }
    }
  }
  // Famine dilemma for unprotected drought provinces.
  if (!s.pendingFamine) {
    const afflicted = Object.values(s.provinces).find((province) =>
      province.owner === s.playerFaction &&
      s.weather?.[zoneOf(province.id)] === 'drought' &&
      (s.provinceUpgrades?.[province.id]?.noria ?? 0) === 0 &&
      (s.provinceUpgrades?.[province.id]?.granary ?? 0) === 0);
    if (afflicted) s.pendingFamine = { provinceId: afflicted.id };
  }
}

export function famineChoice(
  s: GameState, choice: 0 | 1,
  log: (key: string, params: Record<string, string | number>) => void,
): void {
  const pending = s.pendingFamine;
  s.pendingFamine = null;
  if (!pending) return;
  const province = s.provinces[pending.provinceId];
  const me = s.factions[s.playerFaction]!;
  if (choice === 0) {
    me.treasury -= 80;
    me.prestige = Math.min(100, me.prestige + 4);
    me.court.ulema = Math.min(100, me.court.ulema + 6);
    log('ev.famineGranaries', { a: pending.provinceId });
  } else {
    me.treasury += 120;
    if (province) province.unrest = Math.min(100, province.unrest + 25);
    const pop = s.provincePop?.[pending.provinceId];
    if (pop) pop.rural = Math.round(pop.rural * 0.94);
    log('ev.famineKharaj', { a: pending.provinceId });
  }
}

export type { WeatherKind };
