/**
 * Declarative Historical Event Engine. Pure headless logic:
 * zero React/DOM imports, deterministic evaluation in lexicographical id order.
 */
import { hijriYearFromCE } from './dynasty';
import type { CourtFactionId, GameState } from './types';

export type EventEffect =
  | { type: 'goldDelta'; amount: number }
  | { type: 'legitimacyDelta'; amount: number }
  | { type: 'prestigeDelta'; amount: number }
  | { type: 'courtLoyaltyDelta'; court: CourtFactionId; amount: number }
  | { type: 'setFlag'; flag: string }
  | { type: 'clearFlag'; flag: string }
  | { type: 'spawnArmy'; faction: string; province: string; strength: number }
  | { type: 'modifyTribute'; amount: number }
  | { type: 'relationDelta'; faction: string; amount: number }
  | { type: 'triggerSuccessionCrisis' }
  | { type: 'transferProvince'; province: string; to?: string }
  | { type: 'regencyDelta'; amount: number }
  | { type: 'marryCharacters'; a: string; b: string }
  | { type: 'garrisonDelta'; province: string; amount: number }
  | { type: 'characterLoyaltyDelta'; characterId: string; amount: number };

export interface EventChoice {
  labelKey: string;
  tooltipKey: string;
  effects: EventEffect[];
}

export interface EventTriggers {
  hijriYearMin?: number;
  hijriYearMax?: number;
  /** Player faction must be one of these (empty = any playable). */
  factionIds?: string[];
  controlsProvinces?: string[];
  lostProvinces?: string[];
  legitimacyMin?: number;
  legitimacyMax?: number;
  goldMin?: number;
  goldMax?: number;
  courtLoyaltyMin?: Partial<Record<CourtFactionId, number>>;
  courtLoyaltyMax?: Partial<Record<CourtFactionId, number>>;
  /** Player pays at least this much monthly parias in total. */
  tributeBurdenMin?: number;
  requiredFlags?: string[];
  forbiddenFlags?: string[];
  /** At least one of these sub-trigger sets must also hold. */
  anyOf?: EventTriggers[];
}

export interface HistoricalEvent {
  id: string;
  bookmarkIds: string[];
  isUnique: boolean;
  titleKey: string;
  descKey: string;
  triggers: EventTriggers;
  /** Real CharacterRegistry ids referenced by this event. */
  characterIds?: string[];
  choices: EventChoice[]; // 2-3
}

export interface ActiveEvent {
  eventId: string;
  faction: string;
  triggeredTick: number;
}

export function eventEligible(s: GameState, ev: HistoricalEvent): boolean {
  if (!ev.bookmarkIds.includes(s.bookmarkId)) return false;
  if (ev.isUnique && s.triggeredEventIds.includes(ev.id)) return false;
  return triggersHold(s, ev.triggers);
}

function triggersHold(s: GameState, t: EventTriggers): boolean {
  const hijri = hijriYearFromCE(s.yearCE);
  if (t.hijriYearMin !== undefined && hijri < t.hijriYearMin) return false;
  if (t.hijriYearMax !== undefined && hijri > t.hijriYearMax) return false;
  if (t.factionIds && !t.factionIds.includes(s.playerFaction)) return false;
  for (const pid of t.controlsProvinces ?? []) if (s.provinces[pid]?.owner !== s.playerFaction) return false;
  for (const pid of t.lostProvinces ?? []) if (s.provinces[pid]?.owner === s.playerFaction) return false;
  const ruler = s.dynasties[s.playerFaction]!.ruler;
  const faction = s.factions[s.playerFaction]!;
  if (t.legitimacyMin !== undefined && ruler.legitimacy < t.legitimacyMin) return false;
  if (t.legitimacyMax !== undefined && ruler.legitimacy > t.legitimacyMax) return false;
  if (t.goldMin !== undefined && faction.treasury < t.goldMin) return false;
  if (t.goldMax !== undefined && faction.treasury > t.goldMax) return false;
  for (const [court, min] of Object.entries(t.courtLoyaltyMin ?? {})) {
    if (faction.court[court as CourtFactionId] < (min ?? 0)) return false;
  }
  for (const [court, max] of Object.entries(t.courtLoyaltyMax ?? {})) {
    if (faction.court[court as CourtFactionId] > (max ?? 100)) return false;
  }
  if (t.tributeBurdenMin !== undefined) {
    const burden = s.tributes
      .filter((tr) => tr.payer === s.playerFaction)
      .reduce((sum, tr) => sum + tr.amount, 0);
    if (burden < t.tributeBurdenMin) return false;
  }
  for (const flag of t.requiredFlags ?? []) if (!s.flags.includes(flag)) return false;
  for (const flag of t.forbiddenFlags ?? []) if (s.flags.includes(flag)) return false;
  if (t.anyOf && !t.anyOf.some((sub) => triggersHold(s, sub))) return false;
  return true;
}

/** First eligible event in strict lexicographical id order, or null. */
export function nextEligibleEvent(s: GameState, events: HistoricalEvent[]): HistoricalEvent | null {
  const sorted = [...events].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return sorted.find((ev) => eventEligible(s, ev)) ?? null;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export interface EffectHelpers {
  addTruce: (a: string, b: string, months: number) => void;
}

/** Apply atomic deterministic effects for the player faction. */
export function applyEventEffects(
  s: GameState, effects: EventEffect[], helpers: EffectHelpers,
): void {
  const faction = s.factions[s.playerFaction]!;
  const ruler = s.dynasties[s.playerFaction]!.ruler;
  for (const effect of effects) {
    switch (effect.type) {
      case 'goldDelta': faction.treasury += effect.amount; break;
      case 'legitimacyDelta': ruler.legitimacy = clamp(ruler.legitimacy + effect.amount, 0, 100); break;
      case 'prestigeDelta': faction.prestige = clamp(faction.prestige + effect.amount, 0, 100); break;
      case 'courtLoyaltyDelta':
        faction.court[effect.court] = clamp(faction.court[effect.court] + effect.amount, 0, 100);
        break;
      case 'setFlag': if (!s.flags.includes(effect.flag)) s.flags.push(effect.flag); break;
      case 'clearFlag': s.flags = s.flags.filter((f) => f !== effect.flag); break;
      case 'spawnArmy':
        s.armies.push({
          id: s.nextArmyId++, faction: effect.faction, province: effect.province,
          strength: effect.strength, besieging: null, mercenaryId: null, supplied: true,
        });
        if (s.factions[effect.faction]) s.factions[effect.faction]!.alive = true;
        break;
      case 'modifyTribute':
        for (const tr of s.tributes) {
          if (tr.payer === s.playerFaction) tr.amount = Math.max(0, tr.amount + effect.amount);
        }
        break;
      case 'relationDelta':
        if (effect.amount > 0) helpers.addTruce(s.playerFaction, effect.faction, effect.amount);
        else s.truces = s.truces.filter((tr) =>
          !((tr.a === s.playerFaction && tr.b === effect.faction) ||
            (tr.a === effect.faction && tr.b === s.playerFaction)));
        break;
      case 'triggerSuccessionCrisis':
        ruler.legitimacy = Math.min(ruler.legitimacy, 20);
        for (const court of Object.keys(faction.court) as CourtFactionId[]) {
          faction.court[court] = clamp(faction.court[court] - 10, 0, 100);
        }
        break;
      case 'transferProvince': {
        const prov = s.provinces[effect.province];
        if (prov) prov.owner = effect.to ?? s.playerFaction;
        break;
      }
      case 'regencyDelta':
        s.regencyControl = clamp(s.regencyControl + effect.amount, 0, 100);
        break;
      case 'marryCharacters': {
        const a = s.characters[effect.a];
        const b = s.characters[effect.b];
        if (a && b) {
          if (!a.spouseIds.includes(effect.b)) a.spouseIds.push(effect.b);
          if (!b.spouseIds.includes(effect.a)) b.spouseIds.push(effect.a);
          a.loyalty = clamp(a.loyalty + 5, 0, 100);
          b.loyalty = clamp(b.loyalty + 5, 0, 100);
        }
        break;
      }
      case 'garrisonDelta': {
        const prov = s.provinces[effect.province];
        if (prov) prov.garrison = Math.max(0, prov.garrison + effect.amount);
        break;
      }
      case 'characterLoyaltyDelta': {
        const character = s.characters[effect.characterId];
        if (character) character.loyalty = clamp(character.loyalty + effect.amount, 0, 100);
        break;
      }
    }
  }
}
