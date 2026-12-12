/**
 * Dynasties, rulers & succession crises. Pure headless logic:
 * zero React/DOM imports, deterministic via the seeded PRNG in GameState.
 */
import { nextRandom, randInt, type RngHolder } from './rng';
import type { CourtFactionId } from './types';

export type Trait =
  | 'just' | 'pious' | 'warlike' | 'diplomatic' | 'greedy'
  | 'cruel' | 'scholarly' | 'charismatic' | 'paranoid' | 'generous';
export const ALL_TRAITS: Trait[] = [
  'just', 'pious', 'warlike', 'diplomatic', 'greedy',
  'cruel', 'scholarly', 'charismatic', 'paranoid', 'generous',
];

export interface Heir {
  nameEn: string; nameAr: string; birthYear: number;
}
export interface Ruler {
  id: string;
  nameEn: string; nameAr: string;
  birthYear: number;
  accessionYear: number;
  traits: Trait[]; // 2-3, closed union
  legitimacy: number; // 0-100
}
export interface DynastyState {
  ruler: Ruler;
  heir: Heir | null;
  regencyUntilTick: number; // 0 = no regency
}
export interface Marriage { a: string; b: string; untilTick: number }

export type DynastyEventKind = 'succession' | 'regency' | 'usurpation';
export interface DynastyEvent {
  kind: DynastyEventKind;
  faction: string;
  rulerEn: string; rulerAr: string;
}

/** Monthly court-loyalty drift and prestige-penalty multipliers per trait. */
export const TRAIT_EFFECTS: Record<Trait, {
  court: Partial<Record<CourtFactionId, number>>;
  tributePrestige: number; // multiplier on tribute prestige loss
  warPrestige: number; // multiplier on war prestige loss
}> = {
  just:       { court: { nobles: 0.3, ulema: 0.3 }, tributePrestige: 0.8, warPrestige: 1.0 },
  pious:      { court: { ulema: 0.6, nobles: 0.1 }, tributePrestige: 1.6, warPrestige: 0.7 },
  warlike:    { court: { berbers: 0.5, saqaliba: 0.3, ulema: -0.2 }, tributePrestige: 1.4, warPrestige: 0.5 },
  diplomatic: { court: { nobles: 0.3, berbers: -0.1 }, tributePrestige: 0.5, warPrestige: 1.3 },
  greedy:     { court: { nobles: -0.4, ulema: -0.3, saqaliba: 0.2 }, tributePrestige: 0.7, warPrestige: 1.1 },
  cruel:      { court: { nobles: -0.5, ulema: -0.4, berbers: 0.2, saqaliba: 0.3 }, tributePrestige: 1.2, warPrestige: 0.8 },
  scholarly:  { court: { ulema: 0.5, nobles: 0.2, berbers: -0.2 }, tributePrestige: 1.1, warPrestige: 1.2 },
  charismatic:{ court: { nobles: 0.3, berbers: 0.3, saqaliba: 0.2, ulema: 0.2 }, tributePrestige: 0.8, warPrestige: 0.8 },
  paranoid:   { court: { saqaliba: 0.4, nobles: -0.3, berbers: -0.2 }, tributePrestige: 1.3, warPrestige: 1.1 },
  generous:   { court: { nobles: 0.4, ulema: 0.3, berbers: 0.2 }, tributePrestige: 0.9, warPrestige: 1.0 },
};

export function traitCourtDrift(ruler: Ruler, court: CourtFactionId): number {
  return ruler.traits.reduce((sum, t) => sum + (TRAIT_EFFECTS[t].court[court] ?? 0), 0);
}
export function prestigePenaltyMultiplier(ruler: Ruler, kind: 'tribute' | 'war'): number {
  return ruler.traits.reduce(
    (mult, t) => mult * (kind === 'tribute' ? TRAIT_EFFECTS[t].tributePrestige : TRAIT_EFFECTS[t].warPrestige),
    1,
  );
}

export const rulerAge = (ruler: Ruler, yearCE: number): number => yearCE - ruler.birthYear;

/** Monthly mortality probability by age (deterministic roll against PRNG). */
export function mortalityChance(age: number): number {
  if (age < 45) return 0.0005;
  if (age < 60) return 0.002;
  if (age < 75) return 0.006;
  if (age < 90) return 0.015;
  return 0.04;
}

const SUCCESSOR_NAMES: { en: string; ar: string }[] = [
  { en: 'Muhammad', ar: 'محمد' }, { en: 'Ahmad', ar: 'أحمد' }, { en: 'Yusuf', ar: 'يوسف' },
  { en: 'Ali', ar: 'علي' }, { en: 'Ibrahim', ar: 'إبراهيم' }, { en: 'Abd Allah', ar: 'عبد الله' },
  { en: 'Umar', ar: 'عمر' }, { en: 'Yahya', ar: 'يحيى' }, { en: 'Isma‘il', ar: 'إسماعيل' },
  { en: 'Sulayman', ar: 'سليمان' },
];
const CHRISTIAN_NAMES: { en: string; ar: string }[] = [
  { en: 'Alfonso', ar: 'ألفونسو' }, { en: 'Sancho', ar: 'سانشو' }, { en: 'Fernando', ar: 'فرناندو' },
  { en: 'Ramiro', ar: 'راميرو' }, { en: 'García', ar: 'غارسيا' }, { en: 'Pedro', ar: 'بيدرو' },
];

function rollTraits(rng: RngHolder): Trait[] {
  const count = randInt(rng, 2, 3);
  const pool = [...ALL_TRAITS];
  const traits: Trait[] = [];
  for (let i = 0; i < count; i++) {
    const idx = randInt(rng, 0, pool.length - 1);
    traits.push(pool.splice(idx, 1)[0]!);
  }
  return traits;
}

export interface SuccessionContext {
  tick: number; yearCE: number;
  court: Record<CourtFactionId, number>;
  christian: boolean;
}

/**
 * One month of dynastic life for a faction. Mutates `dynasty` and the PRNG
 * holder; returns an event when succession/regency/usurpation occurs.
 * Critical thresholds: legitimacy < 25 or mean court loyalty < 25 risks
 * usurpation; a minor heir (<16) or no heir triggers a regency.
 */
export function dynastyTick(
  rng: RngHolder, faction: string, dynasty: DynastyState, ctx: SuccessionContext,
): DynastyEvent | null {
  const { ruler } = dynasty;
  // Legitimacy slowly gravitates toward a trait-adjusted equilibrium.
  const equilibrium = 55 + (ruler.traits.includes('charismatic') ? 10 : 0)
    + (ruler.traits.includes('just') ? 5 : 0) - (ruler.traits.includes('cruel') ? 10 : 0);
  ruler.legitimacy = Math.max(0, Math.min(100, ruler.legitimacy + (equilibrium - ruler.legitimacy) * 0.01));

  const courtValues = Object.values(ctx.court);
  const meanCourt = courtValues.reduce((a, b) => a + b, 0) / courtValues.length;
  const inCrisis = ruler.legitimacy < 25 || meanCourt < 25;

  // Usurpation: a discredited ruler with a disloyal court may be overthrown.
  if (inCrisis && ctx.tick >= dynasty.regencyUntilTick && nextRandom(rng) < 0.06) {
    const names = ctx.christian ? CHRISTIAN_NAMES : SUCCESSOR_NAMES;
    const name = names[randInt(rng, 0, names.length - 1)]!;
    dynasty.ruler = {
      id: `${faction}-usurper-${ctx.tick}`,
      nameEn: name.en, nameAr: name.ar,
      birthYear: ctx.yearCE - randInt(rng, 28, 45),
      accessionYear: ctx.yearCE,
      traits: rollTraits(rng),
      legitimacy: randInt(rng, 30, 45),
    };
    dynasty.heir = null;
    dynasty.regencyUntilTick = 0;
    return { kind: 'usurpation', faction, rulerEn: name.en, rulerAr: name.ar };
  }

  // Age-based mortality / succession.
  if (nextRandom(rng) >= mortalityChance(rulerAge(ruler, ctx.yearCE))) return null;

  const heir = dynasty.heir;
  if (heir && ctx.yearCE - heir.birthYear >= 16) {
    dynasty.ruler = {
      id: `${faction}-ruler-${ctx.tick}`,
      nameEn: heir.nameEn, nameAr: heir.nameAr,
      birthYear: heir.birthYear, accessionYear: ctx.yearCE,
      traits: rollTraits(rng),
      legitimacy: Math.max(35, Math.min(85, ruler.legitimacy + randInt(rng, -8, 8))),
    };
    const names = ctx.christian ? CHRISTIAN_NAMES : SUCCESSOR_NAMES;
    const child = names[randInt(rng, 0, names.length - 1)]!;
    dynasty.heir = { nameEn: child.en, nameAr: child.ar, birthYear: ctx.yearCE - randInt(rng, 2, 14) };
    dynasty.regencyUntilTick = 0;
    return { kind: 'succession', faction, rulerEn: heir.nameEn, rulerAr: heir.nameAr };
  }

  // Minor or missing heir: regency crisis.
  const names = ctx.christian ? CHRISTIAN_NAMES : SUCCESSOR_NAMES;
  const fallback = names[randInt(rng, 0, names.length - 1)]!;
  dynasty.ruler = {
    id: `${faction}-regent-${ctx.tick}`,
    nameEn: heir ? heir.nameEn : fallback.en,
    nameAr: heir ? heir.nameAr : fallback.ar,
    birthYear: heir ? heir.birthYear : ctx.yearCE - randInt(rng, 30, 50),
    accessionYear: ctx.yearCE,
    traits: rollTraits(rng),
    legitimacy: randInt(rng, 25, 40),
  };
  dynasty.heir = null;
  dynasty.regencyUntilTick = ctx.tick + 24;
  return { kind: 'regency', faction, rulerEn: dynasty.ruler.nameEn, rulerAr: dynasty.ruler.nameAr };
}

export const MARRIAGE_MONTHS = 60;
export const MARRIAGE_LEGITIMACY_BOOST = 8;
export function activeMarriage(marriages: Marriage[], a: string, b: string, tick: number): boolean {
  return marriages.some((m) => m.untilTick > tick &&
    ((m.a === a && m.b === b) || (m.a === b && m.b === a)));
}
export function factionMarried(marriages: Marriage[], faction: string, tick: number): boolean {
  return marriages.some((m) => m.untilTick > tick && (m.a === faction || m.b === faction));
}
