/**
 * Dynasties, rulers & succession crises. Pure headless logic:
 * zero React/DOM imports, deterministic via the seeded PRNG in GameState.
 */
import { nextRandom, randInt, type RngHolder } from './rng';
import type { CourtFactionId } from './types';

export type SuccessionType = 'hereditary' | 'command_mandate' | 'oligarchic_council';
/** Closed union of 8 ruler traits. */
export type RulerTrait =
  | 'just' | 'pious' | 'warlike' | 'diplomatic'
  | 'greedy' | 'cruel' | 'scholarly' | 'charismatic';
export type Trait = RulerTrait;
export const ALL_TRAITS: RulerTrait[] = [
  'just', 'pious', 'warlike', 'diplomatic', 'greedy', 'cruel', 'scholarly', 'charismatic',
];

/** Tabular Islamic year for a CE year (approximation used for ruler ages). */
export function hijriYearFromCE(yearCE: number): number {
  return Math.round((yearCE - 622) * 33 / 32);
}

export interface Heir {
  nameEn: string; nameAr: string; birthYear: number;
}
export interface Ruler {
  id: string;
  dynastyId: string; dynastyNameAr: string;
  nameEn: string; nameAr: string;
  titleEn: string; titleAr: string;
  birthYear: number; // CE (engine calendar)
  accessionYear: number; // CE
  birthYearHijri: number;
  accessionYearHijri: number;
  traits: RulerTrait[]; // 2-3, closed union of 8
  legitimacy: number; // 0-100
}
export interface DynastyState {
  ruler: Ruler;
  heir: Heir | null;
  regencyUntilTick: number; // 0 = no regency
  successionType: SuccessionType;
}
export interface Marriage { a: string; b: string; untilTick: number }

export type DynastyEventKind = 'succession' | 'regency' | 'usurpation' | 'mutiny' | 'recall' | 'election';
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
  upkeep: number; // multiplier on siege/war upkeep
}> = {
  just:       { court: { nobles: 0.3, ulema: 0.3 }, tributePrestige: 0.8, warPrestige: 1.0, upkeep: 1.0 },
  pious:      { court: { ulema: 0.6, nobles: 0.1 }, tributePrestige: 1.6, warPrestige: 0.7, upkeep: 0.9 },
  warlike:    { court: { berbers: 0.5, saqaliba: 0.3, ulema: -0.2 }, tributePrestige: 1.4, warPrestige: 0.5, upkeep: 0.8 },
  diplomatic: { court: { nobles: 0.3, berbers: -0.1 }, tributePrestige: 0.5, warPrestige: 1.3, upkeep: 1.0 },
  greedy:     { court: { nobles: -0.4, ulema: -0.3, saqaliba: 0.2 }, tributePrestige: 0.7, warPrestige: 1.1, upkeep: 0.7 },
  cruel:      { court: { nobles: -0.5, ulema: -0.4, berbers: 0.2, saqaliba: 0.3 }, tributePrestige: 1.2, warPrestige: 0.8, upkeep: 1.1 },
  scholarly:  { court: { ulema: 0.5, nobles: 0.2, berbers: -0.2 }, tributePrestige: 1.1, warPrestige: 1.2, upkeep: 1.1 },
  charismatic:{ court: { nobles: 0.3, berbers: 0.3, saqaliba: 0.2, ulema: 0.2 }, tributePrestige: 0.8, warPrestige: 0.8, upkeep: 0.9 },
};

export function traitCourtDrift(ruler: Ruler, court: CourtFactionId): number {
  return ruler.traits.reduce((sum, t) => sum + (TRAIT_EFFECTS[t].court[court] ?? 0), 0);
}
export function traitUpkeepMultiplier(ruler: Ruler): number {
  return ruler.traits.reduce((mult, t) => mult * TRAIT_EFFECTS[t].upkeep, 1);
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

function makeRuler(
  prev: Ruler, id: string, nameEn: string, nameAr: string,
  birthYear: number, accessionYear: number, traits: RulerTrait[], legitimacy: number,
): Ruler {
  return {
    id, dynastyId: prev.dynastyId, dynastyNameAr: prev.dynastyNameAr, nameEn, nameAr,
    titleEn: prev.titleEn, titleAr: prev.titleAr,
    birthYear, accessionYear,
    birthYearHijri: hijriYearFromCE(birthYear),
    accessionYearHijri: hijriYearFromCE(accessionYear),
    traits, legitimacy,
  };
}

export interface SuccessionContext {
  tick: number; yearCE: number;
  court: Record<CourtFactionId, number>;
  christian: boolean;
  /** Family-tree successor (eldest son/brother/claimant) when known. */
  successor?: { nameEn: string; nameAr: string; birthYear: number } | undefined;
  mortalityMultiplier?: number; // court physician reduces royal mortality
}

/**
 * One month of dynastic life for a faction. Mutates `dynasty` and the PRNG
 * holder; returns an event when succession/regency/usurpation occurs.
 * Hereditary: heir succeeds; missing/minor heir or legitimacy < 30 risks
 * regency/usurpation. Command mandate: successor appointed by mandate
 * strength; low mandate loyalty risks mutiny/recall. Oligarchic council:
 * election weighted by Nobles & Ulema loyalty.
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
  const inCrisis = ruler.legitimacy < 30 || meanCourt < 25;

  // Command mandate: low mandate (ulema-slot) loyalty risks recall/mutiny.
  if (dynasty.successionType === 'command_mandate' && ctx.court.ulema < 25 && nextRandom(rng) < 0.05) {
    const names = ctx.christian ? CHRISTIAN_NAMES : SUCCESSOR_NAMES;
    const name = names[randInt(rng, 0, names.length - 1)]!;
    const kind = ctx.court.berbers < 30 ? 'mutiny' : 'recall';
    dynasty.ruler = makeRuler(ruler, `${faction}-commander-${ctx.tick}`, name.en, name.ar,
      ctx.yearCE - randInt(rng, 30, 48), ctx.yearCE, rollTraits(rng), randInt(rng, 35, 55));
    dynasty.heir = null;
    return { kind, faction, rulerEn: name.en, rulerAr: name.ar };
  }

  // Usurpation: a discredited ruler with a disloyal court may be overthrown.
  if (inCrisis && ctx.tick >= dynasty.regencyUntilTick && nextRandom(rng) < 0.06) {
    const names = ctx.christian ? CHRISTIAN_NAMES : SUCCESSOR_NAMES;
    const name = names[randInt(rng, 0, names.length - 1)]!;
    dynasty.ruler = makeRuler(ruler, `${faction}-usurper-${ctx.tick}`, name.en, name.ar,
      ctx.yearCE - randInt(rng, 28, 45), ctx.yearCE, rollTraits(rng), randInt(rng, 30, 45));
    dynasty.heir = null;
    dynasty.regencyUntilTick = 0;
    return { kind: 'usurpation', faction, rulerEn: name.en, rulerAr: name.ar };
  }

  // Age-based mortality / succession.
  if (nextRandom(rng) >= mortalityChance(rulerAge(ruler, ctx.yearCE)) * (ctx.mortalityMultiplier ?? 1)) return null;

  const heir = ctx.successor
    ? { nameEn: ctx.successor.nameEn, nameAr: ctx.successor.nameAr, birthYear: ctx.successor.birthYear }
    : dynasty.heir;
  if (dynasty.successionType === 'command_mandate') {
    const names = ctx.christian ? CHRISTIAN_NAMES : SUCCESSOR_NAMES;
    const name = names[randInt(rng, 0, names.length - 1)]!;
    const mandate = ctx.court.ulema;
    dynasty.ruler = makeRuler(ruler, `${faction}-commander-${ctx.tick}`, name.en, name.ar,
      ctx.yearCE - randInt(rng, 30, 48), ctx.yearCE, rollTraits(rng),
      Math.max(25, Math.min(85, Math.round(mandate * 0.7 + randInt(rng, 0, 20)))));
    dynasty.heir = null;
    return { kind: mandate < 30 ? 'mutiny' : 'succession', faction, rulerEn: name.en, rulerAr: name.ar };
  }
  if (dynasty.successionType === 'oligarchic_council') {
    const names = ctx.christian ? CHRISTIAN_NAMES : SUCCESSOR_NAMES;
    const name = names[randInt(rng, 0, names.length - 1)]!;
    const councilWeight = (ctx.court.nobles + ctx.court.ulema) / 2;
    dynasty.ruler = makeRuler(ruler, `${faction}-elected-${ctx.tick}`, name.en, name.ar,
      ctx.yearCE - randInt(rng, 35, 55), ctx.yearCE, rollTraits(rng),
      Math.max(30, Math.min(90, Math.round(councilWeight * 0.8 + randInt(rng, 0, 15)))));
    dynasty.heir = null;
    return { kind: 'election', faction, rulerEn: name.en, rulerAr: name.ar };
  }
  if (heir && ctx.yearCE - heir.birthYear >= 16) {
    dynasty.ruler = makeRuler(ruler, `${faction}-ruler-${ctx.tick}`, heir.nameEn, heir.nameAr,
      heir.birthYear, ctx.yearCE, rollTraits(rng),
      Math.max(35, Math.min(85, ruler.legitimacy + randInt(rng, -8, 8))));
    const names = ctx.christian ? CHRISTIAN_NAMES : SUCCESSOR_NAMES;
    const child = names[randInt(rng, 0, names.length - 1)]!;
    dynasty.heir = { nameEn: child.en, nameAr: child.ar, birthYear: ctx.yearCE - randInt(rng, 2, 14) };
    dynasty.regencyUntilTick = 0;
    return { kind: 'succession', faction, rulerEn: heir.nameEn, rulerAr: heir.nameAr };
  }

  // Minor or missing heir: regency crisis.
  const names = ctx.christian ? CHRISTIAN_NAMES : SUCCESSOR_NAMES;
  const fallback = names[randInt(rng, 0, names.length - 1)]!;
  dynasty.ruler = makeRuler(ruler, `${faction}-regent-${ctx.tick}`,
    heir ? heir.nameEn : fallback.en, heir ? heir.nameAr : fallback.ar,
    heir ? heir.birthYear : ctx.yearCE - randInt(rng, 30, 50),
    ctx.yearCE, rollTraits(rng), randInt(rng, 25, 40));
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
